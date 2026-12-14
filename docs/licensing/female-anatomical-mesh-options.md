# Female anatomical muscle mesh — licensing options (research, not a sign-off)

**Status: decided 2026-12-11 — the owner chose option D** (female-proportioned morph of the existing mesh). See `/docs/licensing/female-anatomical-mesh-license.md`. The research below is kept as the record of alternatives. (Originally researched 2026-12-11.) The app's only
body, `packages/three-model/assets/body-model.glb` (and the demo figure
`body-demo.glb` built from it), comes from Z-Anatomy, which is derived from
BodyParts3D. That dataset is built from **a single male body**, and Z-Anatomy
has no female version, so every user currently sees a male body whatever
their `biological_sex`. A female body is a new external asset. It needs its
own Phase 0.5 go/no-go (`/docs/licensing/go-no-go-checklist.md`) before any
build work uses it. These terms come from search listings and must be re-read
at the source before sign-off.

## What the asset must satisfy (from the existing pipeline)

- **Separate muscle objects**, or muscles that can be split cleanly, so the
  17 `region-<muscle group key>` meshes can be produced with exact
  boundaries. Region IDs must match the male asset (`interactionContract.ts`,
  `checkRegionCoverage.ts`).
- **Decimatable** to the male asset's budget (≈93k vertices, ≈3.3 MB `.glb`,
  NFR-2).
- **Riggable**, so `buildDemoMesh.py` can add a skeleton and the same
  animation clips for the exercise demo figure. Rigging is our job; the
  source doesn't need to be rigged.
- **App-bundling license**: commercial use and redistribution inside a
  mobile/web app (as a decimated derivative, not as a resellable model file).

## Candidates

| Option | License | Cost / access | Fit | Main concern |
|---|---|---|---|---|
| **A. Paid royalty-free female musculoskeletal model** (e.g. CGTrader "Female Musculoskeletal system", low-poly, glTF/Blender listed; "Female Muscle Anatomy", 600+ named muscles) | Marketplace Royalty Free | Purchase + account; roughly $35–$300 per listing | Best anatomical fidelity; named, separated muscles map well to the existing region script | Each listing's terms must be read for **app bundling / "no AI" clauses**. The purchase is the owner's to make. Attribution in the app depends on the listing |
| **B. CC BY Sketchfab female écorché** | CC BY 4.0 (per listing) | Free Sketchfab account | Attribution only, no share-alike | **No confirmed candidate found.** Listings seen (e.g. NickoxArt3D "Female Écorché") are not marked CC BY or downloadable. Usually a single sculpted surface, so regions would need painting |
| **C. MakeHuman female base + painted muscle regions** | MakeHuman exports: CC0 | Free, no account | Correct female proportions, rigged, light | **Not an anatomical muscle mesh.** It is a skin surface, so muscle regions would be painted areas on the skin, a step back from the male asset's real muscle outlines |
| **D. Female-proportioned morph of the current Z-Anatomy mesh** | CC BY-SA 4.0 (same as today, no new license) | Free; Blender work only | Keeps exact region names and the whole pipeline; lowest engineering risk | **An approximation**: male muscle anatomy reshaped (pelvis width, shoulder width, chest, limb proportions). Not true female anatomy, and it must not be described as such |

## Engineering impact (any option)

- The region ID set and interaction contract stay the same; only the asset
  and its build mapping change. The male and female `.glb` files are chosen at
  runtime by a `variant` prop (see the plan's Step 5).
- Options A and B need a new name→region mapping in the build script (their
  muscle names differ from Z-Anatomy's). Option D reuses the existing mapping.
  Option C needs a region-painting step, like the retired Mixamo pipeline.
- Each option must pass `checkRegionCoverage.ts` and `auditDemoClips.py` for
  the female variant.
- Bundle size doubles for the two body assets unless the female asset is
  downloaded on demand (to be decided during the build).

## Recommendation

**A** gives real female anatomy with the least compromise, if the owner is
willing to buy a model and its license allows app bundling. Before buying,
check that the listing permits redistribution inside an app. **D** is the
free, no-new-license route and can ship quickly as an interim step, as long as
it is presented as a "female-proportioned figure" rather than a female
anatomical atlas. B is not viable until a CC BY candidate is actually found,
and C loses the exact muscle outlines the app now relies on.

## Sources

- CGTrader female musculoskeletal (low-poly, glTF): https://www.cgtrader.com/3d-models/science/medical/female-musculoskeletal-system
- CGTrader female muscle anatomy (600+ muscles): https://www.cgtrader.com/3d-models/character/anatomy/female-muscle-anatomy
- CGTrader complete female anatomy ($300, royalty-free, no AI): https://www.cgtrader.com/3d-models/character/human-anatomy/complete-female-anatomy-all-body-systems-and-skeletal-system
- TurboSquid female muscle system: https://www.turbosquid.com/3d-models/female-muscle-system-3d-model-1853456
- Sketchfab NickoxArt3D Female Écorché (license unclear): https://sketchfab.com/3d-models/female-ecorche-nickoxart-b12128d3829941cc97a3a56e090f66b7
- Z-Anatomy has no female version: https://www.zbrushcentral.com/t/female-anatomy-kit/364149 (inferred from a thread, not confirmed on Z-Anatomy's own pages)
- MakeHuman license (exports CC0): https://static.makehumancommunity.org/makehuman/faq/license.html (to be re-read at the source)
