# Campaign art (Kingdom Reborn concept images)

**Status:** Approved by the project owner for use in the Campaign (2026-11-21).
**Open before store release:** write down which image generator made the images, and confirm that its terms allow commercial use and redistribution in an app.

## Source

The art comes from the three illustrations packaged with the Kingdom Reborn design document. They are outside this repo:

| Source file | Size |
|---|---|
| `C:\Projects\kingdom_reborn_design\images\kingdom-overview.png` | 1672×941 |
| `C:\Projects\kingdom_reborn_design\images\four-realms.png` | 1122×1402 |
| `C:\Projects\kingdom_reborn_design\images\boss-battle.png` | 1672×941 |
| `C:\Projects\kingdom_reborn_design\images\Emberforge.jpg` | 1000×558 (added 2026-11-21) |
| `C:\Projects\kingdom_reborn_design\images\Titan.jpg` | 1102×667 (added 2026-11-21) |

**Provenance of `Emberforge.jpg` and `Titan.jpg`: not yet recorded.** The owner added them on 2026-11-21 and asked for them to be used as the Emberforge and Titanhold banners. They are not covered by the design doc's illustration credits. `Titan.jpg` in particular looks like a rendered 3D game scene. Before a store release, confirm where each came from and that it may be redistributed commercially. If either is third-party art, replace it (the script falls back to a `four-realms.png` crop by changing one line).

The design document (§Illustration credits) describes the three `.png` images as original AI-generated concept images made for Kingdom Reborn. They were made by the project owner, and no third-party characters, logos or trademarks appear in them.

The design doc originally called them "not approved assets". On 2026-11-21 the owner asked for them to be used as the Campaign's in-app art, which reverses the note in `docs/decisions/OQ-15-16-campaign.md`.

## Shipped files

`data/campaign-art/prepare-art.ps1` produces these files in `apps/app/assets/campaign/`. They are JPEGs at quality 92, kept at native resolution (never upscaled).

| File | Derived from |
|---|---|
| `kingdom.jpg` | kingdom-overview, full image, 1672×941 |
| `arena.jpg` | boss-battle, full image, 1672×941 |
| `realms-map.jpg` | four-realms, full image, 1122×1402 |
| `realm-emberforge.jpg` | Emberforge.jpg, 949×558 (1.7:1, trimmed 25 px each side) |
| `realm-skyreach.jpg` | four-realms, top-right crop, 562×330 (the sky citadel) |
| `realm-titanhold.jpg` | Titan.jpg, 1102×648 (1.7:1, trimmed 10 px top and bottom) |
| `realm-everbloom.jpg` | four-realms, bottom-right crop, 562×330 (the grove) |

The per-stage building icons are not cut from these images. They are drawn in code (`apps/app/features/campaign/BuildingArt.tsx`).

## Regenerating

```powershell
powershell -ExecutionPolicy Bypass -File data/campaign-art/prepare-art.ps1 [-Source <images dir>]
```

The crop rectangles are constants at the bottom of the script. The script uses .NET `System.Drawing` only and has no other dependencies.
