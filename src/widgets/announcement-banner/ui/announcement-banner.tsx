import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { selectVisible, useAnnouncementStore } from '@/entities/announcement';
import { getAppInfo } from '@/shared/config';
import { Button } from '@/shared/ui';

import { AnnouncementCard } from './announcement-card';

// More than this pushes the wallet off the first screen; the most urgent ones come first.
const MAX_COLLAPSED = 3;

/**
 * Announcements from the signed feed on Home (D-101): at most three, warnings first, with a
 * "+N more" toggle instead of a scrolling box, so the urgent ones never need a scroll.
 */
export function AnnouncementBanner({ onOpen }: { onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const items = useAnnouncementStore((state) => state.items);
  const dismissedIds = useAnnouncementStore((state) => state.dismissedIds);
  const checkedAtMs = useAnnouncementStore((state) => state.checkedAtMs);
  const dismiss = useAnnouncementStore((state) => state.dismiss);
  const [isExpanded, setIsExpanded] = useState(false);

  const visible = useMemo(
    () =>
      selectVisible(items, {
        nowMs: checkedAtMs,
        appVersion: getAppInfo().version,
        dismissedIds: new Set(dismissedIds),
      }),
    [items, dismissedIds, checkedAtMs],
  );
  if (visible.length === 0) return null;

  const hiddenCount = visible.length - MAX_COLLAPSED;
  const shown = isExpanded ? visible : visible.slice(0, MAX_COLLAPSED);
  return (
    <View className="gap-2">
      {shown.map((announcement) => (
        <AnnouncementCard
          key={announcement.id}
          announcement={announcement}
          onOpen={onOpen}
          onDismiss={dismiss}
        />
      ))}
      {hiddenCount > 0 ? (
        <Button
          variant="ghost"
          label={
            isExpanded ? t('announcement.less') : t('announcement.more', { count: hiddenCount })
          }
          onPress={() => setIsExpanded(!isExpanded)}
        />
      ) : null}
    </View>
  );
}
