"use client";
import { useFrame } from "@react-three/fiber";
import { MeshReflectorMaterial } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { makeFacetedV, vMaterials } from "./env";
import { flight } from "./flight";
import { Model, preloadModels } from "./Models";
import { PavilionModel } from "./Pavilion";
import { pbrSet, tex } from "./pbr";
import { makeMarble, makeSign } from "./textures";
import { Monitor, ScreenGlow, useDemoScreen, type DemoKind } from "./Screens";

/*
 * VONUMO-Studio bei Nacht (Zielbild: Mockups des Inhabers, Nov. 2026): nasser, spiegelnder Vorplatz,
 * warme Holz-Untersicht mit Downlights, Neonkanten in Blau/Violett, Innenraum mit Möbeln,
 * Pflanzen, Bildschirmen, Marmorwand und leuchtender V-Skulptur. Gipfel mit Schnee, Sterne, Nadelbäume.
 * Koordinaten in Metern. Glasfront nach +z.
 */
const FLOOR = 2.125, CEIL = 5.625, FRONT = 3.4, BACK = -4.7, LEFT = -5.6, RIGHT = 6.8;
/** Gebäude wird um SINK abgesenkt (niedriger Sockel wie im Zielbild); Kameras in FlightScene sind darauf abgestimmt. */
export const SINK = 1.4;
const glow = (hex: string, k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false });

function Sky() {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec3 vP;
      void main(){
        float h = vP.y;
        vec3 top = vec3(0.008,0.014,0.05), hor = vec3(0.07,0.13,0.38);
        vec3 col = mix(hor, top, smoothstep(-0.02, 0.5, h));
        col += vec3(0.08,0.14,0.42) * exp(-abs(h-0.08)*7.0) * 0.5;
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), []);
  return <mesh material={mat} frustumCulled={false}><sphereGeometry args={[2600, 48, 24]} /></mesh>;
}

function Stars({ count }: { count: number }) {
  const geo = useMemo(() => {
    const p = new Float32Array(count * 3), c = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const th = Math.random() * Math.PI * 2, y = 0.08 + Math.pow(Math.random(), 0.7) * 0.92, rr = Math.sqrt(1 - y * y);
      p.set([Math.cos(th) * rr * 2500, y * 2500, Math.sin(th) * rr * 2500], i * 3); // hinter dem Gebirge (sonst Sterne vor den Gipfeln)
      const b = 0.25 + Math.pow(Math.random(), 3) * 1.1; c.set([b * 0.88, b * 0.93, b * 1.08], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    return g;
  }, [count]);
  return <points geometry={geo} frustumCulled={false}><pointsMaterial size={1} sizeAttenuation={false} vertexColors fog={false} transparent opacity={0.9} toneMapped={false} /></points>;
}


/**
 * Gebirgsmaterial: echte Fels- und Schneetexturen (Poly Haven) triplanar projiziert – Farbe UND Normalen –,
 * Schnee nach Höhe und Neigung (steile Flanken bleiben Fels).
 */
const TERRAIN_VERT_HEAD = `attribute float snow; varying float vSnow; varying vec3 vWP; varying vec3 vWN;`;
const TERRAIN_FRAG_HEAD = `
  uniform sampler2D tRock; uniform sampler2D tRockN; uniform sampler2D tSnow; uniform sampler2D tSnowN;
  varying float vSnow; varying vec3 vWP; varying vec3 vWN;
  vec3 triW(vec3 n){ vec3 w = pow(abs(n), vec3(4.)); return w / (w.x + w.y + w.z); }
  vec3 tri(sampler2D t, vec3 p, vec3 w){ return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z; }
  vec3 triN(sampler2D t, vec3 p, vec3 w, vec3 n){
    vec3 nx = texture2D(t, p.zy).xyz * 2. - 1., ny = texture2D(t, p.xz).xyz * 2. - 1., nz = texture2D(t, p.xy).xyz * 2. - 1.;
    nx = vec3(nx.xy + n.zy, n.x); ny = vec3(ny.xy + n.xz, n.y); nz = vec3(nz.xy + n.xy, n.z);
    return normalize(nx.zyx * w.x + ny.xzy * w.y + nz.xyz * w.z);
  }`;
/*
 * Fernes Material (Gebirge, äußerer Boden): Punkt- und Spotlichter des Pavillons reichen max. 12 Einheiten weit,
 * three.js rechnet sie aber trotzdem für jeden Pixel durch. Hier werden sie aus dem Shader entfernt –
 * gleiches Bild, deutlich weniger Rechenarbeit auf großen Bildflächen (Gebirge füllt in Kap. 1–2 halb das Bild).
 */
// three.js setzt die Lichtanzahl erst nach onBeforeCompile per Textersetzung ein → hier die Schleifen
// für Punkt- und Spotlichter im Licht-Chunk selbst auf 0 setzen (Mond, Gegenlicht, Himmel, HDRI bleiben)
const FAR_LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(/\bNUM_(POINT|SPOT)_LIGHTS\b/g, "0");
function stripLocalLights(sh: { fragmentShader: string }) {
  sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_begin>", FAR_LIGHTS);
}
function farMaterial(params: THREE.MeshStandardMaterialParameters) {
  const m = new THREE.MeshStandardMaterial(params);
  m.onBeforeCompile = stripLocalLights;
  m.customProgramCacheKey = () => "far";
  return m;
}

function terrainMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, envMapIntensity: 0.5 });
  const u = { tRock: { value: tex("rock_diff", { srgb: true }) }, tRockN: { value: tex("rock_nor") }, tSnow: { value: tex("snow_diff", { srgb: true }) }, tSnowN: { value: tex("snow_nor") } };
  m.customProgramCacheKey = () => "terrain-far";
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    stripLocalLights(sh);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n${TERRAIN_VERT_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvSnow = snow; vWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${TERRAIN_FRAG_HEAD}`)
      .replace("#include <map_fragment>", `
        vec3 tw = triW(normalize(vWN)); vec3 tp = vWP / 28.;
        vec3 rockC = tri(tRock, tp, tw) * vec3(0.26, 0.32, 0.52);     // Fels im Mondlicht: kühl, nicht braun
        vec3 snowC = tri(tSnow, tp * 0.6, tw) * vec3(0.95, 1.02, 1.2);
        diffuseColor.rgb = mix(rockC, snowC, vSnow);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor = mix(0.94, 0.62, vSnow);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        // Mondlicht auf Schnee: kühles Eigenleuchten, nach oben stärker → helle Grate vor dem Nachthimmel
        totalEmissiveRadiance += mix(rockC * vec3(0.06, 0.08, 0.16), snowC * vec3(0.42, 0.5, 0.75), vSnow) * smoothstep(10., 160., vWP.y);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec3 wn0 = normalize(vWN); vec3 tw2 = triW(wn0); vec3 tp2 = vWP / 28.;
          vec3 wn = normalize(mix(triN(tRockN, tp2, tw2, wn0), triN(tSnowN, tp2 * 0.6, tw2, wn0), vSnow * 0.7));
          normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`);
  };
  return m;
}

/*
 * Echtes Gelände: Walliser Alpen (Zermatt, Monte Rosa) aus offenen Höhendaten (AWS Terrain Tiles, Mapzen/SRTM),
 * 512×342 Proben ≈ 80 m, 16 bit in R/G von public/terrain/alps.png (1216–4520 m).
 * Maßstab 0,046 Einheiten/m: Band am Horizont, Süden (höchste Grate) hinten.
 */
function hash2(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }

const DEM = { url: "/terrain/alps.png", lo: 1215.6, hi: 4520.3, w: 2200, z0: -900, x: 0 } as const;

async function loadHeights(): Promise<{ data: Float32Array; cols: number; rows: number }> {
  const blob = await (await fetch(DEM.url)).blob();
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(bmp, 0, 0);
  const px = x.getImageData(0, 0, c.width, c.height).data, data = new Float32Array(c.width * c.height);
  for (let i = 0; i < data.length; i++) data[i] = DEM.lo + ((px[i * 4] * 256 + px[i * 4 + 1]) / 65535) * (DEM.hi - DEM.lo);
  return { data, cols: c.width, rows: c.height };
}

function Peaks({ mobile }: { mobile: boolean }) {
  const mat = useMemo(terrainMaterial, []);
  const [geo, setGeo] = useState<THREE.BufferGeometry | null>(null);
  useEffect(() => {
    let alive = true;
    loadHeights().then(({ data, cols, rows }) => {
      if (!alive) return;
      const step = mobile ? 3 : 2, gx = Math.floor((cols - 1) / step), gz = Math.floor((rows - 1) / step);
      const depth = DEM.w * (rows / cols); // gleicher Maßstab in x und z (≈0,046 Einheiten pro Meter)
      const g = new THREE.PlaneGeometry(DEM.w, depth, gx, gz);
      g.rotateX(-Math.PI / 2);
      g.translate(DEM.x, 0, DEM.z0 - depth / 2);
      const p = g.attributes.position;
      for (let iz = 0; iz <= gz; iz++) for (let ix = 0; ix <= gx; ix++) {
        const i = iz * (gx + 1) + ix;
        // Blick nach Süden-Nord gespiegelt: die hohen Grate (Monte Rosa, Matterhorn) liegen vorne im Band
        const r = Math.min(rows - 1, (gz - iz) * step), c = Math.min(cols - 1, (gx - ix) * step);
        const hm = data[r * cols + c];
        const u = ix / gx, v = iz / gz;
        const fade = THREE.MathUtils.smoothstep(v, 0.0, 0.12) * THREE.MathUtils.smoothstep(u, 0, 0.08) * THREE.MathUtils.smoothstep(1 - u, 0, 0.08);
        const y = (hm - 1900) * 0.046 * 3.0; // Meter → Einheiten; Überhöhung 1,8 = Tele-Wirkung des Referenzbilds
        p.setY(i, Math.max(y, -6) * fade - 6 * (1 - fade));
      }
      g.computeVertexNormals();
      const n = g.attributes.normal, snow = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), ny = n.getY(i);
        // Schneegrenze ≈ 2900 m → (2900−1700)·0,046 ≈ 55 Einheiten; steile Flanken bleiben Fels
        snow[i] = THREE.MathUtils.smoothstep(y + (hash2(p.getX(i), p.getZ(i)) - 0.5) * 22, 95, 165) * THREE.MathUtils.smoothstep(ny, 0.12, 0.42);
      }
      g.setAttribute("snow", new THREE.BufferAttribute(snow, 1));
      setGeo(g);
    }).catch(() => {});
    return () => { alive = false; };
  }, [mobile]);
  useEffect(() => () => geo?.dispose(), [geo]);
  return geo ? <mesh geometry={geo} material={mat} /> : null;
}

/**
 * Licht, das nur von außen wirkt: lässt den Innenraum durch die Glasfront hell und blau leuchten (Referenz Kap. 01–02)
 * und blendet beim Durchfahren der Glasfront (Fortschritt ≈ 0,46–0,56) auf die Innenraum-Stärke ab.
 */
function OutsideLight({ out, inside = 0, ...props }: { out: number; inside?: number; position: [number, number, number]; distance: number; color: string }) {
  const ref = useRef<THREE.PointLight>(null);
  useFrame(() => { if (ref.current) { const k = THREE.MathUtils.smoothstep(flight.p, 0.46, 0.56); ref.current.intensity = out + (inside - out) * k; } });
  return <pointLight ref={ref} intensity={out} decay={2} {...props} />;
}

/** Spot von der Decke senkrecht nach unten: echte Lichtinseln auf Podest und nassem Boden. */
function SpotDown({ position, intensity = 40, color = "#ffc590", angle = 0.75 }: { position: [number, number, number]; intensity?: number; color?: string; angle?: number }) {
  const light = useMemo(() => {
    const l = new THREE.SpotLight(color, intensity, 9, angle, 1, 2);
    l.position.set(...position);
    l.target.position.set(position[0], position[1] - 5, position[2] + 0.6);
    return l;
  }, [position, intensity, color, angle]);
  return <><primitive object={light} /><primitive object={light.target} /></>;
}

/** Dunkles, eingelassenes Paneel in der Marmorwand mit leuchtender V-Kontur (Referenz: Innenraum). */
function WallLogo({ position }: { position: [number, number, number] }) {
  // facettiertes V (wie die Skulptur), nur die Fasen leuchten weiß → klare Lichtkontur auf dunklem Paneel
  const geo = useMemo(makeFacetedV, []);
  const mats = useMemo(() => [
    new THREE.MeshStandardMaterial({ color: "#07080c", metalness: 0.9, roughness: 0.25 }),
    new THREE.MeshStandardMaterial({ color: "#07080c", metalness: 0.9, roughness: 0.25 }),
    new THREE.MeshBasicMaterial({ color: new THREE.Color("#eef2ff").multiplyScalar(2.4), toneMapped: false }),
  ], []);
  return (
    <group position={position}>
      <mesh geometry={geo} material={mats} position={[0, 0.25, 0.06]} scale={[0.55, 0.55, 0.12]} />
    </group>
  );
}


/** Sichtbare Lichtkegel unter Leuchten (additiv, weich zum Rand und nach unten ausblendend). */
function LightCone({ position, color = "#ffcf9a", radius = 0.9, height = 2.4, strength = 0.12 }: { position: [number, number, number]; color?: string; radius?: number; height?: number; strength?: number }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: strength } },
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){ vY = uv.y; vec4 wp = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-wp.xyz); gl_Position = projectionMatrix * wp; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uStrength; varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){ float edge = pow(abs(dot(vN, vV)), 1.6); float a = edge * vY * vY * uStrength; gl_FragColor = vec4(uColor * a, a); }`,
  }), [color, strength]);
  return <mesh position={position} material={mat}><coneGeometry args={[radius, height, 32, 1, true]} /></mesh>;
}

/** Spiegelnder, nasser Vorplatz – Spiegelung nur auf Desktop und nur, solange der Hero sichtbar ist. */
function Plaza({ mobile }: { mobile: boolean }) {
  // nasser, glatter Beton ohne Fugen (Referenz) – Poly-Haven-Normalen/Rauheit geben feine Unruhe in der Spiegelung
  const t = useMemo(() => pbrSet("floor", ["nor", "rough"], [45, 45]), []);
  const [on, setOn] = useState(true);
  const mirror = useRef<THREE.Mesh>(null);
  const outer = useMemo(() => farMaterial({ color: "#030407", roughness: 0.9 }), []);
  useFrame(() => {
    if (flight.visible !== on) setOn(flight.visible);
    // Spiegelung kostet einen zweiten Szenen-Durchlauf: im Innenraum ist der Vorplatz nicht im Bild → aus
    if (mirror.current) mirror.current.visible = flight.p < 0.56;
  });
  return (
    <group>
      <mesh ref={mirror} rotation-x={-Math.PI / 2} position-y={0} receiveShadow>
        <planeGeometry args={[150, 150]} />
        {mobile || !on ? (
          <meshStandardMaterial {...t} color="#0b0d14" roughness={0.42} metalness={0.5} normalScale={new THREE.Vector2(0.25, 0.25)} envMapIntensity={0.45} />
        ) : (
          <MeshReflectorMaterial resolution={512} mirror={1} mixBlur={0.25} mixStrength={55} mixContrast={1.3} blur={[110, 30]} depthScale={0}
            normalMap={t.normalMap} normalScale={new THREE.Vector2(0.18, 0.18)} roughnessMap={t.roughnessMap} roughness={0.18} metalness={0.55} color="#161a26" envMapIntensity={0.45} />
        )}
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} material={outer}><planeGeometry args={[600, 600]} /></mesh>
    </group>
  );
}

function Box({ args, position, mat, rotation }: { args: [number, number, number]; position: [number, number, number]; mat: THREE.Material; rotation?: [number, number, number] }) {
  return <mesh position={position} rotation={rotation} material={mat} castShadow receiveShadow><boxGeometry args={args} /></mesh>;
}

/** Wandbildschirm (Rahmen + animierte Oberfläche), startet mit dem Scroll-Fortschritt. */
function Screen({ kind, start, position, rot, w = 2.1 }: { kind: DemoKind; start: number; position: [number, number, number]; rot: number; w?: number }) {
  const mat = useDemoScreen(kind, start);
  const h = w * 0.5625;
  return (
    <group position={position} rotation-y={rot}>
      <mesh position-z={-0.03} castShadow><boxGeometry args={[w + 0.06, h + 0.06, 0.04]} /><meshStandardMaterial color="#05060a" metalness={0.8} roughness={0.3} /></mesh>
      <mesh material={mat}><planeGeometry args={[w, h]} /></mesh>
    </group>
  );
}

/*
 * Start der Bildschirme auf der Fortschrittsachse (flight.CHAPTERS): Arbeitsplätze fahren beim Eintritt in den
 * Innenraum nacheinander hoch (fertig im Kapitel 04), die Bildschirmwand um das V beim Weg zur Skulptur (Kapitel 05).
 */
const DESK_BOOT = [-1, -1, -1, -1, -1];
const WALL_BOOT = [0.72, 0.738, 0.756, 0.774, 0.792];
const SIDE_BOOT = [-1, -1];

preloadModels(["sofa_02", "coffee_table_round_01", "potted_plant_02", "chair"]);

/** Arbeitsplatz, Lounge und Pflanzen: echte Modelle (Poly Haven) + Nussbaum-Tisch mit Fase. */
function Furniture({ mobile }: { mobile: boolean }) {
  return (
    <group>
      <Suspense fallback={null}>
        {/* Arbeitsplätze: Monitore (Blender) auf zwei Tischreihen, Bürostühle (Blender) */}
        <Monitor kind="code" start={DESK_BOOT[0]} position={[-3.0, FLOOR + 1.166, -2.45]} rotation={0.12} />
        <Monitor kind="trade" start={DESK_BOOT[1]} position={[-2.0, FLOOR + 1.166, -2.45]} rotation={0.18} />
        <Monitor kind="dash" start={DESK_BOOT[2]} position={[-1.0, FLOOR + 1.166, -2.45]} rotation={0.26} />
        <Monitor kind="ai" start={DESK_BOOT[3]} position={[-2.7, FLOOR + 1.166, -0.15]} rotation={0.14} shadows={!mobile} />
        <Monitor kind="wave" start={DESK_BOOT[4]} position={[-1.45, FLOOR + 1.166, -0.15]} rotation={0.22} shadows={!mobile} />
        <Model name="chair" position={[-2.6, FLOOR, -1.45]} rotation={0.25} envMapIntensity={0.7} />
        <Model name="chair" position={[-1.2, FLOOR, -1.5]} rotation={-0.2} envMapIntensity={0.7} />
        {!mobile && <Model name="chair" position={[-2.3, FLOOR, 0.85]} rotation={0.1} envMapIntensity={0.7} />}
        <Model name="sofa_02" position={[3.6, FLOOR, 1.85]} rotation={Math.PI} scale={1.15} envMapIntensity={0.8} />
        <Model name="coffee_table_round_01" position={[3.6, FLOOR, 0.55]} scale={0.85} envMapIntensity={0.9} />
        <Model name="potted_plant_02" position={[-2.7, FLOOR, 2.75]} scale={2.5} rotation={0.6} />
        <Model name="potted_plant_02" position={[6.1, FLOOR, -3.9]} scale={1.9} rotation={2.1} />
        <Model name="potted_plant_02" position={[6.1, FLOOR, 2.75]} scale={2.5} rotation={4.0} />
        {!mobile && <Model name="potted_plant_02" position={[0.2, FLOOR, -4.0]} scale={1.3} rotation={1.2} />}
      </Suspense>
    </group>
  );
}

/** V-Skulptur der Referenz: facettiert, schwarz glänzend mit blauen Glasfasen, schwebt über Sockel mit LED-Ring. */
function Sculpture() {
  const geo = useMemo(makeFacetedV, []);
  const ref = useRef<THREE.Group>(null);
  const top = FLOOR + 0.6, cy = top + 0.9;
  // leichtes Pendeln um die Ansicht aus Kapitel „Erlebnis“, minimales Schweben
  useFrame(() => { if (ref.current) { const t = flight.time; ref.current.rotation.y = -0.1 + Math.sin(t * 0.3) * 0.14; ref.current.position.y = cy + Math.sin(t * 0.7) * 0.03; } });
  const m = useMemo(vMaterials, []);
  const ring = useRef<THREE.Mesh>(null);
  const ledRing = useMemo(() => glow("#38b8ff", 4.2), []);
  // Deckenring schaltet sich erst ein, wenn die Kamera den Innenraum betritt (von außen kein schwebender Ring)
  useFrame(() => { if (ring.current) ring.current.visible = flight.p > 0.5; });
  const ring2 = useMemo(() => glow("#2f6bff", 1.6), []);
  return (
    <group position={[2.4, 0, -2.6]}>
      <mesh position-y={FLOOR + 0.3} castShadow receiveShadow><cylinderGeometry args={[1.05, 1.08, 0.6, 96]} /><meshPhysicalMaterial color="#05060a" roughness={0.18} metalness={0.7} clearcoat={0.8} /></mesh>
      <mesh position-y={top + 0.004} rotation-x={-Math.PI / 2} material={ledRing}><ringGeometry args={[0.86, 0.99, 128]} /></mesh>
      <mesh position-y={top + 0.003} rotation-x={-Math.PI / 2}><circleGeometry args={[0.86, 96]} /><meshStandardMaterial color="#03040a" roughness={0.12} metalness={0.8} /></mesh>
      <mesh position-y={FLOOR + 0.02} rotation-x={-Math.PI / 2} material={ring2}><ringGeometry args={[1.1, 1.14, 128]} /></mesh>
      <pointLight position={[0, top + 0.25, 0]} intensity={5} distance={2} decay={2} color="#3d8bff" />
      <group ref={ref} position-y={cy}>
        <mesh geometry={geo} material={m} scale={0.7} castShadow />
      </group>
      {/* Lichtring über der Skulptur (Referenz 05/06) */}
      <mesh ref={ring} position-y={CEIL - 0.07} rotation-x={Math.PI / 2}><torusGeometry args={[2.1, 0.018, 10, 160]} /><meshBasicMaterial color={new THREE.Color("#ffe6c4").multiplyScalar(1.5)} toneMapped={false} /></mesh>
      {/* Bildschirmwand im Halbkreis hinter dem V: große Displays auf schlanken Säulen, fahren nacheinander hoch */}
      {[-72, -36, 0, 36, 72].map((deg, i) => {
        const a = (deg * Math.PI) / 180, r = 1.85, x = Math.sin(a) * r, z = -Math.cos(a) * r;
        return (
          <group key={deg} position={[x, 0, z]} rotation-y={-a}>
            <Monitor kind={(["code", "ai", "trade", "wave", "dash"] as const)[i]} start={WALL_BOOT[i]} position={[0, FLOOR + 1.62, 0]} scale={2.1} stand={false} />
            <mesh position-y={FLOOR + 0.6} castShadow><cylinderGeometry args={[0.035, 0.035, 1.2, 20]} /><meshStandardMaterial color="#1a1c22" metalness={0.9} roughness={0.3} /></mesh>
            <mesh position-y={FLOOR + 0.01}><cylinderGeometry args={[0.22, 0.24, 0.02, 40]} /><meshStandardMaterial color="#1a1c22" metalness={0.9} roughness={0.3} /></mesh>
          </group>
        );
      })}
      <ScreenGlow position={[0, FLOOR + 1.7, -1.2]} starts={WALL_BOOT} intensity={5} color="#6f95ff" distance={5} />
    </group>
  );
}

function Dust({ count }: { count: number }) {
  const { geo, speed } = useMemo(() => {
    const p = new Float32Array(count * 3), sp = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      p[i * 3] = (Math.random() - 0.5) * 50; p[i * 3 + 1] = Math.random() * 14; p[i * 3 + 2] = -20 + Math.random() * 46;
      sp[i] = 0.06 + Math.random() * 0.18;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return { geo: g, speed: sp };
  }, [count]);
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array as Float32Array), [geo]);
  useFrame(() => {
    const a = geo.attributes.position as THREE.BufferAttribute, arr = a.array as Float32Array, t = flight.time;
    for (let i = 0; i < count; i++) arr[i * 3 + 1] = (((base[i * 3 + 1] - speed[i] * t) % 14) + 14) % 14;
    a.needsUpdate = true;
  });
  return <points geometry={geo} frustumCulled={false}><pointsMaterial size={0.035} color="#c8d2ff" transparent opacity={0.45} depthWrite={false} blending={THREE.AdditiveBlending} /></points>;
}

/** Weicher Verlauf: hell an der LED-Kante, nach vorne auslaufend (Lichtschein auf dem Boden). */
function spillTex() {
  const c = document.createElement("canvas"); c.width = 8; c.height = 128;
  const x = c.getContext("2d")!; const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.75, "rgba(255,255,255,0.35)"); g.addColorStop(1, "rgba(255,255,255,0.9)");
  x.fillStyle = g; x.fillRect(0, 0, 8, 128);
  return new THREE.CanvasTexture(c);
}

export function Studio({ mobile }: { mobile: boolean }) {
  const m = useMemo(() => {
    // Holz: echtes Eichenfurnier (Farbe/Normalen/Rauheit), Sockel: Betonplatten – Poly Haven, CC0
    const floor = pbrSet("floor", ["nor", "rough"], [4, 3]);
    return {
      // Licht hinter den Lamellen: warm leuchtende Rückwand
      woodWall: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb070").multiplyScalar(0.55) }),
      marble: new THREE.MeshStandardMaterial({ map: makeMarble(), roughness: 0.32, metalness: 0.05, color: "#5e6271" }),
      floor: new THREE.MeshStandardMaterial({ ...floor, color: "#121318", roughness: 0.75, metalness: 0.25, envMapIntensity: 0.45 }),
      ceiling: new THREE.MeshStandardMaterial({ color: "#16171c", roughness: 0.7, metalness: 0.1, side: THREE.DoubleSide }),
      glass: new THREE.MeshPhysicalMaterial({ color: "#dfe5ff", roughness: 0.02, metalness: 0, transparent: true, opacity: 0.05, envMapIntensity: 0.35, specularIntensity: 1, side: THREE.DoubleSide, depthWrite: false }),
      blue: glow("#3d7bff", 2.6), ledBlue: glow("#3d7bff", 4.5), warm: glow("#ffe2bd", 1.6), white: glow("#ffd6a0", 2.6),
      spill: new THREE.MeshBasicMaterial({ map: spillTex(), color: new THREE.Color("#2f6bff").multiplyScalar(0.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      sign: new THREE.MeshBasicMaterial({ map: makeSign("VONUMO"), transparent: true, toneMapped: false, color: new THREE.Color(2.4, 2.5, 2.8), depthWrite: false }),
    };
  }, []);

  const W = RIGHT - LEFT, D = FRONT - BACK, H = CEIL - FLOOR, cx = (LEFT + RIGHT) / 2, cz = (FRONT + BACK) / 2;
  const glassL = -3.2;

  return (
    <group>
      <Sky />
      <Stars count={mobile ? 1800 : 4200} />
      <hemisphereLight args={["#24305e", "#020306", 0.25]} />
      <directionalLight position={[-30, 40, 30]} intensity={2.2} color="#b8c4ff" castShadow={!mobile} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-camera-left={-16} shadow-camera-right={16} shadow-camera-top={16} shadow-camera-bottom={-16} shadow-camera-near={10} shadow-camera-far={110} />
      {/* schwaches blaues Gegenlicht – stärker erzeugt einen Glanzfleck im nassen Boden */}
      <directionalLight position={[12, 18, -40]} intensity={0.45} color="#5a6bff" />
      <group position-y={-SINK}>
      <pointLight position={[0.6, FLOOR + 1.6, -0.8]} intensity={6} distance={9} decay={2} color="#ffd2a0" />
      {/* Blau wäscht den Marmor von rechts, links bleibt warm (Referenz) */}
      <OutsideLight position={[5.8, 3.4, -3.7]} out={20} inside={6} distance={12} color="#3f6bff" />
            {/* Innenraum leuchtet blau durch die Glasfront (Referenz Kap. 1–2): Rückwand und Decke hell angestrahlt */}
      <OutsideLight position={[2.6, CEIL - 0.8, 0]} out={28} distance={12} color="#3f6eff" />
      {/* warmes Streiflicht auf der Marmorwand mit dem V (Referenz Kap. 04) */}
      <pointLight position={[0.4, CEIL - 0.5, BACK + 1.0]} intensity={12} distance={6} decay={2} color="#ffd6a8" />
      {/* Innenraum gut lesbar durch das Glas (Referenz): weiche, kühle Grundhelligkeit auf Augenhöhe */}
      {/* zwei kühle Deckenlichter zu einem zusammengefasst (weniger Lichtquellen = schneller) */}
      <OutsideLight position={[1.8, CEIL - 0.9, 0.6]} out={13} inside={7.5} distance={11} color="#cfdcff" />
      <pointLight position={[-3.6, CEIL - 0.9, -1.6]} intensity={12} distance={7} decay={2} color="#ffd2a0" />



      {/* Sockel mit Stufe und Neonfugen */}
      {/* Blaues LED-Band am Fuß der unteren Stufe + Lichtschein auf dem nassen Boden (Referenz) */}
      <Box args={[12, 0.045, 0.03]} position={[cx + 0.4, SINK + 0.03, FRONT + 2.02]} mat={m.ledBlue} />
      <mesh position={[cx + 0.4, SINK + 0.006, FRONT + 2.75]} rotation-x={-Math.PI / 2} material={m.spill}><planeGeometry args={[13, 1.5]} /></mesh>
      <Box args={[13.6, 0.035, 0.035]} position={[cx + 0.1, FLOOR - 0.16, FRONT + 0.65]} mat={m.blue} />
      {/* Bodenplatte & Dach */}
      {/* warmweiße LED-Linie an der Unterkante des Dachrands, rundum (Referenz) */}
      <Box args={[W + 2.2, 0.035, 0.035]} position={[cx + 0.3, CEIL - 0.02, FRONT + 2.29]} mat={m.white} />
      <Box args={[0.035, 0.035, D + 2.6]} position={[cx + 0.3 - (W + 2.2) / 2 + 0.02, CEIL - 0.02, cz + 1.0]} mat={m.white} />
      <Box args={[0.035, 0.035, D + 2.6]} position={[cx + 0.3 + (W + 2.2) / 2 - 0.02, CEIL - 0.02, cz + 1.0]} mat={m.white} />
      {/* Innendecke dunkel mit Downlights (Referenz), Holz nur am Vordach */}
      <mesh position={[cx, CEIL - 0.03, cz]} rotation-x={Math.PI / 2} material={m.ceiling}><planeGeometry args={[W - 0.5, D - 0.3]} /></mesh>
      {[-3.6, -1.2, 1.2, 3.6, 5.6].flatMap((x) => [-3.2, -0.6, 1.8].map((z) => (
        <mesh key={`dl${x}${z}`} position={[x, CEIL - 0.043, z]} rotation-x={Math.PI / 2} material={m.warm}><circleGeometry args={[0.05, 16]} /></mesh>
      )))}
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[LEFT + 0.6 + i * 1.5, CEIL - 0.012, FRONT + 1.1]} rotation-x={Math.PI / 2} material={m.warm}><circleGeometry args={[0.075, 20]} /></mesh>
      ))}

      {/* Front links: dunkle Wand mit hinterleuchtetem Schriftzug; Seitenwand */}
      <mesh position={[(LEFT + glassL) / 2, FLOOR + H * 0.62, FRONT + 0.26]} material={m.sign}><planeGeometry args={[2.2, 0.55]} /></mesh>
      {/* Rückwand: Marmor */}
      <WallLogo position={[-1.2, FLOOR + 1.85, BACK + 0.185]} />
      {(mobile ? [3, 6] : [1, 4, 7]).map((i) => {
        const x = LEFT + 0.6 + i * 1.5;
        return (
          <group key={`spot${i}`}>
            <SpotDown position={[x, CEIL - 0.06, FRONT + 1.1]} intensity={mobile ? 45 : 60} />
            <LightCone position={[x, CEIL - 1.35, FRONT + 1.1]} height={2.6} radius={0.85} strength={mobile ? 0.04 : 0.05} />
          </group>
        );
      })}
      {/* Innen: Holzlamellen links, Boden, Deckenvouten */}
      <mesh position={[LEFT + 0.26, FLOOR + H / 2, cz]} rotation-y={Math.PI / 2} material={m.woodWall}><planeGeometry args={[D, H]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[cx, FLOOR + 0.005, cz]} material={m.floor} receiveShadow><planeGeometry args={[W, D]} /></mesh>
      {/* warme Vouten-Linien an Rück- und Lamellenwand (Referenz) */}
      <Box args={[W - 0.6, 0.03, 0.03]} position={[cx, CEIL - 0.06, BACK + 0.22]} mat={m.white} />
      <Box args={[0.03, 0.03, D - 0.6]} position={[LEFT + 0.42, CEIL - 0.06, cz]} mat={m.white} />

      {/* Glasfront + Pfosten, Glas rechts */}
      <mesh position={[(glassL + RIGHT) / 2, FLOOR + H / 2, FRONT]} material={m.glass}><planeGeometry args={[RIGHT - glassL, H]} /></mesh>
      <mesh position={[RIGHT, FLOOR + H / 2, cz]} rotation-y={Math.PI / 2} material={m.glass}><planeGeometry args={[D, H]} /></mesh>

      {/* Detailliertes Architekturmodell (Blender, scripts/blender/pavilion.py) mit gebackener Umgebungsverdeckung */}
      <Suspense fallback={null}><PavilionModel mobile={mobile} marble={m.marble} /></Suspense>
      {/* Wandbildschirme */}
      <Screen kind="dash" start={SIDE_BOOT[0]} position={[5.2, 4.05, BACK + 0.2]} rot={0} w={2.0} />
      <Screen kind="code" start={SIDE_BOOT[1]} position={[RIGHT - 0.12, 4.0, -1.4]} rot={-Math.PI / 2} w={1.7} />
      <ScreenGlow position={[-2.0, FLOOR + 1.45, -1.9]} starts={DESK_BOOT} intensity={3.2} distance={4} />
      <Furniture mobile={mobile} />
      <Sculpture />

      </group>
      <Peaks mobile={mobile} />
      <Plaza mobile={mobile} />
      <Dust count={mobile ? 250 : 600} />
    </group>
  );
}
