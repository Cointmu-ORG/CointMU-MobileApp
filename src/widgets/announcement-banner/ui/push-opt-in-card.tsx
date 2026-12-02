import Bell from 'lucide-react-native/icons/bell';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { enablePush, useAnnouncementStore } from '@/entities/announcement';
import { env } from '@/shared/config';
import { logger } from '@/shared/lib';
import { Button, Card, ICON_SIZE, Text, useThemeColors } from '@/shared/ui';

/**
 * Asks once whether announcements may come as notifications (D-102), and says what is sent,
 * before the OS prompt appears. Hidden in builds without push and once the user answered.
 */
export function PushOptInCard() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const isDue = useAnnouncementStore(
    (state) => state.hasHydrated && state.pushPrompt === 'unasked',
  );
  const setPushPrompt = useAnnouncementStore((state) => state.setPushPrompt);
  const [isBusy, setIsBusy] = useState(false);
  if (!env.push || !isDue) return null;

  const turnOn = async () => {
    setIsBusy(true);
    try {
      await enablePush();
    } catch (error) {
      logger.warn('Push opt-in failed', { error });
      setPushPrompt('declined');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Card className="gap-4">
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-full bg-primary-50">
          <Bell size={ICON_SIZE.md} color={colors.accent.DEFAULT} />
        </View>
        <View className="flex-1 gap-1">
          <Text variant="label">{t('announcement.push.title')}</Text>
          <Text variant="caption" tone="secondary">
            {t('announcement.push.body')}
          </Text>
        </View>
      </View>
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Button
            variant="secondary"
            label={t('announcement.push.later')}
            onPress={() => setPushPrompt('declined')}
            isDisabled={isBusy}
          />
        </View>
        <View className="flex-1">
          <Button
            label={t('announcement.push.enable')}
            onPress={() => void turnOn()}
            isLoading={isBusy}
          />
        </View>
      </View>
    </Card>
  );
}
