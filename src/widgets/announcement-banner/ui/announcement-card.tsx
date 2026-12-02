import X from 'lucide-react-native/icons/x';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  ANNOUNCEMENT_TINT,
  AnnouncementTypeBadge,
  type Announcement,
} from '@/entities/announcement';
import { ICON_SIZE, PressableSurface, SURFACE_PALETTE, Text, useThemeColors } from '@/shared/ui';

const MESSAGE_PREVIEW_LINES = 2;

type AnnouncementCardProps = {
  announcement: Announcement;
  onOpen: (id: string) => void;
  onDismiss: (id: string) => void;
};

/** One announcement on Home: type, title and the start of the message; a tap opens it all. */
export function AnnouncementCard({ announcement, onOpen, onDismiss }: AnnouncementCardProps) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { id, type, title, message, isDismissible } = announcement;
  const tint = ANNOUNCEMENT_TINT[type];
  return (
    <PressableSurface
      palette={{ idle: tint, hovered: `${tint} opacity-95`, pressed: `${tint} opacity-80` }}
      className="flex-row gap-2 rounded-card p-4"
      onPress={() => onOpen(id)}
      accessibilityRole="button"
      accessibilityHint={t('announcement.openHint')}
    >
      <View className="flex-1 gap-1">
        <AnnouncementTypeBadge type={type} />
        <Text variant="label">{title}</Text>
        <Text variant="caption" numberOfLines={MESSAGE_PREVIEW_LINES}>
          {message}
        </Text>
      </View>
      {isDismissible ? (
        <PressableSurface
          palette={SURFACE_PALETTE.ghost}
          className="h-11 w-11 items-center justify-center rounded-full"
          onPress={() => onDismiss(id)}
          accessibilityRole="button"
          accessibilityLabel={t('announcement.dismiss')}
        >
          <X size={ICON_SIZE.md} color={colors.content.secondary} />
        </PressableSurface>
      ) : null}
    </PressableSurface>
  );
}
