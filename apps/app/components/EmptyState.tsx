import { StyleSheet, Text, View } from 'react-native';

import { colors, ui } from '../theme/theme';
import AppButton from './ui/AppButton';
import AppIcon, { type AppIconName } from './ui/AppIcon';

export interface EmptyStateProps {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
  /** Optional glyph shown above the title. */
  icon?: AppIconName;
}

/** UX-9: a shared empty-state shape — guides the user to the first action rather than showing a blank screen. */
export default function EmptyState({ title, message, actionLabel, onAction, testID, icon = 'bolt' }: EmptyStateProps) {
  return (
    <View testID={testID ?? 'empty-state'} style={styles.container}>
      <View style={styles.iconWrap}>
        <AppIcon name={icon} color={colors.accent} size={22} />
      </View>
      <Text testID={testID ? `${testID}-title` : 'empty-state-title'} style={styles.title}>
        {title}
      </Text>
      <Text style={[ui.detail, styles.message]}>{message}</Text>
      {actionLabel && onAction ? (
        <AppButton
          testID={testID ? `${testID}-action` : 'empty-state-action'}
          label={actionLabel}
          onPress={onAction}
          size="sm"
          style={styles.button}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: 20, paddingHorizontal: 12, alignItems: 'center' },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.accentDim,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: { color: colors.text, fontSize: 17, fontWeight: '800', marginBottom: 6, textAlign: 'center' },
  message: { textAlign: 'center', marginBottom: 16 },
  button: { alignSelf: 'center', paddingHorizontal: 22 },
});
