import { useEffect, useState } from "react";

interface CountUpProps {
  start?: number;
  end: number;
  duration?: number;
  separator?: string;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

function formatNumber(value: number, decimals: number, separator: string): string {
  const fixed = value.toFixed(decimals);
  if (!separator) {
    return fixed;
  }
  const [intPart, decPart] = fixed.split(".");
  const withSeparator = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  return decPart !== undefined ? `${withSeparator}.${decPart}` : withSeparator;
}

/**
 * Lightweight requestAnimationFrame counter replacing react-countup.
 */
export default function CountUp({
  start = 0,
  end,
  duration = 2,
  separator = "",
  decimals = 0,
  prefix = "",
  suffix = "",
  className,
}: CountUpProps) {
  const [value, setValue] = useState(start);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (duration <= 0 || prefersReducedMotion) {
      setValue(end);
      return;
    }

    let rafId = 0;
    const totalMs = duration * 1000;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / totalMs, 1);
      // easeOutExpo to match react-countup pacing
      const eased = progress === 1 ? 1 : 1 - 2 ** (-10 * progress);
      setValue(start + (end - start) * eased);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [start, end, duration]);

  return (
    <span className={className}>
      {prefix}
      {formatNumber(value, decimals, separator)}
      {suffix}
    </span>
  );
}
