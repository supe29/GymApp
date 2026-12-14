# Female-proportioned body — go/no-go record (Phase 0.5, for FR-4.5)

**Status: GO (2026-12-11). The owner chose option D** from
`/docs/licensing/female-anatomical-mesh-options.md`: reshape the existing
Z-Anatomy mesh into female proportions instead of bringing in a new source.

## Source

No new external source. The input is our own
`packages/three-model/assets/body-model.glb`, the Z-Anatomy derivative signed
off in `/docs/licensing/anatomical-mesh-license.md` (Z-Anatomy CC BY-SA 4.0,
based on BodyParts3D © DBCLS, CC BY-SA 2.1 JP).

## License and compliance

- `assets/body-model-female.glb` and `assets/body-demo-female.glb` are further
  derivatives, offered under **CC BY-SA 4.0** like the male assets
  (`assets/body-model-female.LICENSE.md`, `assets/body-demo-female.LICENSE.md`).
- **Attribution**: the existing credit line ("3D anatomy adapted from
  Z-Anatomy (CC BY-SA 4.0), based on BodyParts3D © DBCLS (CC BY-SA 2.1 JP)")
  is shown wherever either body appears. No change is needed.
- The open BodyParts3D derivative-terms item in the release checklist covers
  these files too.

## What it is, and what it is not

`packages/three-model/scripts/buildFemaleMesh.py` (Blender, headless) thins
upper-body muscles relative to the skeleton, slightly fills the glutes and
hip abductors, and scales the body's width by height: a narrower waist and
lower ribcage, a wider pelvis and hips. Shoulder and hip joints stay in
place, so the demo figure's rig, IK and props (built by `buildDemoMesh.py`)
fit it unchanged.

It is **an approximation, not female anatomy**. The muscle shapes, skeleton
and head come from a male body. It must be described in the app and in docs
as a "female body" or "female-proportioned figure", never as an anatomically
female atlas. Replacing it with a true female model later (options A–C) needs
a new go/no-go and a mesh with the same `region-<key>` names.
