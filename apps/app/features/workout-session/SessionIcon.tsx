import Svg, { Circle, Path } from 'react-native-svg';

export type SessionIconName =
  | 'swap'
  | 'eye'
  | 'eye-off'
  | 'skip'
  | 'undo'
  | 'plus'
  | 'trash'
  | 'check'
  | 'clock'
  | 'close'
  | 'chevron-left'
  | 'chevron-right'
  | 'retry'
  | 'flag';

export interface SessionIconProps {
  name: SessionIconName;
  color: string;
  size?: number;
}

/** Stroke icons for the workout session, drawn with react-native-svg like components/TabIcon.tsx. */
export default function SessionIcon({ name, color, size = 18 }: SessionIconProps) {
  const stroke = { stroke: color, strokeWidth: 2, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'swap' ? <Path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" {...stroke} /> : null}
      {name === 'eye' ? (
        <>
          <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" {...stroke} />
          <Circle cx="12" cy="12" r="3" {...stroke} />
        </>
      ) : null}
      {name === 'eye-off' ? (
        <>
          <Path d="M3 3l18 18" {...stroke} />
          <Path d="M10.6 5.1A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6" {...stroke} />
          <Path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" {...stroke} />
        </>
      ) : null}
      {name === 'skip' ? <Path d="M5 5l9 7-9 7V5zM19 5v14" {...stroke} /> : null}
      {name === 'undo' ? <Path d="M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" {...stroke} /> : null}
      {name === 'plus' ? <Path d="M12 5v14M5 12h14" {...stroke} /> : null}
      {name === 'trash' ? <Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" {...stroke} /> : null}
      {name === 'check' ? <Path d="M5 12l5 5L20 7" {...stroke} /> : null}
      {name === 'clock' ? (
        <>
          <Circle cx="12" cy="12" r="9" {...stroke} />
          <Path d="M12 7v5l3 2" {...stroke} />
        </>
      ) : null}
      {name === 'close' ? <Path d="M6 6l12 12M18 6L6 18" {...stroke} /> : null}
      {name === 'chevron-left' ? <Path d="M15 5l-7 7 7 7" {...stroke} /> : null}
      {name === 'chevron-right' ? <Path d="M9 5l7 7-7 7" {...stroke} /> : null}
      {name === 'retry' ? <Path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" {...stroke} /> : null}
      {name === 'flag' ? <Path d="M5 21V4M5 4h12l-2 4 2 4H5" {...stroke} /> : null}
    </Svg>
  );
}
