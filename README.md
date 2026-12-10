# Most-Wanted (Redline: Fairhaven / Rockport)

An open-world 3D street racing and high-speed police pursuit game built with React 19, Three.js, Vite, and TypeScript. Climb the 15-rival Blacklist ladder, customize cars in your safehouse garage, navigate the live GPS map, and survive Heat 1–6 police pursuits with dynamic weather and day-to-night lighting.

## Getting Started

### Prerequisites
- Node.js 20+ and npm

### Install & Run
```bash
npm install
npm run dev
```
Open `http://localhost:3000` in your browser.

### Build, Test & Preview Production
```bash
npm test          # Run automated map connectivity, routing & drive-simulation tests
npm run lint      # TypeScript type-check (tsc --noEmit)
npm run build     # Production build into dist/
npm run preview   # Serve the production build locally
npm run clean     # Remove dist/
```

### Graphics URL Flags
- `?fx=1` — Force post-processing FX (MSAA bloom, speed blur, filmic color grade) on.
- `?fx=0` — Force post-processing FX off (direct renderer path).

By default, post-processing automatically enables on hardware GPUs and falls back to the direct renderer on software WebGL (SwiftShader / llvmpipe).

## Controls

| Action | Key(s) |
| --- | --- |
| Accelerate | `W` or `Up Arrow` |
| Brake / Reverse | `S` or `Down Arrow` |
| Steer Left / Right | `A` / `D` or `Left` / `Right Arrow` |
| Handbrake / Drift | `Space` |
| Nitrous Boost (N2O) | `Left Shift`, `Right Shift`, or `N` |
| Speedbreaker (Slow-Motion) | `X`, `Left Ctrl`, or `Right Ctrl` |
| Interact (Race / Garage / Shop) | `E` |
| Drag Race Shift Up / Down | `E` / `Q` |
| 360° Free-Look Camera Orbit | Hold `Q` / `E` (or Mouse Drag) |
| Cycle Camera View | `C` |
| Cycle Weather / Time Preset | `T` |
| Toggle Post-Processing FX | `G` |
| Open World Map & GPS | `Tab` |
| Reset Car to Nearest Road | `R` |
| Trigger Free-Roam Pursuit | `P` |
| Mute / Unmute Audio | `M` |
| Pause Menu | `Esc` |
| Skip Pre-Race Intro | Hold `Space` |

## Editing the Fairhaven Map

The entire 10,000 m × 10,000 m Fairhaven City road network, 3D city builder, minimap, and full-screen tactical map are data-driven from a single file: **`src/game/rockportGraph.ts`**. Coordinates use normalized UV values in `[0, 1]` where `x = (u - 0.5) * 10000` (+X East) and `z = (v - 0.5) * 10000` (+Z South).

### 1. Add a New Road (or Shortcut / Zone Dressing)
1. *(Optional)* Add a new junction to `ROCKPORT_NODES` using `makeNode(id, u, v, district, areaName, isEscapeBridge, hasTrafficSignal)`. Give every node a unique `areaName`, keep junctions at degree ≤ 6, and leave `hasTrafficSignal = false` on highway-only junctions.
2. Add an entry to `ROCKPORT_EDGES` connecting two existing node IDs with smooth Catmull-Rom `viaUv` control points:
```ts
{
  id: 'e_custom_avenue',
  from: 'dt_center',
  to: 'dt_east_hwy',
  streetName: 'Harborview Grand Ave',
  viaUv: [[0.46, 0.72]],
  isHighway: false,       // true widens half-width from 14.0m to 15.6m
  isBridge: false,        // true adds smooth elevated bridge arch & rails
  isShortcut: false,      // true narrows half-width to 11.4m; AI & GPS avoid it
  zoneType: 'urban_skybridge', // 'historic_campus' | 'canyon_arch' | 'industrial' | 'urban_skybridge' | 'basement'
}
```
The procedural city builder (`world.ts`), corridor physics (`constrainToRoadCorridor`), GPS routing (`computeExactRoadRoute`), and 2D maps (`mapRenderer.ts`) automatically pick up the new road.

### 2. Add a New Tunnel
Add an edge to `ROCKPORT_EDGES` with `isTunnel: true` (and optional `zoneType: 'basement'` for a multi-level underground garage concourse):
```ts
{
  id: 'e_custom_tunnel',
  from: 'gp_canyon_n',
  to: 'gp_cove_e',
  streetName: 'Cliffside Bore Tunnel',
  viaUv: [[0.72, 0.19]],
  isHighway: true,
  isTunnel: true,
}
```
The world builder automatically generates portal facades, interior concrete ribs, sidewall hazard lighting, overhead rock/overpass covers, and solid roof collision clamping (`getRoadCeilingHeight`).

### 3. Add a New Landmark
Add an entry to `ROCKPORT_LANDMARKS` using `makeLandmark(id, name, subtitle, district, u, v, roadNodeId, accent)`:
```ts
makeLandmark(
  'fairhaven_observatory_east',
  'East Cape Observatory',
  'Coastal Ridge Overlook',
  'graypoint',
  0.81,
  0.22,
  'gp_cove_e',
  '#38bdf8',
),
```
Point `roadNodeId` to the nearest drivable road node so GPS routing and fast-travel snap cleanly onto the street network.

### 4. Verify Your Map Edits
After editing `src/game/rockportGraph.ts`, run:
```bash
npm test && npm run lint && npm run build
```
The test suite checks flood-fill connectivity from the safehouse, zero-length/duplicate segments, node degree and signal rules, shortest-path routing between every pair of landmarks, and 5 simulated high-speed cross-city drives.

