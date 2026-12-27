# Sankranti Skyward — A Village Sandbox

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.183-000000?logo=three.js&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Vercel](https://img.shields.io/badge/Play%20Live-Vercel-000000?logo=vercel&logoColor=white)](https://sankranti-skyward-a-village-sandbox.vercel.app/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F4B41A.svg)](./LICENSE)

**Live Demo:** [sankranti-skyward-a-village-sandbox.vercel.app](https://sankranti-skyward-a-village-sandbox.vercel.app/)

---

## 1. Project Overview and Objectives

**Sankranti Skyward** is a stylized low-poly 3D browser-based village sandbox celebrating **Makar Sankranti / Bhogi / Pongal**. Players explore an interconnected South Indian village across **four distinct times of day**—**Dawn**, **Noon**, **Dusk**, and **Night**—completing cultural activities that fill the **Festival Spirit Meter** to unlock each new phase and culminate in a glowing sky-lantern finale.

### Core Objectives
- Deliver a tactile 3D festival sandbox running at 60 FPS directly in modern browsers with zero external texture or audio file dependencies.
- Connect each phase mechanically so earlier preparation (**Dawn** Muggu Blessing Buffs) directly empowers later skill challenges (**Noon** kite string durability and **Dusk** agile vaulting).
- Maintain a clean, modular `/GameRoot` architecture separating Core state/persistence, Player traversal/physics, World systems/AI schedules, and procedural Audio.

---

## 2. Festival Theme and Concept

Makar Sankranti marks the sun's northward journey (*Uttarayana*) and the winter harvest celebration across India. The game translates iconic festival traditions into playful, non-violent 3D mechanics:
- **Dawn (*Muggu / Rangoli & Harvest*):** Gathering natural turmeric, kumkum, indigo, and rice powders alongside sugarcane and marigold petals to decorate house courtyards before sunrise.
- **Noon (*Patang Rooftop Arena*):** Leaping and grappling across sun-lit village rooftops for classic *Kheech* (pull) vs. *Dheel* (release) kite-cutting duels.
- **Dusk (*Pongal Hearth & Jallikattu Bull Run*):** Balancing hearth embers until ceremonial Pongal milk overflows auspiciously toward the East, while vaulting over painted festival bulls to snatch golden ribbons.
- **Night (*Bhogi Bonfire & Sky Lantern Finale*):** Burning wooden tokens of old regrets in the community bonfire, releasing fireworks and lanterns, and gliding on a glowing lantern-kite through golden night rings.

---

## 3. Game Features and Gameplay Mechanics

### Phase 1: Dawn — The Rangoli & Harvest
- **Light Platforming & Gathering:** Explore East sugarcane bunds, hay bales, bullock carts, West marigold terraces, and the North lookout to collect **White, Turmeric, Kumkum, Green, and Indigo Rice Powders**, **Sugarcane**, and **Marigold Petals**.
- **Interactive 3D Ground Decal Painter (`CourtyardGrid`):** Enter top-down brush mode (`E`) at any house courtyard (*Kaveri Illam*, *Marigold House*, *Surya Illam*, *Nila Illam*) to paint onto a `512x512` `CanvasTexture` decal with raised 3D powder beads.
- **Radial Symmetry & Blessing Buffs:** Toggle **Freehand**, **4-Way**, **6-Way**, or **8-Way** radial symmetry plus optional *Pulli* dot guides. Real-time symmetry, color variety, and coverage evaluation awards **Blessing Buffs** (**Movement Speed** up to `+45%`, **Jump & Agility** up to `+28%`, **Kite String Strength** up to `+85%`).

### Phase 2: Noon — The Rooftop Arena
- **Rooftop Traversal (`RooftopController`):** Sprint (`Shift`), auto-vault low ledges, manage **Rooftop Stamina**, and fire a 3D grapple hook (`G`) to glowing anchor posts to zip across terraced rooftops.
- **3D Aerodynamic Kite Physics (`KiteTetherPhysics` & `WindFieldSystem`):** Launch your patang from any rooftop pad (`E`). Sample a live 3D wind vector field with altitude shear, thermal updrafts, and gusts while managing the **Tension Meter** and tuning live parameters (`gravity`, `airDrag`, `liftCoefficient`, `stringStrength`, `windBaseSpeed`, `gustStrength`, `pullClimbForce`, `dheelDriftMultiplier`) via the **Kite Physics Tuner**.
- **Patang Combat (*Kheech* vs. *Dheel*) & Rival AI:** 3 rival NPC kites follow a 4-state AI state machine (**Patrol → Engage → Tug → Cut**) with visual halo telegraphs and audio cues. Use **Dheel** (`Shift` / Right Click) to slip and wrap lines, then **Kheech** (`Space` / Left Click) to slice rivals and collect fallen cut kites on rooftops for rare **Patang Skins** and **Lore Notes**.

### Phase 3: Dusk — The Pongal Hearth & Bull Run
- **Ceremonial Pongal Hearth Mini-Game:** Balance hearth heat (`F` Stoke / `C` Cool Stir) inside the simmer zone (`52%–88%`) without boiling over early, then press `Space` to catch the exact moment the milk foam crests toward **East**.
- **Jallikattu-Inspired Agile Dodge Arena:** Painted festival bulls (*Vellai* and *Mayil*) trot, paw the ground with glowing amber charge-lane telegraphs, and dash across the plaza. Time your `Space` jump to vault cleanly over their backs and grab **Golden Ribbons**.

### Phase 4: Night — The Bhogi Bonfire & Sky Lantern Finale
- **Regret Tokens & Firework Release:** Gather carved wooden regret tokens around the plaza and burn them (`E`) in the giant community Bhogi bonfire to trigger dynamic 3D fireworks and rising sky lanterns.
- **Lantern-Kite Glide & True Ending Cinematic:** Launch on a glowing lantern-kite (`W/S` pitch, `A/D` steer, `Space` thermal boost) to pass through **6 Golden Rings** while dodging swirling **Ash Gusts**, unlocking the panoramic True Ending cinematic.

### Persistent World & Dynamic Audio
- **Scheduled Villagers (`NPC_Scheduler`):** 4 named villagers move across scheduled zones from **Dawn (courtyards)** → **Noon (rooftops)** → **Dusk (square)** → **Night (bonfire)** and build persistent **NPC Trust**.
- **Save System (`SaveStateManager`):** Automatically saves unlocked kite skins, equipped skin, Rangoli decal snapshots, Blessing Buffs, and NPC trust to `localStorage`.
- **Dynamic Soundscape (`DynamicSoundscape`):** Procedural Web Audio synthesis blending Dawn bamboo flute phrases, Noon dhol rhythms, Dusk temple chimes, Night cracker pops, and combat/UI cues.

---

## 4. Technology Stack and Tools Used

- **Language:** TypeScript (`5.9`)
- **3D Engine & Post-Processing:** Three.js (`0.183`) — `WebGLRenderer`, `ACESFilmicToneMapping`, `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`, and custom GLSL sky dome shader
- **Build Tool & Dev Server:** Vite (`8.x`)
- **Audio:** Procedural Web Audio API (`OscillatorNode`, `GainNode`)
- **Persistence:** Browser `localStorage` & `HTMLCanvasElement` texture serialization
- **Deployment:** Vercel (`vercel.json`)

---

## 5. System Architecture and Project Structure

```text
/src
 ├── main.ts                              # Application bootstrap, EffectComposer & game loop
 ├── styles.css                           # Festival HUD, Muggu Studio, Tuner & Modals
 └── /GameRoot
      ├── /Core
      │    ├── TimeOfDayManager.ts        # Drives skybox, lighting, fog, bloom & phase events
      │    ├── FestivalSpiritSystem.ts    # Tracks spirit meter, phase unlocks & ending flag
      │    ├── SaveStateManager.ts        # Persists kites, Rangoli decals, buffs & NPC trust
      │    ├── types.ts                   # Shared state interfaces & phase configs
      │    └── artPalette.ts              # Hex color palette & stylized PBR material presets
      ├── /Player
      │    ├── RooftopController.ts       # Stamina, auto-vaulting & rooftop grapple hook (G)
      │    └── KiteTetherPhysics.ts       # Spring-damper tether, Tension Meter & 4-state Rival AI
      ├── /World
      │    ├── WindFieldSystem.ts         # 3D thermal updrafts, crosswinds & gust streaks
      │    ├── CourtyardGrid.ts           # Overhead 2D-to-3D Rangoli decal painter & evaluator
      │    ├── NPC_Scheduler.ts           # Phase-subscribed villager schedules & dialogue
      │    ├── VillageWorld.ts            # Village terrain, rooftops, fields & ambient petals
      │    ├── DuskArenaSystem.ts         # Pongal Hearth mini-game & Bull Run arena
      │    └── NightFinaleSystem.ts       # Regret tokens, fireworks, lantern-kite & ending
      └── /Audio
           └── DynamicSoundscape.ts       # Phase-blended procedural music & SFX cues
```

---

## 6. Installation, Setup, and Execution Instructions

### Prerequisites
- **Node.js** `v18+` (tested on `v26.13.1`)
- **npm** `v9+`

### Local Development
```bash
# 1. Clone the repository
git clone https://github.com/jitesh2907/Sankranti-Skyward-a-village-sandbox.git
cd "Sankranti-Skyward-a-village-sandbox"

# 2. Install dependencies
npm install

# 3. Start the Vite development server
npm run dev
```

### Typecheck & Production Build
```bash
npm run typecheck
npm run build
npm run preview
```

### Controls Quick Reference
| Key / Input | Action |
| :--- | :--- |
| `W A S D` / Arrows | Move villager / Pitch & steer kite or glider |
| `Space` | Jump & Bull Vault / Pull (`Kheech`) kite / Catch East Pongal |
| `Shift` | Sprint / Release (`Dheel`) kite |
| `G` | Grapple to nearby rooftop anchor post |
| `E` | Interact (Draw Muggu, Launch Kite, Cook Pongal, Talk to NPC, Bonfire) |
| `F` / `C` | Stoke Fire / Cool Stir at Dusk Pongal Hearth |
| `Q` / `R` or Mouse Drag | Orbit camera & scroll to zoom |
| `Esc` | Exit current studio or flight mode |

---

## 7. Screenshots

| Phase 1: Dawn — Village & Muggu Courtyards | Phase 2: Noon — Rooftop Arena |
| :---: | :---: |
| ![Dawn Village](./docs/screenshots/01-dawn-village.png) | ![Noon Rooftop Arena](./docs/screenshots/02-noon-rooftop.png) |

| Phase 3: Dusk — Pongal Hearth & Bull Run | Phase 4: Night — Bhogi Bonfire & Sky Lantern Finale |
| :---: | :---: |
| ![Dusk Hearth & Bull Run](./docs/screenshots/03-dusk-hearth.png) | ![Night Bhogi Finale](./docs/screenshots/04-night-finale.png) |

---

## 8. Deployment (Vercel)

- **Live Deployment:** [https://sankranti-skyward-a-village-sandbox.vercel.app/](https://sankranti-skyward-a-village-sandbox.vercel.app/)

This repository includes a pre-configured [`vercel.json`](./vercel.json) for zero-config static deployment on Vercel:
- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

Import the GitHub repository in the [Vercel Dashboard](https://vercel.com/new) or deploy with `npx vercel --prod`.

---

## 9. Credits and References

- **3D Rendering & Post-Processing:** [Three.js](https://threejs.org/) (`EffectComposer`, `UnrealBloomPass`, `ACESFilmicToneMapping`)
- **Build & Tooling:** [Vite](https://vite.dev/) and [TypeScript](https://www.typescriptlang.org/)
- **Cultural Inspiration:** Traditional South Indian *Makar Sankranti / Bhogi / Pongal* Muggu (*Pulli Kolam*), *Patang* (*Kheech / Dheel*) rooftop kite duels, and *Jallikattu* festival traditions
- **Audio & Textures:** 100% procedurally generated via Web Audio API and HTML5 Canvas (no external proprietary assets required)

---

## 10. License

This project is licensed under the **MIT License** — Copyright (c) 2026 **jitesh2907**. See the [LICENSE](./LICENSE) file for full details.
