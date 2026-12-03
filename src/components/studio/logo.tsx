import { cn } from "@/lib/utils";

/** Renders the Wave Studio brand logo image. */
export function Logo({ className = "h-12" }: { className?: string }) {
  return (
    <img
      src="/wave-studio-logo.jpg"
      alt="Wave Studio"
      width={640}
      height={635}
      className={cn("w-auto rounded-lg object-cover ring-1 ring-primary/25", className)}
    />
  );
}
