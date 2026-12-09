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

### Build & Preview Production
```bash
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
