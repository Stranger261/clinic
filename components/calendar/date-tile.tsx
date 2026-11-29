import { CLINIC_TIME_ZONE } from "@/lib/clinic";

const part = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: CLINIC_TIME_ZONE });
const month = part({ month: "short" });
const day = part({ day: "numeric" });
const weekday = part({ weekday: "short" });

// A little calendar page: month on top, a big day number, and the weekday.
export default function DateTile({
  iso,
  className = "",
}: {
  iso: string;
  className?: string;
}) {
  const d = new Date(iso);
  return (
    <div
      aria-hidden
      className={`grid h-18 w-16 shrink-0 place-items-center rounded-2xl bg-brand-50 py-1.5 text-center leading-none ring-1 ring-brand-100 ${className}`}
    >
      <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-700">
        {month.format(d)}
      </span>
      <span className="text-2xl font-semibold">{day.format(d)}</span>
      <span className="text-[11px] text-muted">{weekday.format(d)}</span>
    </div>
  );
}
