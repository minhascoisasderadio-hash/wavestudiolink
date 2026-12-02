import { useEffect, useRef } from "react";
import { getAudioContext } from "@/hooks/use-studio";

const SEGMENTS = 24;

export function LevelMeter({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!stream || !el || stream.getAudioTracks().length === 0) return;
    const ctx = getAudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    const segs = Array.from(el.children) as HTMLElement[];
    let raf = 0;
    let peak = 0;
    const tick = () => {
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const db = 20 * Math.log10(Math.sqrt(sum / buf.length) || 1e-8);
      const level = Math.max(0, Math.min(1, (db + 60) / 60));
      peak = Math.max(level, peak - 0.015);
      const lit = Math.round(peak * SEGMENTS);
      segs.forEach((s, i) => {
        s.dataset["on"] = i < lit ? "1" : "0";
      });
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      src.disconnect();
    };
  }, [stream]);

  return (
    <div ref={ref} className="flex h-3 w-full gap-[3px]" aria-hidden="true">
      {Array.from({ length: SEGMENTS }, (_, i) => (
        <span
          key={i}
          className={`meter-seg h-full flex-1 rounded-[2px] ${
            i >= SEGMENTS - 3 ? "meter-hot" : i >= SEGMENTS - 8 ? "meter-warm" : "meter-ok"
          }`}
        />
      ))}
    </div>
  );
}
