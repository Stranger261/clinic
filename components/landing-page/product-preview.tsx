import { MINI_DAYS, MINI_TONE } from "@/constants";
import { CircleCheck, HeartPulse } from "lucide-react";

export default function ProductPreview() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md">
      <div className="rounded-3xl border border-line bg-surface p-4 shadow-soft sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold">Pick a day</p>
            <p className="text-xs text-muted">Dr. Reyes · General Medicine</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-500" />{" "}
            Live
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {MINI_DAYS.map((t, i) => (
            <span
              key={i}
              className={`grid h-9 place-items-center rounded-lg text-xs font-semibold ${MINI_TONE[t]} ${i === 10 ? "ring-2 ring-brand-500 ring-offset-2 ring-offset-surface" : ""}`}
            >
              {i + 1}
            </span>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs font-medium">
          {["9:00", "9:35", "10:10", "10:45"].map((t, i) => (
            <span
              key={t}
              className={`rounded-lg border px-2 py-2 ${i === 2 ? "border-brand-600 bg-brand-600 text-white" : i === 1 ? "border-transparent bg-slate-100 text-slate-500 line-through" : "border-brand-300 bg-brand-50 text-brand-800"}`}
            >
              {t}
            </span>
          ))}
        </div>
      </div>

      <div
        className="fade-up absolute -right-1 -top-5 flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-sm shadow-soft sm:-right-8"
        style={{ ["--delay" as string]: "0.35s" }}
      >
        <CircleCheck className="h-5 w-5 text-brand-600" />
        <span>
          <span className="block font-semibold leading-tight">
            Appointment confirmed
          </span>
          <span className="block text-xs text-muted">Tuesday, 10:10</span>
        </span>
      </div>
      <div
        className="fade-up absolute -bottom-5 -left-1 flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-sm shadow-soft sm:-left-8"
        style={{ ["--delay" as string]: "0.55s" }}
      >
        <HeartPulse className="h-5 w-5 text-brand-600" />
        <span>
          <span className="block font-semibold leading-tight">
            Vitals recorded
          </span>
          <span className="block text-xs text-muted">Ready for the doctor</span>
        </span>
      </div>
    </div>
  );
}
