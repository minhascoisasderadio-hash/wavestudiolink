import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AudioWaveform, Disc3, Globe, Radio, SlidersHorizontal, Users, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/studio/logo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Wave Link — Sua transmissão ao vivo em qualquer navegador" },
      { name: "description", content: "Áudio sobre IP em alta definição para rádio, podcast e transmissões. Crie um estúdio, envie o link e entre no ar." },
      { property: "og:title", content: "Wave Link — Sua transmissão ao vivo em qualquer navegador" },
      { property: "og:description", content: "Áudio sobre IP em alta definição para rádio, podcast e transmissões." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: AudioWaveform, title: "Áudio HD de verdade", text: "Opus full-band 48 kHz, estéreo, de 64 até 510 kbps." },
  { icon: Users, title: "Até 12 conexões", text: "Vários convidados ao mesmo tempo, cada um com volume próprio." },
  { icon: Zap, title: "Baixa latência", text: "WebRTC ponto a ponto, com medição de RTT, jitter e perda." },
  { icon: Globe, title: "Qualquer navegador", text: "Computador ou celular. O convidado só abre o link." },
  { icon: Disc3, title: "Gravação do mix", text: "O apresentador grava o programa completo direto no navegador." },
  { icon: SlidersHorizontal, title: "Modo estúdio", text: "Sem filtros de voz: o som do seu microfone, intacto." },
];

function Index() {
  const navigate = useNavigate();
  const create = () => {
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
    void navigate({ to: "/estudio/$id", params: { id } });
  };

  return (
    <div className="min-h-screen overflow-hidden">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <Button variant="outline" onClick={create}>Criar estúdio</Button>
      </header>

      <main>
        <section className="relative mx-auto max-w-6xl px-5 pb-20 pt-16 md:pt-24">
          <div className="hero-glow pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px]" />
          <img
            src="/wave-studio-logo.jpg"
            alt="Wave Studio"
            fetchPriority="high"
            width={640}
            height={635}
            className="mb-10 h-auto w-full max-w-xs rounded-2xl border border-primary/25 shadow-[0_0_50px_-12px_var(--wave-2)]"
          />
          <p className="inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs uppercase tracking-widest text-primary">
            <span className="h-2 w-2 animate-pulse rounded-full bg-onair" /> Ao vivo · Áudio sobre IP
          </p>
          <h1 className="mt-6 max-w-4xl font-display text-5xl font-bold leading-[1.02] tracking-tight md:text-7xl">
            Sua transmissão ao vivo, <span className="text-gradient">em qualquer navegador.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            Áudio sobre IP em alta definição para rádio, podcast e transmissões. Crie um estúdio, envie o link e entre no ar.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Button size="lg" className="h-12 px-6 text-base" onClick={create}>
              <Radio /> Criar estúdio
            </Button>
            <span className="font-mono text-xs text-muted-foreground">Grátis · sem instalar nada</span>
          </div>

          <div className="wave-bars mt-16 flex h-24 items-end gap-1.5" aria-hidden="true">
            {Array.from({ length: 64 }, (_, i) => (
              <span key={i} style={{ animationDelay: `${(i % 16) * 0.08}s`, height: `${20 + ((i * 37) % 80)}%` }} />
            ))}
          </div>
        </section>

        <section className="border-t">
          <div className="mx-auto grid max-w-6xl gap-px bg-border sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-background p-8">
                <f.icon className="h-6 w-6 text-primary" />
                <h2 className="mt-5 font-display text-xl font-semibold">{f.title}</h2>
                <p className="mt-2 text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-3xl font-bold">Três passos e você está no ar</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {["Crie seu estúdio com um clique.", "Envie o link para seus convidados.", "Ajuste os volumes, grave e transmita."].map((t, i) => (
              <li key={t} className="rounded-2xl border bg-card p-6">
                <span className="font-mono text-sm text-primary">0{i + 1}</span>
                <p className="mt-3 text-lg">{t}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted-foreground">
          <Logo />
          <span>© {new Date().getFullYear()} Wave Link</span>
        </div>
      </footer>
    </div>
  );
}
