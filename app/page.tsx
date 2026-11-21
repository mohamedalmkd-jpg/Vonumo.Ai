import { Nav } from "./components/Nav";
import { Hero } from "./components/Hero";
import { Footer } from "./components/Footer";
import { Stage } from "./components/three";

/** Nur die 3D-Kamerafahrt durch das VONUMO-Studio (sechs Kapitel) + rechtlich nötige Fußzeile. */
export default function Home() {
  return (
    <>
      <Stage />
      <Nav />
      <main id="main" className="relative z-10 overflow-x-clip">
        <Hero />
      </main>
      <div className="relative z-10"><Footer /></div>
    </>
  );
}
