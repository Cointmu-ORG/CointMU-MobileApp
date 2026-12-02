import { useLocalSearchParams } from 'expo-router';
import ExternalLink from 'lucide-react-native/icons/external-link';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import {
  ANNOUNCEMENT_TINT,
  AnnouncementTypeBadge,
  useAnnouncementStore,
  type Announcement,
} from '@/entities/announcement';
import { formatDateTime, logger } from '@/shared/lib';
import { useAppearanceStore } from '@/shared/model';
import { Button, FormScreen, ICON_SIZE, Spinner, Text, useThemeColors } from '@/shared/ui';

function AnnouncementDetails({ announcement }: { announcement: Announcement }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const timeFormat = useAppearanceStore((state) => state.timeFormat);
  const { type, title, message, startAtMs, endAtMs, link } = announcement;
  const openLink = (url: string) =>
    Linking.openURL(url).catch((error: unknown) => logger.warn('Opening link failed', { error }));
  return (
    <View className="gap-4">
      <View className={`gap-2 rounded-card p-4 ${ANNOUNCEMENT_TINT[type]}`}>
        <AnnouncementTypeBadge type={type} />
        <Text variant="heading">{title}</Text>
      </View>
      <Text selectable>{message}</Text>
      <Text variant="caption" tone="secondary">
        {t('announcement.window', {
          start: formatDateTime(startAtMs, i18n.language, timeFormat),
          end: formatDateTime(endAtMs, i18n.language, timeFormat),
        })}
      </Text>
      {link ? (
        <Button
          variant="secondary"
          label={t('announcement.openLink')}
          icon={<ExternalLink size={ICON_SIZE.md} color={colors.accent.DEFAULT} />}
          onPress={() => void openLink(link)}
        />
      ) : null}
    </View>
  );
}

/**
 * One announcement, opened from Home or from its notification (D-101, D-102). Only the signed
 * feed's copy is shown: an id the feed does not hold gets one refresh, then "no longer available".
 */
export function AnnouncementPage() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const announcement = useAnnouncementStore((state) => state.items.find((item) => item.id === id));
  const rejectReason = useAnnouncementStore((state) => state.lastRejectReason);
  // A phone clock far off makes every feed look forged or old; say so instead of "gone".
  const isClockProblem = rejectReason === 'future' || rejectReason === 'stale';
  const [refreshedId, setRefreshedId] = useState<string | null>(null);
  const isLoading = refreshedId !== id;

  // Once per opened id: a refresh either finds it or it is gone.
  useEffect(() => {
    const store = useAnnouncementStore.getState();
    if (store.items.some((item) => item.id === id)) return;
    void store.refresh().finally(() => setRefreshedId(id));
  }, [id]);

  if (announcement) {
    return (
      <FormScreen>
        <AnnouncementDetails announcement={announcement} />
      </FormScreen>
    );
  }
  return (
    <FormScreen>
      {isLoading ? (
        <View className="items-center gap-3">
          <Spinner />
          <Text tone="secondary">{t('announcement.loading')}</Text>
        </View>
      ) : (
        <Text tone="secondary">
          {t(isClockProblem ? 'announcement.checkClock' : 'announcement.unavailable')}
        </Text>
      )}
    </FormScreen>
  );
}
