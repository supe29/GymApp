import type { InteractionState, ModelSide } from './interactionContract';
import type { QualityTier } from './sceneLook';

/**
 * Which body the model and demo figure show. `female` is a
 * female-proportioned version of the same anatomy (same region meshes and
 * clips, see scripts/buildFemaleMesh.py), not a separate female dataset.
 */
export type BodyVariant = 'male' | 'female';
export const BODY_VARIANTS: readonly BodyVariant[] = ['male', 'female'];

export interface BodyModelProps {
  onSelectionChange?: (regionId: string | null) => void;
  /** Test/debug escape hatch: fires on every state change, not just selection. */
  onInteractionStateChange?: (state: InteractionState) => void;
  /**
   * Muscle-group keys (RegionId) targeted by whichever exercise is
   * currently "active" in the caller (e.g. tapped in MuscleExplorerScreen's
   * filtered list) — their regions pulse on the model. `null`/`undefined`
   * means no exercise is active, no pulsing. Bypasses interactionReducer
   * entirely: this isn't a camera/selection gesture on the 3D view, it's
   * driven by state external to this component.
   */
  activeExerciseMuscles?: { primary: readonly string[]; secondary: readonly string[] } | null;
  /**
   * FR-8.5 heatmap: 0–1 per muscle-group key (RegionId). Regions are tinted
   * steadily in proportion (see heatmap.ts). When set, it takes the place
   * of the activeExerciseMuscles pulse. Like that prop, it bypasses
   * interactionReducer.
   */
  regionIntensity?: Readonly<Record<string, number>> | null;
  /**
   * FR-8.5 on-model numbers: short text per muscle-group key (RegionId),
   * e.g. "60%", drawn as a label on that muscle (see regionLabels.ts).
   * Labels on the side facing away, off screen, or overlapping a
   * higher-priority label are hidden; the selected region's label comes
   * first, then the order of the keys. Like regionIntensity, it bypasses
   * interactionReducer.
   */
  regionLabels?: Readonly<Record<string, string>> | null;
  /** Body shown; defaults to `male`. */
  variant?: BodyVariant;
  /** Visual quality tier (see sceneLook.ts); defaults to `high`. */
  quality?: QualityTier;
  /**
   * Plays the intro fly-around (interactionContract.ts introOrbitCamera) once
   * the model has loaded. Read on mount only. Any gesture cancels it. Callers
   * should leave it off under reduced motion (NFR-5).
   */
  introOrbit?: boolean;
  /** Fires once when the intro orbit ends, whether it played out or a gesture cancelled it. */
  onIntroFinished?: () => void;
}

export interface DemoFigureProps {
  /** Movement-pattern clip to play; `null` stands the figure in its rest pose. */
  clip: string | null;
  /** Muscle-group keys to highlight, as in BodyModelProps.activeExerciseMuscles. */
  muscles?: { primary: readonly string[]; secondary: readonly string[] } | null;
  paused?: boolean;
  /** Holds the clip at this point of the rep (0 to 1) instead of playing it (reduced motion). */
  holdPhase?: number | null;
  /**
   * Whether the figure keeps drawing frames; defaults to true. A screen
   * sets it false while the figure is scrolled out of view, so off-screen
   * figures stop using the GPU and the visible ones stay smooth. The last
   * frame stays on the canvas.
   */
  active?: boolean;
  /** Body shown; defaults to `male`. */
  variant?: BodyVariant;
  /** Visual quality tier (see sceneLook.ts); defaults to `high`. */
  quality?: QualityTier;
}

/** Imperative handle so a screen can provide one cross-platform "Reset view" control regardless of which adapter is mounted. */
export interface BodyModelHandle {
  reset: () => void;
  /** Turns the model to show its front or back (keeps zoom and selection). */
  showSide: (side: ModelSide) => void;
  /**
   * Plays the personal-record particle burst once (prBurst.ts). Decorative
   * only; callers skip it under reduced motion (NFR-5).
   */
  celebrate: () => void;
}
