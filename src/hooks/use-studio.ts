import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type Role = "host" | "guest";
export type PeerStats = { rtt: number | null; jitter: number | null; lost: number | null };
export type Peer = {
  id: string;
  name: string;
  role: Role;
  stream: MediaStream | null;
  volume: number;
  state: string;
  stats: PeerStats;
};

export const MAX_CONNECTIONS = 12;
const ICE: RTCConfiguration = {
  iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }],
};

type Signal = {
  from: string;
  to: string;
  type: "offer" | "answer" | "ice";
  sdp?: string;
  candidate?: RTCIceCandidateInit;
};

/** Forces Opus full-band stereo at the chosen bitrate (kbps). */
export function tuneOpus(sdp: string, kbps: number): string {
  const match = sdp.match(/a=rtpmap:(\d+) opus\/48000\/2/i);
  if (!match) return sdp;
  const pt = match[1];
  const params = `stereo=1;sprop-stereo=1;maxaveragebitrate=${kbps * 1000};maxplaybackrate=48000;useinbandfec=1`;
  const fmtp = new RegExp(`a=fmtp:${pt} ([^\\r\\n]*)`);
  if (fmtp.test(sdp)) {
    return sdp.replace(fmtp, (_l, existing: string) => {
      const kept = existing
        .split(";")
        .filter((p) => !/^(stereo|sprop-stereo|maxaveragebitrate|maxplaybackrate|useinbandfec)=/.test(p.trim()));
      return `a=fmtp:${pt} ${[...kept, params].filter(Boolean).join(";")}`;
    });
  }
  return sdp.replace(match[0], `${match[0]}\r\na=fmtp:${pt} ${params}`);
}

let sharedCtx: AudioContext | null = null;
export function getAudioContext(): AudioContext {
  if (!sharedCtx) sharedCtx = new AudioContext({ sampleRate: 48000 });
  if (sharedCtx.state === "suspended") void sharedCtx.resume();
  return sharedCtx;
}

type Opts = { studioId: string; role: Role };
type JoinOpts = { name: string; bitrate: number; studioMode: boolean };

export function useStudio({ studioId, role }: Opts) {
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [peers, setPeers] = useState<Record<string, Peer>>({});
  const [full, setFull] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [recStart, setRecStart] = useState<number | null>(null);

  const myId = useRef("");
  const settings = useRef<JoinOpts>({ name: "", bitrate: 256, studioMode: true });
  const channel = useRef<RealtimeChannel | null>(null);
  const local = useRef<MediaStream | null>(null);
  const pcs = useRef(new Map<string, RTCPeerConnection>());
  const pendingIce = useRef(new Map<string, RTCIceCandidateInit[]>());
  const peersRef = useRef<Record<string, Peer>>({});
  const rec = useRef<{
    recorder: MediaRecorder;
    dest: MediaStreamAudioDestinationNode;
    gains: Map<string, GainNode>;
    chunks: Blob[];
  } | null>(null);

  const updatePeer = useCallback((id: string, patch: Partial<Peer>) => {
    setPeers((prev) => {
      const base: Peer = prev[id] ?? {
        id,
        name: "Convidado",
        role: "guest",
        stream: null,
        volume: 1,
        state: "new",
        stats: { rtt: null, jitter: null, lost: null },
      };
      const next = { ...prev, [id]: { ...base, ...patch } };
      peersRef.current = next;
      return next;
    });
  }, []);

  const removePeer = useCallback((id: string) => {
    pcs.current.get(id)?.close();
    pcs.current.delete(id);
    pendingIce.current.delete(id);
    setPeers((prev) => {
      const next = { ...prev };
      delete next[id];
      peersRef.current = next;
      return next;
    });
  }, []);

  const send = useCallback((s: Omit<Signal, "from">) => {
    console.log("WLDBG send", s.type);
    void channel.current?.send({ type: "broadcast", event: "signal", payload: { ...s, from: myId.current } });
  }, []);

  const applyBitrate = useCallback((pc: RTCPeerConnection) => {
    for (const sender of pc.getSenders()) {
      if (sender.track?.kind !== "audio") continue;
      const p = sender.getParameters();
      if (!p.encodings || p.encodings.length === 0) p.encodings = [{}];
      const enc = p.encodings[0];
      if (enc) {
        enc.maxBitrate = settings.current.bitrate * 1000;
        enc.priority = "high";
      }
      void sender.setParameters(p).catch(() => undefined);
    }
  }, []);

  const createPc = useCallback(
    (id: string, initiator: boolean) => {
      const pc = new RTCPeerConnection(ICE);
      pcs.current.set(id, pc);
      const stream = local.current;
      stream?.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (e) => {
        if (e.candidate) send({ to: id, type: "ice", candidate: e.candidate.toJSON() });
      };
      pc.ontrack = (e) => updatePeer(id, { stream: e.streams[0] ?? new MediaStream([e.track]) });
      pc.onconnectionstatechange = () => {
        updatePeer(id, { state: pc.connectionState });
        if (pc.connectionState === "connected") applyBitrate(pc);
      };
      if (initiator) {
        void (async () => {
          const offer = await pc.createOffer();
          const sdp = tuneOpus(offer.sdp ?? "", settings.current.bitrate);
          await pc.setLocalDescription({ type: "offer", sdp });
          send({ to: id, type: "offer", sdp });
        })();
      }
      return pc;
    },
    [send, updatePeer, applyBitrate],
  );

  const flushIce = async (id: string, pc: RTCPeerConnection) => {
    const queue = pendingIce.current.get(id) ?? [];
    pendingIce.current.delete(id);
    for (const c of queue) await pc.addIceCandidate(c).catch(() => undefined);
  };

  const handleSignal = useCallback(
    async (s: Signal) => {
      console.log("WLDBG signal", s.type, s.to === myId.current);
      if (s.to !== myId.current) return;
      if (s.type === "offer" && s.sdp) {
        pcs.current.get(s.from)?.close();
        const pc = createPc(s.from, false);
        await pc.setRemoteDescription({ type: "offer", sdp: s.sdp });
        const answer = await pc.createAnswer();
        const sdp = tuneOpus(answer.sdp ?? "", settings.current.bitrate);
        await pc.setLocalDescription({ type: "answer", sdp });
        send({ to: s.from, type: "answer", sdp });
        await flushIce(s.from, pc);
      } else if (s.type === "answer" && s.sdp) {
        const pc = pcs.current.get(s.from);
        if (pc && pc.signalingState === "have-local-offer") {
          await pc.setRemoteDescription({ type: "answer", sdp: s.sdp });
          await flushIce(s.from, pc);
        }
      } else if (s.type === "ice" && s.candidate) {
        const pc = pcs.current.get(s.from);
        if (pc?.remoteDescription) await pc.addIceCandidate(s.candidate).catch(() => undefined);
        else pendingIce.current.set(s.from, [...(pendingIce.current.get(s.from) ?? []), s.candidate]);
      }
    },
    [createPc, send],
  );

  const join = useCallback(
    async (opts: JoinOpts) => {
      setError(null);
      settings.current = opts;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: !opts.studioMode,
            noiseSuppression: !opts.studioMode,
            autoGainControl: !opts.studioMode,
            channelCount: 2,
            sampleRate: 48000,
          },
        });
        local.current = stream;
        setLocalStream(stream);
      } catch {
        setError("Não conseguimos acessar seu microfone. Libere o acesso no navegador e tente de novo.");
        return;
      }
      myId.current = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      const ch = supabase.channel(`studio:${studioId}`, {
        config: { presence: { key: myId.current }, broadcast: { self: false } },
      });
      channel.current = ch;
      ch.on("broadcast", { event: "signal" }, ({ payload }) => void handleSignal(payload as Signal));
      ch.on("presence", { event: "sync" }, () => {
        const state = ch.presenceState<{ name: string; role: Role; at: number }>();
        const others = Object.entries(state)
          .filter(([k]) => k !== myId.current)
          .map(([k, metas]) => ({ id: k, meta: metas[0] }))
          .filter((o) => o.meta)
          .sort((a, b) => (a.meta?.at ?? 0) - (b.meta?.at ?? 0));
        const allowed = others.slice(0, MAX_CONNECTIONS);
        setFull(others.length > MAX_CONNECTIONS && role !== "host");
        const ids = new Set(allowed.map((o) => o.id));
        for (const o of allowed) {
          updatePeer(o.id, { name: o.meta?.name ?? "Convidado", role: o.meta?.role ?? "guest" });
          if (!pcs.current.has(o.id) && myId.current < o.id) createPc(o.id, true);
        }
        for (const id of Object.keys(peersRef.current)) if (!ids.has(id)) removePeer(id);
      });
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void ch.track({ name: opts.name, role, at: Date.now() });
          setJoined(true);
        }
      });
    },
    [studioId, role, handleSignal, updatePeer, createPc, removePeer],
  );

  const leave = useCallback(() => {
    if (rec.current?.recorder.state === "recording") rec.current.recorder.stop();
    for (const id of [...pcs.current.keys()]) removePeer(id);
    if (channel.current) void supabase.removeChannel(channel.current);
    channel.current = null;
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    setLocalStream(null);
    setJoined(false);
  }, [removePeer]);

  useEffect(() => () => leave(), [leave]);

  const toggleMic = useCallback(() => {
    const track = local.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMicMuted(!track.enabled);
  }, []);

  const setPeerVolume = useCallback(
    (id: string, volume: number) => {
      updatePeer(id, { volume });
      const g = rec.current?.gains.get(id);
      if (g) g.gain.value = volume;
    },
    [updatePeer],
  );

  // Connection quality
  useEffect(() => {
    if (!joined) return;
    const t = window.setInterval(async () => {
      for (const [id, pc] of pcs.current) {
        const report = await pc.getStats().catch(() => null);
        if (!report) continue;
        let rtt: number | null = null;
        let jitter: number | null = null;
        let lost: number | null = null;
        report.forEach((s: Record<string, unknown>) => {
          if (s["type"] === "candidate-pair" && s["state"] === "succeeded" && typeof s["currentRoundTripTime"] === "number")
            rtt = Math.round((s["currentRoundTripTime"] as number) * 1000);
          if (s["type"] === "inbound-rtp" && s["kind"] === "audio") {
            if (typeof s["jitter"] === "number") jitter = Math.round((s["jitter"] as number) * 1000);
            const l = Number(s["packetsLost"] ?? 0);
            const r = Number(s["packetsReceived"] ?? 0);
            lost = l + r > 0 ? Math.round((l / (l + r)) * 1000) / 10 : 0;
          }
        });
        updatePeer(id, { stats: { rtt, jitter, lost } });
      }
    }, 2000);
    return () => window.clearInterval(t);
  }, [joined, updatePeer]);

  // Wire new remote streams into an active recording
  useEffect(() => {
    const r = rec.current;
    if (!r || !recording) return;
    const ctx = getAudioContext();
    for (const p of Object.values(peers)) {
      if (!p.stream || r.gains.has(p.id) || p.stream.getAudioTracks().length === 0) continue;
      const g = ctx.createGain();
      g.gain.value = p.volume;
      ctx.createMediaStreamSource(p.stream).connect(g).connect(r.dest);
      r.gains.set(p.id, g);
    }
  }, [peers, recording]);

  const startRecording = useCallback(() => {
    if (!local.current) return;
    const ctx = getAudioContext();
    const dest = ctx.createMediaStreamDestination();
    dest.channelCount = 2;
    const localGain = ctx.createGain();
    ctx.createMediaStreamSource(local.current).connect(localGain).connect(dest);
    const gains = new Map<string, GainNode>([["__local", localGain]]);
    const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
    const recorder = new MediaRecorder(dest.stream, mime ? { mimeType: mime, audioBitsPerSecond: 320000 } : {});
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      setRecordingUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
      setRecording(false);
      setRecStart(null);
      rec.current = null;
    };
    rec.current = { recorder, dest, gains, chunks };
    recorder.start(1000);
    setRecordingUrl(null);
    setRecording(true);
    setRecStart(Date.now());
  }, []);

  const stopRecording = useCallback(() => rec.current?.recorder.stop(), []);

  return {
    joined, error, full, localStream, micMuted, peers: Object.values(peers),
    recording, recordingUrl, recStart,
    join, leave, toggleMic, setPeerVolume, startRecording, stopRecording,
  };
}
