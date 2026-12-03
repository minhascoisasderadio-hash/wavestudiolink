import logo from "@/assets/wave-link-logo.png.asset.json";

export function Logo({ className = "h-10" }: { className?: string }) {
  return <img src={logo.url} alt="Wave Link" className={`${className} w-auto rounded-md`} />;
}
