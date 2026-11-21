"use client";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Scramble } from "./Scramble";
import { FlightScene } from "./three";
import { Icon } from "./Icon";
import { MAIL } from "./Nav";
import { HeroHotspots } from "./HeroHotspots";
import { CHAPTERS, chapterAt, flight } from "./three/flight";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/**
 * Eine Zeile hinter einer Maske: gleitet beim Kapitelwechsel von unten herein und nach oben hinaus.
 * Nur transform/opacity (keine Filter) → läuft auf der GPU, ruckelt nicht neben der 3D-Szene.
 */
function Line({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className="block overflow-hidden pb-[0.1em] -mb-[0.1em]">
      <span data-ln className={`block ${className}`}>{text}</span>
    </span>
  );
}

// Zielpunkte beim Einrasten (innerhalb der Ruhebereiche, damit der leichte Vorschub sichtbar bleibt)
const REST_FWD = CHAPTERS.map((c, i) => (i === 0 ? 0 : c.from + (c.to - c.from) * 0.35));
const REST_BACK = CHAPTERS.map((c, i) => (i === 0 ? 0 : i === CHAPTERS.length - 1 ? 0.985 : c.to - (c.to - c.from) * 0.3));
const TITLES = ["Studio", "Näher am Studio", "Der Einblick", "Im Studio", "Unsere Expertise", "Die Lösung"];

const H2 = "text-[clamp(2.2rem,4.4vw,4.3rem)] font-light leading-[1.04] tracking-[-0.02em] text-fg/95";
const EYEBROW = "label font-mono tracking-[0.2em]";
const Arrow = () => <span aria-hidden="true">↗</span>;

/**
 * Hero als eine durchgehende Kamerafahrt (800svh Scrollweg, Bühne klebt oben) durch das VONUMO-Studio:
 * 01 Totale · 02 näher am Studio · 03 Einblick durch die Fassade · 04 Arbeitsplätze (Bildschirme starten)
 * · 05 V-Skulptur · 06 Schlussbild. Text erscheint erst, wenn die Kamera ruht; rückwärts läuft alles umgekehrt.
 */
export function Hero() {
  const wrap = useRef<HTMLElement>(null);

  useGSAP(() => {
    const el = wrap.current!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ch = gsap.utils.toArray<HTMLElement>("[data-chapter]", el);
    const tls: (gsap.core.Timeline | null)[] = ch.map(() => null);
    const root = document.documentElement;
    let current = -2;
    let loaded = !!(window as unknown as { __vonumoLoaded?: boolean }).__vonumoLoaded;
    gsap.set(ch, { autoAlpha: 0 });

    let mdir = 1, lastP = 0;
    const enter = (i: number) => {
      const c = ch[i];
      tls[i]?.kill();
      gsap.killTweensOf(c);
      const q = gsap.utils.selector(c);
      gsap.set(c, { autoAlpha: 1 });
      const tl = gsap.timeline();
      tls[i] = tl;
      if (reduce) { gsap.set([...q("[data-ln]"), ...q("[data-eyebrow]"), ...q("[data-up]")], { clearProps: "all" }); return; }
      // Zeilen steigen aus ihrer Maske (rückwärts: von oben), Rest folgt ruhig – nur transform/opacity
      tl.fromTo(q("[data-eyebrow]"), { y: 10 * mdir, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, ease: "power3.out" })
        .fromTo(q("[data-ln]"), { yPercent: 112 * mdir, rotate: 2 * mdir }, { yPercent: 0, rotate: 0, duration: 1.05, stagger: 0.075, ease: "expo.out" }, 0.05)
        .fromTo(q("[data-up]"), { y: 16 * mdir, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, stagger: 0.07, ease: "power3.out" }, 0.35);
    };
    const leave = (i: number) => {
      tls[i]?.kill();
      const c = ch[i], q = gsap.utils.selector(c);
      if (reduce) { gsap.set(c, { autoAlpha: 0 }); return; }
      // in Scrollrichtung hinaus: vorwärts nach oben, rückwärts nach unten
      const tl = gsap.timeline({ onComplete: () => { gsap.set(c, { autoAlpha: 0 }); } });
      tls[i] = tl;
      tl.to(q("[data-ln]"), { yPercent: -112 * mdir, duration: 0.38, stagger: 0.03, ease: "power2.in" }, 0)
        .to([...q("[data-eyebrow]"), ...q("[data-up]")], { autoAlpha: 0, y: -10 * mdir, duration: 0.25, ease: "power2.in" }, 0);
    };
    const rail = el.querySelector<HTMLElement>("[data-rail]");
    const navKeys = Array.from(document.querySelectorAll<HTMLElement>("[data-navk]"));
    const cue = el.querySelector<HTMLElement>("[data-cue]");
    const sync = (p: number) => {
      if (p !== lastP) mdir = p > lastP ? 1 : -1;
      lastP = p;
      flight.p = p;
      if (rail) rail.style.transform = `scaleY(${p})`;           // Fortschrittslinie: nur transform
      if (cue) cue.style.opacity = p < 0.012 ? "" : "0";
      const next = chapterAt(p);
      // Navigation weicht während der Kamerafahrten
      if (next === -1 && p > CHAPTERS[0].to) root.dataset.immersive = ""; else delete root.dataset.immersive;
      if (!loaded) return;
      if (next === current) return;
      if (current >= 0) leave(current);
      if (next >= 0) enter(next);
      current = next;
      flight.chapter = next;
      el.querySelectorAll<HTMLElement>("[data-dot]").forEach((d, k) => { d.dataset.on = k === next ? "1" : "0"; });
      navKeys.forEach((d) => { d.dataset.on = Number(d.dataset.navk) === next ? "1" : "0"; });
    };

    const st = ScrollTrigger.create({ trigger: el, start: "top top", end: "bottom bottom", onUpdate: (s) => sync(s.progress) });
    const vis = ScrollTrigger.create({ trigger: el, start: "top bottom", end: "bottom top", onToggle: (s) => (flight.visible = s.isActive) });
    flight.visible = vis.isActive || window.scrollY < el.offsetHeight;

    const onLoaded = () => { loaded = true; flight.started = true; sync(st.progress); };
    if (loaded) onLoaded(); else window.addEventListener("vonumo:loaded", onLoaded, { once: true });

    // Einrasten: eine Scroll-Geste = eine Kamerafahrt (richtungsabhängig, über Lenis). QA: ?nosnap hält jede Zwischenposition.
    const noSnap = new URLSearchParams(window.location.search).has("nosnap");
    let idle = 0, touching = false, dir = 1;
    const snap = () => {
      const lenis = window.__lenis;
      if (!lenis || touching || reduce || noSnap) return;
      const p = st.progress;
      if (p <= 0.001 || p >= 0.999) return;
      if (chapterAt(p) >= 0) return;
      const list = dir > 0 ? REST_FWD : REST_BACK;
      const target = dir > 0 ? list.find((r) => r > p) ?? 1 : [...list].reverse().find((r) => r < p) ?? 0;
      lenis.scrollTo(st.start + target * (st.end - st.start), { duration: 1.35, easing: (t: number) => 1 - Math.pow(1 - t, 4) });
    };
    const onScroll = () => {
      const lenis = window.__lenis;
      if (lenis && lenis.direction) dir = lenis.direction;
      clearTimeout(idle);
      idle = window.setTimeout(snap, 180);
    };
    const t0 = () => (touching = true), t1 = () => { touching = false; onScroll(); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("touchstart", t0, { passive: true });
    window.addEventListener("touchend", t1, { passive: true });

    return () => {
      clearTimeout(idle);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("touchstart", t0);
      window.removeEventListener("touchend", t1);
      window.removeEventListener("vonumo:loaded", onLoaded);
      delete root.dataset.immersive;
      st.kill(); vis.kill();
    };
  }, { scope: wrap });

  const goto = (k: number) => {
    const el = wrap.current; if (!el) return;
    const y = el.offsetTop + REST_FWD[k] * (el.offsetHeight - window.innerHeight);
    const l = window.__lenis; if (l) l.scrollTo(y, { duration: 1.6 }); else window.scrollTo(0, y);
  };
  // Sprünge zu Kapiteln: aus dem Menü (Ereignis) und von Buttons mit data-goto
  useEffect(() => {
    const onGoto = (e: Event) => goto((e as CustomEvent<number>).detail);
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-goto]");
      if (!a) return;
      e.preventDefault(); goto(Number(a.dataset.goto));
    };
    const el = wrap.current;
    window.addEventListener("vonumo:goto", onGoto);
    el?.addEventListener("click", onClick);
    return () => { window.removeEventListener("vonumo:goto", onGoto); el?.removeEventListener("click", onClick); };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section ref={wrap} id="top" aria-label="Einleitung" className="relative h-[800svh]">
      <div className="sticky top-0 h-[100svh] min-h-[560px] overflow-hidden">
        {/* Echte 3D-Szene: Blender-Pavillon, Innenraum, Bildschirme, V-Skulptur – three/FlightScene.tsx + three/Studio.tsx */}
        <FlightScene className="absolute inset-0" />
        {/* Lesbarkeit: weicher Verlauf hinter dem Text */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(4_4_6/0.82),rgb(4_4_6/0.55)_38%,transparent_62%)] md:bg-[linear-gradient(90deg,rgb(4_4_6/0.5),transparent_48%)]" />

        {/* 01 – Studio (Totale) */}
        <div data-chapter className="invisible absolute inset-0 mx-auto max-w-[1400px] px-4 sm:px-6">
          <div className="absolute left-4 right-4 top-[11%] sm:left-6 md:top-[22%] md:max-w-[40rem]">
            <p data-eyebrow className={EYEBROW}>01 / VONUMO Studio</p>
            <h1 className="mt-4 text-[clamp(2.2rem,4.2vw,4.2rem)] font-light leading-[1.04] tracking-[-0.02em] text-fg/95">
              <Line text="Websites, Interfaces" />
              <Line text="und KI-Systeme" />
              <Line text="mit Wirkung." className="font-semibold" />
            </h1>
            <p data-up className="mt-4 max-w-[26rem] text-[13px] leading-relaxed text-fg/75 sm:mt-5 sm:text-[15px]">Das digitale Studio für Web Design, Software-Entwicklung und KI-Lösungen für ambitionierte Unternehmen.</p>
            <div data-up className="pointer-events-auto mt-5 flex flex-wrap gap-2 sm:mt-7">
              <a href={MAIL} className="btn btn-solid" data-scramble-host><Scramble text="Projekt starten" hover onView={false} /><Arrow /></a>
              <a href="#top" data-goto="4" className="btn" data-scramble-host><Scramble text="Leistungen entdecken" hover onView={false} /><Arrow /></a>
            </div>
          </div>
          <ul data-up className="absolute bottom-8 left-6 hidden w-[min(46rem,52%)] grid-cols-4 divide-x divide-line-2 text-center text-[12px] leading-snug text-fg/85 md:grid">
            {[["globe", "Web Design & Experience"], ["code", "Software-Entwicklung"], ["layers", "KI-Systeme & Automatisierung"], ["bars", "Daten, Trading & Analytics"]].map(([i, t]) => (
              <li key={t} className="flex flex-col items-center gap-2 px-3"><Icon name={i} size={20} className="text-fg" />{t}</li>
            ))}
          </ul>
          <p data-up className="label absolute bottom-6 right-4 text-right sm:right-6 md:hidden">2–4 Wochen bis live<br /><span className="text-fg">Wartung inklusive</span></p>
        </div>

        {/* 02 – Näher am Studio */}
        <div data-chapter className="invisible absolute inset-0 mx-auto max-w-[1400px] px-4 sm:px-6">
          <p data-eyebrow className={`${EYEBROW} absolute left-4 top-[11%] sm:left-6 md:top-[12%]`}>02 / Näher am Studio</p>
          <p className="absolute bottom-20 right-4 max-w-[19rem] border-l border-line-2 pl-5 text-[clamp(1.25rem,1.9vw,1.6rem)] font-light leading-snug text-fg sm:right-6 md:bottom-24">
            {["Ein Studio, das", "Strategie, Design und", "Technologie vereint."].map((l) => <Line key={l} text={l} />)}
          </p>
        </div>

        {/* 03 – Der Einblick (Fassade) */}
        <div data-chapter className="invisible absolute inset-0 mx-auto max-w-[1400px] px-4 sm:px-6">
          <div className="absolute left-4 right-4 top-[11%] sm:left-6 md:top-[18%] md:max-w-[30rem]">
            <p data-eyebrow className={EYEBROW}>03 / Der Einblick</p>
            <h2 className={`mt-4 ${H2}`}>
              <Line text="Digitale Erlebnisse," />
              <Line text="die Marken stärken." />
            </h2>
            <p data-up className="mt-4 max-w-[24rem] text-[13px] leading-relaxed text-fg/75 sm:text-[15px]">Websites, Interfaces und KI-Lösungen, die nicht nur gut aussehen, sondern messbar Ergebnisse liefern.</p>
            <div data-up className="pointer-events-auto mt-6 flex flex-wrap gap-2">
              <a href="#top" data-goto="4" className="btn btn-solid" data-scramble-host><Scramble text="Leistungen ansehen" hover onView={false} /><Arrow /></a>
              <a href="#top" data-goto="3" className="btn" data-scramble-host><Scramble text="Im Studio" hover onView={false} /><Arrow /></a>
            </div>
          </div>
          <ul data-up className="absolute bottom-8 left-4 hidden gap-2 sm:left-6 md:flex">
            {[["bolt", "Performance"], ["layers", "Design & UX"], ["chip", "KI & Automatisierung"]].map(([i, t]) => (
              <li key={t} className="hud flex items-center gap-2 px-4 py-2.5 text-[12px] text-fg/90"><Icon name={i} size={16} />{t}</li>
            ))}
          </ul>
        </div>

        {/* 04 – Im Studio (Arbeitsplätze, Bildschirme starten) */}
        <div data-chapter className="invisible absolute inset-0 mx-auto max-w-[1400px] px-4 sm:px-6">
          <p data-eyebrow className={`${EYEBROW} absolute left-4 top-[11%] sm:left-6 md:top-[12%]`}>04 / Im Studio</p>
          <h2 className="absolute bottom-24 left-4 max-w-[26rem] text-[clamp(1.9rem,3.2vw,3rem)] font-light leading-[1.06] tracking-[-0.02em] text-fg sm:left-6 md:bottom-12">
            <Line text="Technologie," />
            <Line text="Kreativität und KI" />
            <Line text="unter einem Dach." />
          </h2>
          <p data-up className="absolute bottom-14 right-6 hidden max-w-[22rem] border-l border-line-2 pl-5 text-[13px] leading-relaxed text-fg/80 md:block">Ein interdisziplinäres Team aus Design, Entwicklung und KI – mit einem Ziel: digitale Produkte, die einen echten Unterschied machen.</p>
        </div>

        {/* 05 – Unsere Expertise (V-Skulptur) */}
        <div data-chapter className="invisible absolute inset-0 mx-auto max-w-[1400px] px-4 sm:px-6">
          <div className="absolute left-4 right-4 top-[11%] sm:left-6 md:top-[16%] md:max-w-[26rem]">
            <p data-eyebrow className={EYEBROW}>05 / Unsere Expertise</p>
            <h2 className={`mt-4 ${H2}`}>
              <Line text="Von der Idee" />
              <Line text="zum digitalen" />
              <Line text="Produkt." />
            </h2>
            <p data-up className="mt-4 hidden text-[13px] leading-relaxed text-fg/75 sm:block sm:text-[14px]">Wir konzipieren, gestalten und entwickeln hochwertige Websites, Plattformen und KI-Systeme – individuell, performant und zukunftssicher.</p>
            <ul data-up className="pointer-events-auto mt-6 hidden w-[17rem] space-y-2 md:block">
              {[["bars", "Web Design & UX"], ["code", "Software-Entwicklung"], ["spark", "KI-Lösungen"], ["bars", "Trading & Analytics"]].map(([i, t]) => (
                <li key={t}><a href={MAIL} className="hud group flex items-center gap-3 px-4 py-3 text-[13px] text-fg/90 transition-colors hover:border-a2 hover:text-fg"><Icon name={i} size={16} />{t}<span aria-hidden="true" className="ml-auto transition-transform group-hover:translate-x-1">→</span></a></li>
              ))}
            </ul>
          </div>
        </div>

        {/* 06 – Die Lösung (Schlussbild) */}
        <div data-chapter className="invisible absolute inset-0 mx-auto max-w-[1400px] px-4 sm:px-6">
          <div className="absolute left-4 right-4 top-[11%] sm:left-6 md:top-[13%] md:max-w-[38rem]">
            <p data-eyebrow className={EYEBROW}>06 / Die Lösung</p>
            <h2 className={`mt-4 ${H2}`}>
              <Line text="Digitale Lösungen für" />
              <Line text="ambitionierte Unternehmen." />
            </h2>
            <p data-up className="mt-4 max-w-[30rem] text-[13px] leading-relaxed text-fg/75 sm:text-[14px]">Websites, Software, KI-Systeme und datengetriebene Plattformen – integriert, skalierbar und mit messbarem Impact.</p>
            <div data-up className="pointer-events-auto mt-6 flex flex-wrap gap-2">
              <a href={MAIL} className="btn btn-solid" data-scramble-host><Scramble text="Projekt starten" hover onView={false} /><Arrow /></a>
              <a href={MAIL} className="btn" data-scramble-host><Scramble text="Strategie-Gespräch buchen" hover onView={false} /><Arrow /></a>
            </div>
          </div>
          {/* Fakten statt erfundener Kennzahlen – alles Zusagen aus unseren Leistungen */}
          <ul data-up className="absolute bottom-8 left-1/2 hidden w-[min(64rem,92%)] -translate-x-1/2 grid-cols-4 divide-x divide-line-2 text-center md:grid">
            {[["2–4 Wochen", "bis zum Launch"], ["DSGVO", "konform & ohne Tracking"], ["Ihr Code", "volles Eigentum"], ["∞", "skalierbare Lösungen"]].map(([a, b]) => (
              <li key={b} className="px-4"><p className="text-[clamp(1.4rem,2.2vw,2rem)] font-light text-fg">{a}</p><p className="mt-1 text-[12px] text-fg/70">{b}</p></li>
            ))}
          </ul>
        </div>

        <HeroHotspots />
        {/* Reiseleiste: füllt sich stufenlos mit dem Scrollen; Marken = Ruhepunkte der Kapitel (klickbar) */}
        <div className="pointer-events-auto absolute right-7 top-1/2 z-[6] hidden h-[44vh] -translate-y-1/2 md:block" role="group" aria-label="Kapitel">
          <span aria-hidden="true" className="absolute inset-y-0 right-[5px] w-px bg-white/15" />
          <span aria-hidden="true" data-rail className="absolute inset-y-0 right-[5px] w-px origin-top scale-y-0 bg-fg" />
          {TITLES.map((t, k) => (
            <button key={t} type="button" data-dot data-on={k === 0 ? "1" : "0"} aria-label={`Kapitel ${k + 1}: ${t}`} onClick={() => goto(k)}
              className="group absolute right-0 flex -translate-y-1/2 items-center gap-3" style={{ top: `${(k / (TITLES.length - 1)) * 100}%` }}>
              <span className="whitespace-nowrap text-[12px] text-fg opacity-0 transition-[opacity,transform] duration-500 [transform:translateX(6px)] group-hover:opacity-70 group-hover:[transform:none] group-data-[on=1]:opacity-100 group-data-[on=1]:[transform:none]">{t}</span>
              <span className="block h-[11px] w-[11px] rounded-full border border-white/40 bg-ink transition-[background-color,border-color,transform] duration-500 group-hover:border-fg group-data-[on=1]:scale-110 group-data-[on=1]:border-fg group-data-[on=1]:bg-fg" />
            </button>
          ))}
        </div>
        {/* Scroll-Hinweis, nur ganz am Anfang */}
        <div data-cue aria-hidden="true" className="pointer-events-none absolute bottom-6 left-4 z-[6] flex flex-col items-start gap-2 text-[12px] text-fg/70 transition-opacity duration-700 md:bottom-10 md:left-auto md:right-24 md:items-center">
          <span className="md:hidden">Scrollen</span><span className="hidden md:inline">Scrollen, um das Studio zu betreten</span>
          <span className="relative block h-9 w-px overflow-hidden bg-white/15"><span className="absolute inset-x-0 top-0 block h-1/2 animate-[cue_1.8s_cubic-bezier(.65,0,.35,1)_infinite] bg-fg" /></span>
        </div>
      </div>
    </section>
  );
}
