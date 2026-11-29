"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Phase = "visible" | "hidden" | "shown";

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
