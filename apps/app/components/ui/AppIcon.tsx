import Svg, { Circle, Path } from 'react-native-svg';

export type AppIconName =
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
  | 'flag'
  | 'calendar'
  | 'food'
  | 'scale'
  | 'trophy'
  | 'history'
  | 'body'
  | 'search'
  | 'barcode'
  | 'target'
  | 'flame'
  | 'bolt'
  | 'play'
  | 'edit'
  | 'info'
  | 'user'
  | 'logout'
  | 'chevron-down'
  | 'chevron-up'
  | 'dumbbell'
  | 'trend';

export interface AppIconProps {
  name: AppIconName;
  color: string;
  size?: number;
}

/** Stroke icons used across the app, drawn with react-native-svg like components/TabIcon.tsx. */
export default function AppIcon({ name, color, size = 18 }: AppIconProps) {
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
      {name === 'calendar' ? <Path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" {...stroke} /> : null}
      {name === 'food' ? <Path d="M7 3v8a2 2 0 0 0 4 0V3M9 3v18M17 21V3c-2 1-3 4-3 7h3" {...stroke} /> : null}
      {name === 'scale' ? (
        <>
          <Path d="M4 4h16v16H4z" {...stroke} />
          <Path d="M8 9a5 5 0 0 1 8 0l-3 3" {...stroke} />
        </>
      ) : null}
      {name === 'trophy' ? <Path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 20h8M10 17h4" {...stroke} /> : null}
      {name === 'history' ? <Path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5M12 8v4l3 2" {...stroke} /> : null}
      {name === 'body' ? (
        <>
          <Circle cx="12" cy="4.5" r="2" {...stroke} />
          <Path d="M5 9l7-2 7 2M12 7v6M9 21l3-8 3 8" {...stroke} />
        </>
      ) : null}
      {name === 'search' ? (
        <>
          <Circle cx="11" cy="11" r="6" {...stroke} />
          <Path d="M20 20l-4.5-4.5" {...stroke} />
        </>
      ) : null}
      {name === 'barcode' ? <Path d="M4 5v14M7 5v14M11 5v14M14 5v14M17 5v14M20 5v14" {...stroke} /> : null}
      {name === 'target' ? (
        <>
          <Circle cx="12" cy="12" r="8" {...stroke} />
          <Circle cx="12" cy="12" r="4" {...stroke} />
          <Circle cx="12" cy="12" r="0.5" {...stroke} />
        </>
      ) : null}
      {name === 'flame' ? <Path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 5 1-2 0-5 0-8z" {...stroke} /> : null}
      {name === 'bolt' ? <Path d="M13 3L5 14h6l-1 7 8-11h-6l1-7z" {...stroke} /> : null}
      {name === 'play' ? <Path d="M7 5l12 7-12 7V5z" {...stroke} /> : null}
      {name === 'edit' ? <Path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" {...stroke} /> : null}
      {name === 'info' ? (
        <>
          <Circle cx="12" cy="12" r="9" {...stroke} />
          <Path d="M12 11v6M12 7.5v.5" {...stroke} />
        </>
      ) : null}
      {name === 'user' ? (
        <>
          <Circle cx="12" cy="8" r="4" {...stroke} />
          <Path d="M4 21a8 8 0 0 1 16 0" {...stroke} />
        </>
      ) : null}
      {name === 'logout' ? <Path d="M14 4h5v16h-5M10 16l-4-4 4-4M6 12h10" {...stroke} /> : null}
      {name === 'chevron-down' ? <Path d="M5 9l7 7 7-7" {...stroke} /> : null}
      {name === 'chevron-up' ? <Path d="M5 15l7-7 7 7" {...stroke} /> : null}
      {name === 'dumbbell' ? <Path d="M2 12h3M19 12h3M5 7h3v10H5zM16 7h3v10h-3zM8 12h8" {...stroke} /> : null}
      {name === 'trend' ? <Path d="M3 17l6-6 4 4 8-8M15 7h6v6" {...stroke} /> : null}
    </Svg>
  );
}
