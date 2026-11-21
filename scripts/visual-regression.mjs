// Visuelle Regressionstests: Screenshots fester Abschnitte (Desktop + iPhone) gegen gespeicherte Referenzen.
// Läuft mit „reduzierter Bewegung“ (keine Zufallsanimationen) und blendet WebGL-Flächen aus,
// weil Software-GL nicht pixelgleich rendert. Geprüft werden Layout, Typo, Farben, Abstände.
//   node scripts/visual-regression.mjs --update   → Referenzen neu schreiben (tests/visual/baseline)
//   node scripts/visual-regression.mjs            → vergleichen; Diffs in tests/visual/diff, Exit-Code 1 bei Abweichung
// Server muss laufen (npx next start -p 3100).
import { createRequire } from "node:module";
// Playwright ist global vorinstalliert (gleiche Version wie der Browser) → über NODE_PATH laden
const { chromium, devices } = createRequire(import.meta.url)("playwright");
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const update = process.argv.includes("--update");
const THRESHOLD = 0.002; // max. Anteil abweichender Pixel
// Seite nur noch Hero (3D) + Fußzeile: geprüft werden Kopfzeile, Fußzeile und die Rechtsseiten
const TARGETS = [["/impressum", "main", "impressum"], ["/datenschutz", "main", "datenschutz"], ["/", "header", "kopf"], ["/", "footer", "fuss"]]; // Rechtsseiten zuerst (nach der 3D-Seite hängt der Software-Renderer)
const DEVICES = { desktop: { viewport: { width: 1440, height: 900 } }, iphone: { ...devices["iPhone 15"], deviceScaleFactor: 1 } };
for (const d of ["baseline", "current", "diff"]) mkdirSync(`tests/visual/${d}`, { recursive: true });

let failed = 0;
for (const [dev, opts] of Object.entries(DEVICES)) {
  const browser = await chromium.launch(); // frischer Browser pro Gerät (Software-GL hängt nach der 3D-Seite)
  const ctx = await browser.newContext({ ...opts, reducedMotion: "reduce" });
  let page = null;
  let at = "";
  for (const [path, sel, id] of TARGETS) {
    if (path !== at) {
      // eigener Tab pro Seite: die 3D-Seite blockiert im Software-Renderer sonst das Wegnavigieren
      if (page) await page.close({ runBeforeUnload: false });
      page = await ctx.newPage();
      await page.goto(BASE + path, { waitUntil: "load" });
      if (path === "/") await page.waitForFunction(() => window.__vonumoLoaded, null, { timeout: 120000 });
      await page.addStyleTag({ content: "canvas{visibility:hidden!important} *{caret-color:transparent!important}" });
      at = path;
    }
    const name = `${dev}-${id}.png`;
    let shot;
    if (sel === "header") {
      // feste Kopfzeile oben (am Seitenanfang, vor der Kamerafahrt)
      await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(600);
      const vw = page.viewportSize().width;
      shot = await page.screenshot({ clip: { x: 0, y: 0, width: vw, height: 56 }, animations: "disabled", timeout: 300000 });
    } else if (path !== "/") {
      await page.waitForTimeout(600);
      shot = await page.screenshot({ fullPage: true, animations: "disabled", timeout: 300000 }); // Rechtsseiten: ohne WebGL
    } else {
      if (sel === "footer") await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(800);
      // Ausschnitt über das Rechteck statt Element-Screenshot (die 3D-Seite scrollt/rendert weiter → nie „stabil“)
      const r = await page.evaluate((q) => { const b = document.querySelector(q).getBoundingClientRect(); return { x: Math.max(0, b.left), y: Math.max(0, b.top), width: Math.min(b.width, innerWidth), height: Math.min(b.height, innerHeight - Math.max(0, b.top)) }; }, sel);
      shot = await page.screenshot({ clip: r, animations: "disabled", timeout: 300000 });
    }
    if (update || !existsSync(`tests/visual/baseline/${name}`)) { writeFileSync(`tests/visual/baseline/${name}`, shot); console.log("baseline", name); continue; }
    writeFileSync(`tests/visual/current/${name}`, shot);
    const a = PNG.sync.read(readFileSync(`tests/visual/baseline/${name}`)), b = PNG.sync.read(shot);
    if (a.width !== b.width || a.height !== b.height) { console.log(`✗ ${name}: Größe ${a.width}×${a.height} → ${b.width}×${b.height}`); failed++; continue; }
    const diff = new PNG({ width: a.width, height: a.height });
    const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
    const ratio = n / (a.width * a.height);
    if (ratio > THRESHOLD) { writeFileSync(`tests/visual/diff/${name}`, PNG.sync.write(diff)); console.log(`✗ ${name}: ${(ratio * 100).toFixed(2)} % abweichend`); failed++; }
    else console.log(`✓ ${name}: ${(ratio * 100).toFixed(3)} %`);
  }
  await ctx.close();
  await browser.close();
}
process.exit(failed ? 1 : 0);
