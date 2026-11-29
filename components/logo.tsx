import { HeartPulse } from "lucide-react";
import { BRAND } from "@/lib/brand";

export default function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <span
      className={`flex items-center gap-2.5 font-semibold ${onDark ? "text-white" : ""}`}
    >
      <span
        aria-hidden
        className={`grid h-9 w-9 place-items-center rounded-xl text-white shadow-sm ${onDark ? "bg-white/15 ring-1 ring-white/25" : "bg-linear-to-br from-hero-from to-hero-to"}`}
      >
        <HeartPulse className="h-5 w-5" strokeWidth={2.4} />
      </span>
      {BRAND.name}
    </span>
  );
}
