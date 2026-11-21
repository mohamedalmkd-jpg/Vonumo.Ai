# VONUMO AI — Toolchain inventory

**Re-verified 2026-11-21** (Blender/Cycles, MCP list, GPU) and 2026-11-18 with real calls (not just installed packages). Cloud environment: **„Vonumo.Ai“** (personal), which allows `prod.spline.design`, `api.dev.runwayml.com`, `api.polyhaven.com` and `dl.polyhaven.org` in addition to the package registries.

## Owner brief 2026-11-21 ("use all professional tools") – verified status
| Technology | Status here | Evidence / reason | What we use instead |
|---|---|---|---|
| **Blender + Cycles** | ✅ in use | `bpy==5.3.0` (needs **Python 3.13**: `python3.13 -m venv … && pip install bpy==5.3.0`), Cycles CPU. `scripts/blender/bake_lighting.py` bakes the full lighting of the pavilion (4096², 128 spp) and denoises it with **Intel OpenImageDenoise 2.5** (bundled with bpy, filter `RT`/HDR; the `RTLightmap` weights are not in the bpy build) | – |
| **Blender MCP** | ❌ not connected | No Blender MCP server is configured in this session (MCP list: Figma, Framer, Vercel, GitHub, Claude Docs, session tools). No owner computer is attached (`list_computer_folders` empty) | Blender is driven directly through its Python API (`bpy`), which is what a Blender MCP server does internally |
| **Unreal Engine 5** | ❌ not available | No UE install, no GPU (`/dev/dri` missing, no `nvidia-smi`), Linux container without display; UE output (Pixel Streaming / video) would not run inside a website at 60–90 fps anyway | Real-time: three.js/R3F. Offline realism: Cycles bakes (same idea as UE Lightmass) |
| **WebGPU** | ⏸ deliberately not used | three `WebGPURenderer` would require rewriting all custom GLSL (sky, terrain, post pass) and drei `MeshReflectorMaterial` in TSL; Safari/iOS support is still partial → risk for iPhone users | WebGL2 (works everywhere); quality comes from baked GI instead |
| **HDRI + PBR** | ✅ | Poly Haven night HDRI (1k/2k EXR), PBR sets in `public/tex` | – |
| **4K assets** | ✅ partly | Lightmap 4096² (desktop) / 2048² (mobile) | Textures stay 1–2k where the camera never comes close (GPU memory/fps) |
| **Framer Motion** | ✅ | package `motion` (renamed Framer Motion), menu and UI states | – |
| **Post-processing** | ✅ partly | Bloom (UnrealBloomPass), motion blur, vignette, grain in the hero pass. **AO:** baked in Cycles (better and free at runtime). **DoF:** not used – costs a full-screen pass and blurs the type over the scene | – |

## Core toolchain (owner brief, 2026-11-18)
| Tool | Kind | Status | Verified by |
|---|---|---|---|
| Figma | MCP (official) | 🔌 connected, **read-only** | `whoami`: account "Mo Hans", Starter plan, **View seat**. Reading designs works; writing into Figma files needs a Full/Dev seat (owner decision) |
| Framer | MCP (official) | 🔌 connected | `list_projects` + `open_project` on "Welcomed Blackberry": session opens, tree/API available. Nothing modified |
| Spline | npm runtime + web app | ⚠️ partly | No official MCP exists. `@splinetool/runtime` 2.0 / `@splinetool/react-spline` 4.2 installable; `prod.spline.design` reachable. **Needs:** a scene built in the owner's Spline account, exported as a public scene URL (or GLB). Spline has no API to create scenes |
| Three.js + R3F + drei | npm | ✅ | three 0.187, R3F 9.8, drei 10.7; production build passes |
| GSAP + ScrollTrigger + @gsap/react | npm | ✅ | gsap 3.15, @gsap/react 2.1 |
| Lenis | npm | ✅ | lenis 1.3 (one scroll loop via gsap.ticker) |
| Runway | REST API (SDK `@runwayml/sdk`) | ⏳ key invalid | Re-tested 2026-11-18 with the credit-free `GET /v1/organization`: still 401. Host reachable; key saved via the secure form is **rejected by Runway** ("must start with `key_`"). Owner: create an API key at dev.runwayml.com (API Keys) and save it again. Every generation costs Runway credits, so only with approval |
| FFmpeg | CLI | ✅ | 6.1; AV1 (svt/aom), VP9, H.264, WebP, AVIF encoders |
| Playwright | CLI + lib | ✅ | 1.63, Chromium launches. Software GL only (no GPU), see CLAUDE.md |
| GitHub | MCP + git | 🔌 | `get_me`: mohamedalmkd-jpg. Push to feature branches works |
| Vercel | MCP | 🔌 | Preview deploys of `vonumo-v2` from feature branches work. Production is never touched without approval |
| Poly Haven | HTTP API | ✅ | In production use: night HDRI `moonlit_golf` (1k/2k, DWAA EXR), PBR sets in `public/tex`, models in `public/models`. Needs a non-default User-Agent (Python urllib gets 403). Thumbnails (`cdn.polyhaven.com`) are not allowlisted, so previews are rendered locally |
| Blender 5.3 (headless, `bpy` from PyPI) | Python module | ✅ | Installed in a scratch venv (`pip install bpy==5.3.0`, ~1.1 GB, not in the repo). Modelling, Cycles AO bake and glTF export verified with `scripts/blender/pavilion.py`. Draco/meshopt export libraries are missing from the wheel, so GLBs are uncompressed |
| Terrain data (AWS Terrain Tiles, Mapzen/SRTM) | open data | ✅ | `s3.amazonaws.com/elevation-tiles-prod` reachable. Source of `public/terrain/alps.png` (Pennine Alps). Attribution: Mapzen Terrain Tiles, which include SRTM and other public datasets |
| Sketchfab / CGTrader / TurboSquid | model stores | ❌ | Not reachable from this environment, and they need an owner account or licence. Required for reference-grade furniture and plants (office chairs, white modular sofa, kentia palms) |
| Awwwards / CSS Design Awards | websites | ⚠️ | Not on the network allowlist. Study references the owner sends (URLs, recordings); add a host only for a concrete reference |

## Earlier inventory (2026-11-17)

## A. Design intelligence & skills
| Tool | Kind | Status | Notes |
|---|---|---|---|
| Frontend Design | skill | ✅ | Anthropic's official skill (Apache-2.0), vendored in `.claude/skills/frontend-design`. Loads automatically. |
| reanimate | skill | ✅ | Reviewed (MIT), `.claude/skills/reanimate`. Reference capture, three.js/WebGL inspection, frame-by-frame compare. Its scripts need a one-off `bash .claude/skills/reanimate/scripts/setup.sh` (~250 MB). |
| vonumo-workflow | skill | ✅ | Project skill (this repo): the VONUMO workflow + QA gate, `.claude/skills/vonumo-workflow`. |
| Taste Skill · Impeccable · Awesome Design · img2threejs | skill | ❌ | Not found in any registry reachable here. Applied as principles (see CLAUDE.md). Send exact install sources to add them after review. |
| Claude Vision | built-in | ✅ | Image/frame analysis is native (reference sheets, screenshots). |
| Figma (MCP) | MCP | 🔌 | Authenticated as "Mo Hans", Starter plan, **View seat**: reading designs works, writing into Figma files needs a Full/Dev seat. Image generation uses Figma AI credits, so only with approval. |
| Framer (MCP) | MCP | 🔌 | Authenticated. 1 project ("Welcomed Blackberry"). |

## B. Motion & animation
| Tool | Kind | Status | Notes |
|---|---|---|---|
| GSAP 3.15 + ScrollTrigger + ScrambleText | npm | ✅ | All scroll choreography |
| @gsap/react 2.1 | npm | ✅ | `useGSAP` cleanup |
| Lenis 1.3 | npm | ✅ | Only smooth scroller (`lenisSnap.ts` for scene snap) |
| Motion 14 | npm | ✅ | UI state transitions |
| Rive | npm | ⏸ | `@rive-app/react-canvas` available on npm. Install when `.riv` files are supplied. |
| Theatre.js | npm | ⏸ | `@theatre/core` + `@theatre/r3f` available. Install if hand-keyed camera timelines in a visual editor are wanted. |

## C. 3D & rendering
| Tool | Kind | Status | Notes |
|---|---|---|---|
| three 0.187 · R3F 9.8 · drei 10.7 · @types/three | npm | ✅ | One shared canvas + `View`s |
| WebGL2 + GLSL | runtime | ✅ | Custom shaders (motion blur, wipe, sky) |
| Post-processing | npm (three addons) | ✅ | three `EffectComposer` + `UnrealBloomPass`. `postprocessing`/`@react-three/postprocessing` ⏸ (available; not needed yet). |
| WebGPU | runtime | ⏸ | Custom GLSL + drei WebGL-only materials would not run on `WebGPURenderer`. Revisit with a TSL rewrite. |
| Poly Haven | assets | ✅ partial | 3 CC0 HDRIs via `@pmndrs/assets` → `public/hdri/`. polyhaven.com itself is blocked from this container: download 4K/8K HDRIs/PBR on your machine. |
| Blender / Cycles | Python module | ✅ | Headless via `bpy` 5.3 (Python 3.13), see table at the top. |
| Spline | service | ⏳ | Needs a Spline account. Export as GLB (preferred) or `@splinetool/react-spline`. |

## D. Realistic images & video
| Tool | Kind | Status | Notes |
|---|---|---|---|
| FFmpeg 7 (AV1/VP9/H.264, WebP, AVIF) | CLI | ✅ | Used for frames, mockups, film pipeline |
| ImageMagick (`convert`) | CLI | ✅ | Batch image ops |
| Playwright HTML→image | CLI | ✅ | Concept mockups (`npm run render:mockups`) |
| Krea AI · Magnific AI · Topaz Video AI | service | ⏳ | Paid accounts. Upscale/generate on your side, then send the files. |
| Adobe Photoshop · After Effects | app | ⏳ | Desktop apps on your machine. Export PNG/EXR/MP4 into `public/`. |
| Cloudinary | service | ⏳ | Needs account + cloud name. Until then Vercel's edge serves `public/` (+ `next/image` optimisation). |

## E. Website development
| Tool | Kind | Status | Notes |
|---|---|---|---|
| Next.js 16 · React 19 · TypeScript 5.9 · Tailwind 4 | npm | ✅ | |
| npm 10 · Node 22 · bun | CLI | ✅ | |
| GitHub (git + MCP) | MCP/CLI | 🔌 | `mohamedalmkd-jpg`, repo `Vonumo.Ai` |
| Vercel (MCP) | MCP | 🔌 | Team `mohamedalmkd-jpg`, project `vonumo-v2`; preview deploys work. The `vercel` CLI is not installed (MCP covers it). |
| Supabase | service | ⏳ | Not connected and not used yet. Needs project URL + anon key (only when a feature needs a DB/auth). |
| VS Code | app | — | On your machine. This repo works as-is in it. |

## F. Testing & visual quality
| Tool | Kind | Status | Notes |
|---|---|---|---|
| Playwright 1.63 + Chromium | CLI | ✅ | `scripts/flythrough-shots.cjs`, `scripts/section-shots.cjs` |
| Visual regression | npm (pixelmatch, pngjs) | ✅ | `npm run qa:visual` / `qa:visual:update`. Baselines in `tests/visual/baseline` (Preise, Termin, FAQ, Kontakt × desktop/iPhone) |
| Lighthouse 13 | npm | ✅ | `npm run qa:lighthouse` / `qa:lighthouse:mobile` → `docs/lighthouse/`. Accessibility, Best Practices, SEO 100 (2026-11-17). Performance here is **not** representative (no GPU). |
| Chrome DevTools | app | — | Use locally for real-device profiling (Performance panel, Rendering → FPS meter). |

## Honesty rules (from CLAUDE.md)
No 4K/8K/120 fps claims without measurement on real hardware. In this container WebGL is software-rendered: fps and Lighthouse performance numbers are not real-device values.
