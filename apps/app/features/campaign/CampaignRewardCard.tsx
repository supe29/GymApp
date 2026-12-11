import type { SessionAwardReason } from 'core';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import type { CampaignSessionReward } from './campaignData';
import AnimatedMeter from './fx/AnimatedMeter';
import { campaignHaptic } from './fx/haptics';
import { useCampaignMotion } from './fx/motion';
import { describeAmounts } from './ResourceBar';

const REASON_TEXT: Record<SessionAwardReason, string> = {
  planned: 'Your planned session restores the kingdom.',
  freeform: 'Freeform workouts only earn Relics for new personal records — your planned sessions build the kingdom.',
  already_awarded_this_week: 'This planned session was already rewarded this week. Extra work earns nothing more — rest is part of the plan.',
  already_awarded_today: 'Today’s planned session is already rewarded. Extra sessions earn nothing more.',
  rest_day: 'Today is a planned rest day, so this session earns nothing — rest earns Focus instead.',
  nothing_logged: 'No planned sets were logged, so nothing was earned this time.',
};

/**
 * FR-10.5: the Campaign line on the session summary — what this session
 * earned and how the week's quest stands. Shown only when the Campaign is on.
 */
export default function CampaignRewardCard({ reward }: { reward: CampaignSessionReward }) {
  const earned = describeAmounts(reward.awards);
  const { reduced } = useCampaignMotion();
  // One celebratory buzz when the summary appears with something earned.
  useEffect(() => {
    if (earned) campaignHaptic('success');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View testID="campaign-reward-card">
      <Text style={styles.kicker}>✦ Kingdom Reborn</Text>
      {earned ? (
        <Animated.View entering={reduced ? undefined : ZoomIn.springify().damping(12).delay(150)} style={styles.earnedPlate}>
          <Text testID="campaign-reward-earned" style={styles.earned}>
            {earned}
          </Text>
        </Animated.View>
      ) : null}
      <Text style={styles.text}>{REASON_TEXT[reward.reason]}</Text>
      {reward.weekly && reward.weekly.total > 0 ? (
        <Text testID="campaign-reward-weekly" style={styles.text}>
          {`Weekly quest: ${Math.min(reward.weekly.done, reward.weekly.total)}/${reward.weekly.total} planned sessions${
            reward.weekly.complete ? ' — complete!' : ''
          }`}
        </Text>
      ) : null}
      {reward.weekly && reward.weekly.total > 0 ? (
        <AnimatedMeter
          value={Math.min(reward.weekly.done, reward.weekly.total)}
          max={reward.weekly.total}
          color="#c08a24"
          shimmer={reward.weekly.complete}
          style={{ backgroundColor: '#efe6d2' }}
        />
      ) : null}
      <Text style={styles.hint}>Spend your resources on the Campaign tab.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 11, fontWeight: '700', color: '#8a6a1f', textTransform: 'uppercase', letterSpacing: 0.5 },
  earnedPlate: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#fff4d6',
    borderWidth: 1,
    borderColor: '#e8b64c',
  },
  earned: { fontSize: 16, fontWeight: '800', color: '#5b3d00' },
  text: { fontSize: 14, lineHeight: 20, color: '#222', marginTop: 4 },
  hint: { fontSize: 12, color: '#777', marginTop: 6 },
});
