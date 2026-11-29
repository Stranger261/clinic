import { CircleAlert, CircleCheck, Info } from "lucide-react";

export type Variant = "primary" | "secondary" | "ghost" | "danger";
export type Size = "md" | "sm" | "xs";

const base =
  "inline-flex items-center justify-center rounded-full font-semibold transition disabled:opacity-50";
const sizes: Record<Size, string> = {
  md: "min-h-11 px-5 text-sm",
  sm: "min-h-10 px-4 text-sm sm:min-h-9",
  xs: "min-h-9 px-3 text-xs sm:min-h-8 sm:px-2.5",
};
const variants: Record<Variant, string> = {
  primary:
    "bg-brand-600 text-white shadow-sm shadow-brand-600/25 hover:brightness-110 active:brightness-95",
  secondary:
    "border border-line bg-surface text-ink hover:border-brand-200 hover:bg-brand-50",
  ghost: "text-brand-700 hover:bg-brand-50",
  danger: "border border-red-200 bg-surface text-red-700 hover:bg-red-50",
};

export const buttonClass = (variant: Variant = "primary", size: Size = "md") =>
  `${base} ${sizes[size]} ${variants[variant]}`;

export const inputClass =
  "min-h-11 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-base text-ink focus-visible:border-brand-500 sm:text-sm";

// The lift only applies on devices with a real hover (mouse/trackpad): on touch screens a tapped
// card would otherwise stay "lifted" until the next tap.
export const liftClass =
  "transform-gpu transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] [@media(hover:hover)]:hover:-translate-y-2 [@media(hover:hover)]:hover:scale-[1.02] [@media(hover:hover)]:hover:border-brand-300 [@media(hover:hover)]:hover:shadow-xl [@media(hover:hover)]:hover:shadow-brand-600/10 motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:hover:scale-100 cursor-pointer";

export const notices = {
  error: { style: "bg-red-50 text-red-800 ring-1 ring-red-300", Icon: CircleAlert },
  success: { style: "bg-brand-50 text-brand-800 ring-1 ring-brand-200", Icon: CircleCheck },
  info: { style: "bg-amber-50 text-amber-900 ring-1 ring-amber-200", Icon: Info },
} as const;

export const badges = {
  open: "bg-brand-100 text-brand-800",
  booked: "bg-sky-100 text-sky-800",
  confirmed: "bg-sky-100 text-sky-800",
  held: "bg-amber-100 text-amber-900",
  blocked: "bg-slate-200 text-slate-700",
  cancelled: "bg-slate-200 text-slate-700",
  completed: "bg-brand-100 text-brand-800",
  no_show: "bg-amber-100 text-amber-900",
  not_arrived: "bg-slate-200 text-slate-700",
  checked_in: "bg-sky-100 text-sky-800",
  ready: "bg-brand-100 text-brand-800",
  in_consultation: "bg-amber-100 text-amber-900",
} as const;
