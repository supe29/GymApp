import { buildingsInRealm, MAX_STAGE, stageOf, type BuildingStages, type RealmKey } from 'core';
import type { ImageSourcePropType } from 'react-native';

import kingdomArt from '../../assets/campaign/kingdom.jpg';
import arenaArt from '../../assets/campaign/arena.jpg';
import realmsMapArt from '../../assets/campaign/realms-map.jpg';
import emberforgeArt from '../../assets/campaign/realm-emberforge.jpg';
import skyreachArt from '../../assets/campaign/realm-skyreach.jpg';
import titanholdArt from '../../assets/campaign/realm-titanhold.jpg';
import everbloomArt from '../../assets/campaign/realm-everbloom.jpg';

/**
 * The Campaign's painted art, cut from the Kingdom Reborn concept images by
 * data/campaign-art/prepare-art.ps1 (licence: docs/licensing/campaign-art-license.md).
 */
export const CAMPAIGN_ART: {
  kingdom: ImageSourcePropType;
  arena: ImageSourcePropType;
  realmsMap: ImageSourcePropType;
  realm: Record<RealmKey, ImageSourcePropType>;
} = {
  kingdom: kingdomArt,
  arena: arenaArt,
  realmsMap: realmsMapArt,
  realm: {
    emberforge: emberforgeArt,
    skyreach: skyreachArt,
    titanhold: titanholdArt,
    everbloom: everbloomArt,
  },
};

/**
 * Width ÷ height of each image, so a banner can show the whole picture
 * instead of cropping it to a fixed height.
 */
export const ART_RATIO = {
  kingdom: 1672 / 941,
  arena: 1672 / 941,
  realmsMap: 1122 / 1402,
  realm: 1.7,
};

/**
 * How far a realm is restored: the stages its buildings have reached out of
 * the most they can reach (every building Legendary).
 */
export function realmRestoration(stages: BuildingStages, realm: RealmKey): { done: number; total: number } {
  const buildings = buildingsInRealm(realm);
  const done = buildings.reduce((sum, b) => sum + stageOf(stages, b.key), 0);
  return { done, total: buildings.length * MAX_STAGE };
}
