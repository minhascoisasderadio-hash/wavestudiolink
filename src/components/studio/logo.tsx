import { cn } from "@/lib/utils";

/** Renders the Wave Link logo image with configurable sizing. */
export function WaveMark({
  className = "h-10 w-auto",
  decorative = true,
}: {
  className?: string;
  decorative?: boolean;
}) {
  return (
    <img
      src="/logo.png"
      alt={decorative ? "" : "Wave Link"}
      aria-hidden={decorative ? "true" : undefined}
      width={1024}
      height={682}
      className={cn("object-contain", className)}
    />
  );
}

/** Primary Wave Link brand logo used in headers and footers. */
export function Logo({ className = "h-12 w-auto" }: { className?: string }) {
  return (
    <span className="inline-flex items-center">
      <WaveMark className={className} decorative={false} />
    </span>
  );
}
