# Showcase Media Assets (`assets/`)

Drop updated captures into this folder using the exact filenames and dimensions below to refresh the root `README.md` automatically with zero broken links.

| Filename | Recommended Size | Aspect | Usage in `README.md` |
| :--- | :---: | :---: | :--- |
| `hero-banner.png` | `1280 × 720` | `16:9` | Full-width top hero banner (BMW M3 GTR in Fairhaven City) |
| `map-view.png` | `1280 × 720` | `16:9` | Gallery Card 1 — Auto-Adapting Fairhaven City GPS Map |
| `gameplay-hud.png` | `1280 × 720` | `16:9` | Gallery Card 2 — Telemetry HUD & High-Speed PD Chase |
| `blacklist-ui.png` | `1280 × 720` | `16:9` | Gallery Card 3 — Blacklist 15 3D Car Dossier & Turntable |
| `safehouse-garage.png` | `1280 × 720` | `16:9` | Gallery Card 4 — Safehouse Garage & Commercial Showcase |
| `gameplay-preview.gif` | `800 × 450` (`< 5 MB`) | `16:9` | Animated widescreen highlight reel |

## Fast Resize Helper (Optional)
If you record or capture screenshots at 4K/1440p, resize them cleanly to exact `1280×720` PNGs with `ffmpeg`:
```bash
ffmpeg -y -i raw-capture.png -vf "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720" assets/gameplay-hud.png
```
