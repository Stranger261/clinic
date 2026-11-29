"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Phase = "visible" | "hidden" | "shown";

// Things rise into place as you scroll down to them (once). Wrap any block in <Reveal>. "delay" (in seconds) staggers a row of cards.
// Safe by design: the page is fully visible when it first loads, with scripts off, and for people who prefer less motion.
// Only blocks that are still below the screen once the page is running are hidden, then revealed as they come into view.
export default function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("visible");

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return; // already on screen: leave it alone

    setPhase("hidden");
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setPhase("shown");
          io.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={phase === "shown" ? { transitionDelay: `${delay}s` } : undefined}
      className={`${className} ${phase === "hidden" ? "translate-y-8 opacity-0" : "translate-y-0 opacity-100"} ${phase === "shown" ? "transition duration-700 ease-out" : ""}`}
    >
      {children}
    </div>
  );
}
