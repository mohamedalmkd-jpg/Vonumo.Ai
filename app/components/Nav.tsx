"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CONTACT } from "@/lib/content";
import { Logo } from "./Logo";
import { Scramble } from "./Scramble";

/** Kapitel der 3D-Kamerafahrt (Hero) – Klick springt zur Ruheposition des Kapitels. */
const CHAPTER_LINKS = [
  { k: 0, label: "Studio" },
  { k: 2, label: "Einblick" },
  { k: 3, label: "Im Studio" },
  { k: 4, label: "Expertise" },
  { k: 5, label: "Lösung" },
] as const;

export const gotoChapter = (k: number) => window.dispatchEvent(new CustomEvent("vonumo:goto", { detail: k }));
export const MAIL = `mailto:${CONTACT.email}?subject=${encodeURIComponent("Projektanfrage VONUMO")}`;

export function Nav() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);

  return (
    <>
      <header className="site-header fixed inset-x-0 top-0 z-50 border-b border-line bg-ink/85">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between px-4 sm:px-6">
          <a href="#top" onClick={(e) => { e.preventDefault(); gotoChapter(0); }} className="flex items-center gap-2" aria-label="VONUMO – zum Anfang">
            <Logo className="h-6 w-6 text-fg" />
            <span className="text-[18px] font-medium tracking-[0.06em]">VONUMO</span>
          </a>
          <nav aria-label="Kapitel" className="hidden md:block">
            <ul className="flex items-center gap-8 text-[14px]">
              {CHAPTER_LINKS.map((c) => (
                <li key={c.k}>
                  <button type="button" onClick={() => gotoChapter(c.k)} data-navk={c.k} data-on={c.k === 0 ? "1" : "0"}
                    className="group relative py-2 text-fg/60 transition-colors duration-300 hover:text-fg data-[on=1]:text-fg">
                    {c.label}
                    <span aria-hidden="true" className="absolute -bottom-0.5 left-0 h-px w-full origin-left scale-x-0 bg-fg transition-transform duration-500 [transition-timing-function:cubic-bezier(.16,1,.3,1)] group-data-[on=1]:scale-x-100" />
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-3">
            <a href={MAIL} className="btn hidden !px-4 !py-2 sm:inline-flex" data-scramble-host><Scramble text="Projekt starten" hover onView={false} /><span aria-hidden="true">↗</span></a>
            <button type="button" className="grid h-9 w-9 place-items-center rounded-full border border-line-2 transition-colors hover:border-fg md:hidden" aria-expanded={open} aria-controls="mnav" aria-label={open ? "Menü schließen" : "Menü öffnen"} onClick={() => setOpen((o) => !o)}>
              <span className="relative block h-2.5 w-3.5">
                <span className={`absolute left-0 h-px w-3.5 bg-current transition-all ${open ? "top-[5px] rotate-45" : "top-0"}`} />
                <span className={`absolute left-0 top-[5px] h-px w-3.5 bg-current transition-opacity ${open ? "opacity-0" : ""}`} />
                <span className={`absolute left-0 h-px w-3.5 bg-current transition-all ${open ? "top-[5px] -rotate-45" : "top-[10px]"}`} />
              </span>
            </button>
          </div>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.nav id="mnav" aria-label="Mobile Navigation" initial={{ clipPath: "inset(0 0 100% 0)" }} animate={{ clipPath: "inset(0 0 0% 0)" }} exit={{ clipPath: "inset(0 0 100% 0)" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-0 top-14 z-40 border-b border-line bg-ink p-4 md:hidden">
            {CHAPTER_LINKS.map((c, i) => (
              <button key={c.k} type="button" onClick={() => { setOpen(false); gotoChapter(c.k); }} className="flex w-full items-baseline justify-between border-b border-line py-4 text-left">
                <span className="dot text-4xl">{c.label}</span><span className="label">0{i + 1}</span>
              </button>
            ))}
            <a href={MAIL} onClick={() => setOpen(false)} className="btn btn-solid mt-4 w-full">Projekt starten</a>
          </motion.nav>
        )}
      </AnimatePresence>
    </>
  );
}
