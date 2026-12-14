import type { QualityTier } from '../sceneLook';
import type { KingdomRealmInput } from './kingdomLayout';

export interface KingdomWorldProps {
  /** Realms in ring order, with each building's current stage (from the Campaign's ledger-derived view). */
  realms: readonly KingdomRealmInput[];
  /** Highest building stage (core MAX_STAGE). */
  maxStage: number;
  /** A tap on a building (not a drag). */
  onSelectBuilding?: (buildingKey: string) => void;
  /**
   * No idle turning, island bobbing or rising buildings (NFR-5). Callers
   * normally show their 2D art instead under reduced motion.
   */
  reducedMotion?: boolean;
  /** Visual quality tier (see sceneLook.ts); defaults to `high`. */
  quality?: QualityTier;
}
