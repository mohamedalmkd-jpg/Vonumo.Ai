import { CONTACT } from "@/lib/content";

/** Schlanke Fußzeile: Impressum und Datenschutz müssen in Deutschland immer erreichbar sein. */
export function Footer() {
  return (
    <footer className="relative border-t border-line bg-ink">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-[11px] uppercase tracking-[0.12em] text-mute sm:px-6">
        <span>© {new Date().getFullYear()} VONUMO</span>
        <span className="flex flex-wrap gap-4">
          <a href={`mailto:${CONTACT.email}`} className="normal-case tracking-normal hover:text-fg">{CONTACT.email}</a>
          <a href={CONTACT.phoneHref} className="hover:text-fg">{CONTACT.phone}</a>
          <a href="/impressum" className="hover:text-fg">Impressum</a>
          <a href="/datenschutz" className="hover:text-fg">Datenschutz</a>
        </span>
      </div>
    </footer>
  );
}
