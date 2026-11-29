import { liftClass } from "@/constants";
import { twMerge } from "tailwind-merge";

export function Card({
  children,
  className = "",
  lift = false,
}: {
  children: React.ReactNode;
  className?: string;
  lift?: boolean;
}) {
  return (
    <div
      className={twMerge(
        "rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-6",
        lift && liftClass,
        className,
      )}
    >
      {children}
    </div>
  );
}
