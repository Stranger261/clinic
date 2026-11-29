import { Inbox } from "lucide-react";

export function EmptyState({
  children,
  icon = <Inbox className="h-6 w-6" />,
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface/60 p-8 text-center text-muted">
      <div
        aria-hidden
        className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-700"
      >
        {icon}
      </div>
      {children}
    </div>
  );
}
