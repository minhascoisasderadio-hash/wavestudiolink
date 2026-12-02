import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Circle, Copy, Download, Headphones, Mic, MicOff, PhoneOff, Radio, Square, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MAX_CONNECTIONS, useStudio, type Peer, type Role } from "@/hooks/use-studio";
import { LevelMeter } from "./level-meter";
import { Logo } from "./logo";

const BITRATES = [64, 96, 128, 192, 256, 320, 510];

function fmtTime(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function quality(p: Peer): { label: string; cls: string } {
  const { rtt, lost } = p.stats;
  if (p.state !== "connected") return { label: p.state === "failed" ? "Falhou" : "Conectando", cls: "text-muted-foreground" };
  if ((rtt ?? 0) > 300 || (lost ?? 0) > 5) return { label: "Instável", cls: "text-destructive" };
  if ((rtt ?? 0) > 150 || (lost ?? 0) > 1) return { label: "Regular", cls: "text-warn" };
  return { label: "Ótima", cls: "text-primary" };
}

function PeerCard({ peer, onVolume }: { peer: Peer; onVolume: (v: number) => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (audio.current && peer.stream) {
      audio.current.srcObject = peer.stream;
      void audio.current.play().catch(() => undefined);
    }
  }, [peer.stream]);
  useEffect(() => {
    if (audio.current) audio.current.volume = peer.volume;
  }, [peer.volume]);
  const q = quality(peer);
  return (
    <div className="rounded-xl border bg-card p-4">
      <audio ref={audio} autoPlay />
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="truncate font-display font-semibold">{peer.name}</p>
          <p className="text-xs text-muted-foreground">{peer.role === "host" ? "Apresentador" : "Convidado"}</p>
        </div>
        <span className={`shrink-0 font-mono text-xs ${q.cls}`}>● {q.label}</span>
      </div>
      <div className="mt-4">
        <LevelMeter stream={peer.stream} />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Headphones className="h-4 w-4 shrink-0 text-muted-foreground" />
        <Slider
          value={[Math.round(peer.volume * 100)]}
          max={100}
          step={1}
          onValueChange={(v) => onVolume((v[0] ?? 100) / 100)}
          aria-label={`Volume de ${peer.name}`}
        />
        <span className="w-10 shrink-0 text-right font-mono text-xs">{Math.round(peer.volume * 100)}%</span>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 border-t pt-3 font-mono text-xs">
        <div><dt className="text-muted-foreground">RTT</dt><dd>{peer.stats.rtt ?? "—"} ms</dd></div>
        <div><dt className="text-muted-foreground">Jitter</dt><dd>{peer.stats.jitter ?? "—"} ms</dd></div>
        <div><dt className="text-muted-foreground">Perda</dt><dd>{peer.stats.lost ?? "—"}%</dd></div>
      </dl>
    </div>
  );
}

export function StudioRoom({ studioId, role }: { studioId: string; role: Role }) {
  const s = useStudio({ studioId, role });
  const [name, setName] = useState(role === "host" ? "Apresentador" : "");
  const [bitrate, setBitrate] = useState("256");
  const [studioMode, setStudioMode] = useState(true);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(0);
  const [inviteUrl, setInviteUrl] = useState("");

  useEffect(() => setInviteUrl(`${window.location.origin}/convite/${studioId}`), [studioId]);
  useEffect(() => {
    if (!s.recStart) return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [s.recStart]);

  const copy = async () => {
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const header = (
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
        <Link to="/"><Logo /></Link>
        <span className="truncate font-mono text-xs text-muted-foreground">ESTÚDIO {studioId.toUpperCase()}</span>
      </div>
    </header>
  );

  if (!s.joined) {
    return (
      <div className="min-h-screen">
        {header}
        <main className="mx-auto max-w-md px-5 py-16">
          <p className="font-mono text-xs uppercase tracking-widest text-primary">
            {role === "host" ? "Seu estúdio" : "Você foi convidado"}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold">
            {role === "host" ? "Prepare-se para entrar no ar" : "Entrar no estúdio"}
          </h1>
          <form
            className="mt-8 space-y-6 rounded-2xl border bg-card p-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              void s.join({ name: name.trim(), bitrate: Number(bitrate), studioMode });
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="name">Seu nome</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Como vão te ver" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bitrate">Qualidade de envio</Label>
              <Select value={bitrate} onValueChange={setBitrate}>
                <SelectTrigger id="bitrate"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BITRATES.map((b) => (
                    <SelectItem key={b} value={String(b)}>Opus estéreo · {b} kbps</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <Label htmlFor="studio-mode">Modo estúdio</Label>
                <p className="mt-1 text-xs text-muted-foreground">Sem filtros de voz. Use fones para evitar eco.</p>
              </div>
              <Switch id="studio-mode" checked={studioMode} onCheckedChange={setStudioMode} />
            </div>
            {s.error && <p className="text-sm text-destructive">{s.error}</p>}
            <Button type="submit" size="lg" className="w-full">
              <Radio /> {role === "host" ? "Abrir estúdio" : "Entrar no ar"}
            </Button>
          </form>
        </main>
      </div>
    );
  }

  const guests = s.peers;
  return (
    <div className="min-h-screen">
      {header}
      <main className="mx-auto max-w-6xl px-5 py-8">
        {s.full && (
          <p className="mb-6 rounded-lg border border-destructive p-3 text-sm text-destructive">
            Este estúdio já está com {MAX_CONNECTIONS} conexões. Algumas pessoas podem não te ouvir.
          </p>
        )}
        <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="rounded-2xl border bg-card p-6">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
              <div className="min-w-0">
                <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Seu microfone</p>
                <p className="truncate font-display text-2xl font-bold">{name}</p>
              </div>
              <span className={`shrink-0 rounded-full px-3 py-1 font-mono text-xs font-semibold ${s.micMuted ? "bg-muted text-muted-foreground" : "bg-onair text-onair-foreground"}`}>
                {s.micMuted ? "MUDO" : "NO AR"}
              </span>
            </div>
            <div className="mt-6"><LevelMeter stream={s.localStream} /></div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button variant={s.micMuted ? "default" : "secondary"} onClick={s.toggleMic}>
                {s.micMuted ? <><Mic /> Ativar microfone</> : <><MicOff /> Silenciar</>}
              </Button>
              <Button variant="outline" onClick={s.leave}><PhoneOff /> Sair</Button>
            </div>
          </div>

          {role === "host" ? (
            <aside className="space-y-6">
              <div className="rounded-2xl border bg-card p-6">
                <p className="font-display font-semibold">Link do convidado</p>
                <p className="mt-1 text-xs text-muted-foreground">Envie para quem vai participar do programa.</p>
                <div className="mt-4 flex gap-2">
                  <Input readOnly value={inviteUrl} className="font-mono text-xs" aria-label="Link do convidado" />
                  <Button variant="secondary" size="icon" onClick={() => void copy()} aria-label="Copiar link">
                    {copied ? <Check /> : <Copy />}
                  </Button>
                </div>
              </div>
              <div className="rounded-2xl border bg-card p-6">
                <div className="flex items-center justify-between">
                  <p className="font-display font-semibold">Gravação do mix</p>
                  {s.recording && <span className="font-mono text-sm text-onair">● {fmtTime(Math.max(0, now - (s.recStart ?? now)))}</span>}
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  {s.recording ? (
                    <Button variant="destructive" onClick={s.stopRecording}><Square /> Parar</Button>
                  ) : (
                    <Button onClick={s.startRecording}><Circle className="fill-current" /> Gravar</Button>
                  )}
                  {s.recordingUrl && (
                    <Button variant="outline" asChild>
                      <a href={s.recordingUrl} download={`wavelink-${studioId}.webm`}><Download /> Baixar</a>
                    </Button>
                  )}
                </div>
              </div>
            </aside>
          ) : (
            <aside className="rounded-2xl border bg-card p-6">
              <p className="font-display font-semibold">Dica</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Use fones de ouvido e fique perto do microfone. O apresentador controla o volume de cada participante.
              </p>
            </aside>
          )}
        </section>

        <section className="mt-10">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Users className="h-5 w-5 text-primary" /> No estúdio
            <span className="font-mono text-sm text-muted-foreground">{guests.length}/{MAX_CONNECTIONS}</span>
          </h2>
          {guests.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {role === "host" ? "Ninguém conectado ainda. Envie o link do convidado." : "Aguardando o apresentador…"}
            </p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {guests.map((p) => (
                <PeerCard key={p.id} peer={p} onVolume={(v) => s.setPeerVolume(p.id, v)} />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
