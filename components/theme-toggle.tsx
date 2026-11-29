"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const ORDER = ["system", "light", "dark"] as const;
type Mode = (typeof ORDER)[number];

const META: Record<Mode, { label: string; Icon: typeof Sun }> = {
  system: { label: "Match my device", Icon: Monitor },
  light: { label: "Light", Icon: Sun },
  dark: { label: "Dark", Icon: Moon },
};

const subscribe = () => () => {};

// One button that steps through the three choices: match my device, then light, then dark, then round again.
// The icon shows what is on now. The choice is remembered. Before the page has loaded in the browser we do not know the
// choice yet, so it shows "match my device" (this avoids a flicker).
export default function ThemeToggle({
  className = "",
}: {
  className?: string;
}) {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const reduce = useReducedMotion();

  const current: Mode =
    mounted && (theme === "light" || theme === "dark") ? theme : "system";
  const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
  const { label, Icon } = META[current];

  return (
    <>
      <button
        type="button"
        onClick={() => setTheme(next)}
        aria-label={`Colour theme: ${label}. Switch to ${META[next].label}.`}
        title={`Theme: ${label}. Click for ${META[next].label}.`}
        className={`grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-muted transition hover:border-brand-300 hover:text-ink ${className}`}
      >
        <motion.span
          key={current}
          initial={reduce ? false : { opacity: 0, rotate: -70, scale: 0.6 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          transition={{ duration: 0.2 }}
          className="grid place-items-center"
        >
          <Icon aria-hidden className="h-4.5 w-4.5" />
        </motion.span>
      </button>
      <span role="status" className="sr-only">
        {mounted ? `${label} theme` : ""}
      </span>
    </>
  );
}
