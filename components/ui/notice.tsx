import { notices } from "@/constants/ui";

export const Notice = ({
  kind,
  children,
}: {
  kind: keyof typeof notices;
  children: React.ReactNode;
}) => {
  const { style, Icon } = notices[kind];
  return (
    <p
      className={`flex items-start gap-2.5 rounded-xl p-3 text-sm ${
        kind === "error" ? "font-medium" : ""
      } ${style}`}
    >
      <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
};
