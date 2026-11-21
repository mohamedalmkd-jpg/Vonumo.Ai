"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Leistungsanzeige für echte Geräte: URL mit ?fps öffnen.
 * Misst im Browser des Besuchers: Bilder/s (Mittel, 1-%-Tief), Bildzeit, Hero-Renderauflösung,
 * Draw Calls und Dreiecke pro Bild (aus FlightScene → window.__heroStats) sowie Ladezeiten (Navigation Timing).
 */
export function FpsMeter() {
  const [on, setOn] = useState(false);
  const box = useRef<HTMLPreElement>(null);
  useEffect(() => { setOn(new URLSearchParams(window.location.search).has("fps")); }, []);
  useEffect(() => {
    if (!on) return;
    const times: number[] = [];
    let last = performance.now(), raf = 0, acc = 0;
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const lcp = { v: 0 };
    let po: PerformanceObserver | null = null;
    try { po = new PerformanceObserver((l) => { const e = l.getEntries().at(-1); if (e) lcp.v = e.startTime; }); po.observe({ type: "largest-contentful-paint", buffered: true }); } catch { /* nicht unterstützt */ }
    const tick = (t: number) => {
      const dt = t - last; last = t;
      times.push(dt); if (times.length > 240) times.shift();
      acc += dt;
      if (acc > 500 && box.current) {
        acc = 0;
        const avg = times.reduce((a, x) => a + x, 0) / times.length;
        const sorted = [...times].sort((a, b) => b - a);
        const low = sorted[Math.max(0, Math.floor(times.length * 0.01))];
        const s = (window as unknown as { __heroStats?: { calls: number; triangles: number; scale: number; w: number; h: number } }).__heroStats;
        const loaded = (window as unknown as { __vonumoLoaded?: boolean }).__vonumoLoaded;
        box.current.textContent = [
          `fps      ${(1000 / avg).toFixed(0)}   (1% tief ${(1000 / low).toFixed(0)})`,
          `Bildzeit ${avg.toFixed(1)} ms`,
          s ? `Render   ${s.w}×${s.h}  Skala ${s.scale.toFixed(2)}` : "Render   –",
          s ? `Draws    ${s.calls}   Dreiecke ${(s.triangles / 1000).toFixed(0)}k` : "",
          nav ? `HTML     ${nav.responseEnd.toFixed(0)} ms   DOM ${nav.domContentLoadedEventEnd.toFixed(0)} ms` : "",
          `LCP      ${lcp.v ? lcp.v.toFixed(0) + " ms" : "–"}   3D bereit ${loaded ? "ja" : "lädt…"}`,
          `Display  ${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x`,
        ].filter(Boolean).join("\n");
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); po?.disconnect(); };
  }, [on]);
  if (!on) return null;
  return <pre ref={box} aria-hidden="true" className="pointer-events-none fixed bottom-3 left-3 z-[99] whitespace-pre rounded-md bg-black/85 px-3 py-2 font-mono text-[11px] leading-[1.45] text-[#7dff9a]">fps …</pre>;
}
