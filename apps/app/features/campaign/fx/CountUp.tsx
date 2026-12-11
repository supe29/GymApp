import { useEffect, useRef, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { useCampaignMotion } from './motion';

export interface CountUpProps {
  value: number;
  /** Turns the animated number into the shown text, e.g. `n => \`${n}/120\``. */
  format?: (n: number) => string;
  duration?: number;
  style?: StyleProp<TextStyle>;
  testID?: string;
  /** Called once when a change finishes counting (e.g. to flash a chip). */
  onSettled?: (direction: 'up' | 'down') => void;
}

/**
 * A number that rolls from its old value to its new one. It shows the real
 * value on first render (and immediately under reduced motion) so nothing
 * ever counts up from zero or lies about a balance.
 */
export default function CountUp({ value, format = String, duration = 650, style, testID, onSettled }: CountUpProps) {
  const { reduced } = useCampaignMotion();
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value) return;
    const direction = value > start ? 'up' : 'down';
    if (reduced || typeof requestAnimationFrame !== 'function') {
      setShown(value);
      onSettled?.(direction);
      return;
    }
    const began = Date.now();
    let frame = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - began) / duration);
      const eased = 1 - (1 - p) ** 3;
      setShown(Math.round(start + (value - start) * eased));
      if (p < 1) frame = requestAnimationFrame(tick);
      else onSettled?.(direction);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // onSettled is a notification; re-running for a new callback identity would restart the roll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduced, duration]);

  return (
    <Text style={style} testID={testID}>
      {format(shown)}
    </Text>
  );
}
