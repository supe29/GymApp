import type { BuildingStage, RealmKey } from 'core';
import Svg, { Circle, Ellipse, G, Path, Polygon, Rect } from 'react-native-svg';

import { campaignColors } from './theme';

export interface BuildingArtProps {
  realm: RealmKey;
  stage: BuildingStage;
  color: string;
  size?: number;
  testID?: string;
}

const RUIN = '#5d5670';
const RUIN_DARK = '#3b354d';
const DOOR_DARK = '#2b2440';

interface Paint {
  stage: BuildingStage;
  color: string;
  wall: string;
  window: string;
}

/** Emberforge: a stone forge with a tall chimney and a glowing hearth. */
function Forge({ stage, color, wall, window }: Paint) {
  if (stage === 0) {
    return (
      <G>
        <Path d="M12 54 V34 L18 30 L22 36 V54 Z M28 54 V36 L40 30 L50 34 V54 Z" fill={wall} />
        <Path d="M42 30 V18 L46 16 V30" fill={RUIN_DARK} />
        <Rect x="16" y="46" width="8" height="8" fill={DOOR_DARK} />
      </G>
    );
  }
  return (
    <G>
      <Rect x="40" y="10" width="8" height="22" fill="#4a3a3a" />
      {stage >= 2 ? <Circle cx="44" cy="8" r="3" fill="#ffb347" opacity={0.8} /> : null}
      <Rect x="10" y="32" width="44" height="22" fill={wall} />
      <Polygon points="8,33 22,20 42,20 56,33" fill="#3b2a3a" />
      <Path d="M22 54 V44 A10 10 0 0 1 42 44 V54 Z" fill="#2a1408" />
      <Path d="M25 54 V45 A7 7 0 0 1 39 45 V54 Z" fill={stage >= 1 ? '#ff8a2b' : DOOR_DARK} />
      <Rect x="13" y="38" width="5" height="5" fill={window} />
      <Rect x="46" y="38" width="5" height="5" fill={window} />
      {stage >= 2 ? <Polygon points="26,24 38,24 36,28 28,28" fill={color} /> : null}
    </G>
  );
}

/** Skyreach: a slim white spire floating on a cloud island. */
function Spire({ stage, color, wall, window }: Paint) {
  if (stage === 0) {
    return (
      <G>
        <Path d="M24 54 V30 L30 26 L34 34 L40 30 V54 Z" fill={wall} />
        <Rect x="28" y="44" width="8" height="10" fill={DOOR_DARK} />
      </G>
    );
  }
  return (
    <G>
      <Rect x="12" y="34" width="8" height="20" fill={wall} />
      <Polygon points="11,34 16,24 21,34" fill={color} />
      <Rect x="44" y="34" width="8" height="20" fill={wall} />
      <Polygon points="43,34 48,24 53,34" fill={color} />
      <Rect x="24" y="22" width="16" height="32" fill={wall} />
      <Polygon points="22,23 32,6 42,23" fill={color} />
      <Path d="M28 54 V46 A4 4 0 0 1 36 46 V54 Z" fill="#2a1d00" />
      <Rect x="30" y="30" width="4" height="7" rx="2" fill={window} />
      <Rect x="14" y="40" width="4" height="5" fill={window} />
      <Rect x="46" y="40" width="4" height="5" fill={window} />
      {stage >= 2 ? <Path d="M22 23 H42" stroke={campaignColors.gold} strokeWidth="2" /> : null}
    </G>
  );
}

/** Titanhold: a squat stone keep with battlements. */
function Keep({ stage, wall, window }: Paint) {
  if (stage === 0) {
    return (
      <G>
        <Path d="M10 54 V32 H16 V28 H22 V36 L28 40 V54 Z M34 54 V38 L42 34 V30 H48 V54 Z" fill={wall} />
        <Rect x="40" y="46" width="10" height="4" fill={RUIN_DARK} />
      </G>
    );
  }
  return (
    <G>
      <Rect x="10" y="28" width="44" height="26" fill={wall} />
      {[10, 20, 30, 40, 48].map((x) => (
        <Rect key={x} x={x} y="22" width="6" height="7" fill={wall} />
      ))}
      <Rect x="10" y="28" width="44" height="3" fill="#00000033" />
      <Path d="M26 54 V44 A6 6 0 0 1 38 44 V54 Z" fill="#2a1d00" />
      <Rect x="15" y="35" width="6" height="6" fill={window} />
      <Rect x="43" y="35" width="6" height="6" fill={window} />
      {stage >= 1 ? <Polygon points="32,32 35,37 32,42 29,37" fill="#7fd3ff" /> : null}
    </G>
  );
}

/** Everbloom: a domed garden pavilion under a great tree. */
function Pavilion({ stage, color, wall }: Paint) {
  if (stage === 0) {
    return (
      <G>
        <Path d="M30 54 V24 L33 20 L34 54 Z" fill="#4a3f36" />
        <Rect x="14" y="40" width="4" height="14" fill={wall} />
        <Rect x="46" y="44" width="4" height="10" fill={wall} />
        <Path d="M12 40 L22 36" stroke={RUIN_DARK} strokeWidth="3" />
      </G>
    );
  }
  return (
    <G>
      <Path d="M30 54 V26 H34 V54 Z" fill="#8a6d4b" />
      <Circle cx="32" cy="20" r="14" fill={stage >= 2 ? '#6fe0c8' : color} opacity={0.9} />
      <Circle cx="22" cy="24" r="8" fill={stage >= 2 ? '#c59bff' : color} opacity={0.85} />
      <Circle cx="42" cy="24" r="8" fill={stage >= 2 ? '#c59bff' : color} opacity={0.85} />
      <Ellipse cx="32" cy="38" rx="16" ry="5" fill="#e8e2d0" />
      {[18, 26, 38, 46].map((x) => (
        <Rect key={x} x={x - 1.5} y="38" width="3" height="16" fill="#e8e2d0" />
      ))}
    </G>
  );
}

const SHAPES: Record<RealmKey, (p: Paint) => ReturnType<typeof Forge>> = {
  emberforge: Forge,
  skyreach: Spire,
  titanhold: Keep,
  everbloom: Pavilion,
};

const WALLS: Record<RealmKey, string> = {
  emberforge: '#6b5a55',
  skyreach: '#eef2ff',
  titanhold: '#a08a6a',
  everbloom: '#e8e2d0',
};

/**
 * A small drawn building whose look changes with each stage (FR-10.3):
 * ruins, then a whole building with lit windows, then banners and
 * greenery, then a glowing crystal crown. Each realm has its own shape to
 * match its painted art. Drawn with react-native-svg so web and native
 * match.
 */
export default function BuildingArt({ realm, stage, color, size = 72, testID }: BuildingArtProps) {
  const wall = stage === 0 ? RUIN : WALLS[realm];
  const window = stage === 0 ? DOOR_DARK : campaignColors.gold;
  const ground = realm === 'everbloom' || stage >= 2 ? '#3f9b5a' : '#4a3f66';
  const Shape = SHAPES[realm];
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" testID={testID} accessibilityLabel={`stage ${stage}`}>
      {stage === 3 ? <Circle cx="32" cy="30" r="29" fill={color} opacity={0.25} /> : null}
      {realm === 'skyreach' && stage > 0 ? <Ellipse cx="32" cy="57" rx="28" ry="5" fill="#dfe8ff" /> : null}
      <Rect x="4" y="54" width="56" height="6" rx="3" fill={ground} />
      <Shape stage={stage} color={color} wall={wall} window={window} />
      {/* banners and greenery */}
      {stage >= 2 ? (
        <>
          <Path d="M6 54 V40" stroke={campaignColors.gold} strokeWidth="1.5" />
          <Polygon points="6,40 12,42 6,45" fill={color} />
          <Circle cx="58" cy="51" r="4" fill="#4fb86b" />
        </>
      ) : null}
      {/* crystal crown */}
      {stage === 3 ? <Polygon points="32,0 35,5 32,10 29,5" fill="#9fe7ff" /> : null}
    </Svg>
  );
}
