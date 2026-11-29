const tiles = {
  brand: "bg-brand-100 text-brand-700",
  amber: "bg-amber-100 text-amber-800",
  sky: "bg-sky-100 text-sky-800",
  slate: "bg-slate-200 text-slate-700",
} as const;

export function IconTile({
  children,
  tone = "brand",
  className = "",
}: {
  children: React.ReactNode;
  tone?: keyof typeof tiles;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tiles[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
