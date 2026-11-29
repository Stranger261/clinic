"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

type Phase = "idle" | "loading" | "done";

// Feedback the moment someone clicks a link: a bar runs across the top, the page dims a little, and the clicked link shows
// it is busy. A second click on a link that is already loading is ignored, so people cannot pile up clicks.
// "routeKey" changes when the new page has arrived, which is the signal to finish.
export function ProgressBar({
  routeKey,
  timeoutMs = 15_000,
}: {
  routeKey: string;
  timeoutMs?: number;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const pending = useRef<{ href: string; el: HTMLAnchorElement } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(false);

  const clear = useCallback(() => {
    pending.current?.el.removeAttribute("aria-busy");
    pending.current = null;
    document.documentElement.removeAttribute("data-navigating");
    clearTimeout(timer.current);
  }, []);

  // Start: any click on a link to another page of this site.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      )
        return;
      const a = (e.target as Element | null)?.closest?.(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (
        !a ||
        (a.target && a.target !== "_self") ||
        a.hasAttribute("download")
      )
        return;

      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return; // leaving the site: the browser shows its own progress
      const there = url.pathname + url.search;
      if (there === window.location.pathname + window.location.search) return; // same page, or only a #section

      if (pending.current?.href === there) {
        // already on its way: ignore the extra click
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      pending.current?.el.removeAttribute("aria-busy"); // the visitor changed their mind: follow the newest link
      a.setAttribute("aria-busy", "true");
      pending.current = { href: there, el: a };
      document.documentElement.setAttribute("data-navigating", "true");
      setPhase("loading");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        clear();
        setPhase("idle");
      }, timeoutMs); // never leave the page looking busy for ever
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clear();
    };
  }, [clear, timeoutMs]);

  // Finish: the new page has arrived.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (!pending.current) return;
    clear();
    setPhase("done");
  }, [routeKey, clear]);

  useEffect(() => {
    if (phase !== "done") return;
    const t = setTimeout(() => setPhase("idle"), 450);
    return () => clearTimeout(t);
  }, [phase]);

  const style =
    phase === "loading"
      ? {
          transform: "scaleX(0.85)",
          opacity: 1,
          transition: "transform 10s cubic-bezier(0.1, 0.7, 0.2, 1)",
        }
      : phase === "done"
        ? {
            transform: "scaleX(1)",
            opacity: 0,
            transition: "transform 0.2s ease-out, opacity 0.3s ease-out 0.2s",
          }
        : { transform: "scaleX(0)", opacity: 0, transition: "none" };

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 z-60 h-0.75"
      >
        <div
          className="h-full origin-left bg-linear-to-r from-brand-400 via-brand-500 to-brand-600 shadow-[0_0_10px] shadow-brand-500/60"
          style={style}
        />
      </div>
      <div role="status" aria-live="polite" className="sr-only">
        {phase === "loading" ? "Loading page" : ""}
      </div>
    </>
  );
}

export default function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  return <ProgressBar routeKey={`${pathname}?${search}`} />;
}
