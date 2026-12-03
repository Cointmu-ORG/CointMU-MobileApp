import Download from 'lucide-react-native/icons/download';
import Info from 'lucide-react-native/icons/info';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import Wrench from 'lucide-react-native/icons/wrench';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ICON_SIZE, Text, useThemeColors, type ThemeColors } from '@/shared/ui';

import type { AnnouncementType } from '../lib/feed';

/** Spec colors per type (blue, green, orange, red), as theme tokens. */
export const ANNOUNCEMENT_TINT: Readonly<Record<AnnouncementType, string>> = {
  info: 'bg-primary-50',
  update: 'bg-success-soft',
  maintenance: 'bg-warning-soft',
  warning: 'bg-danger-soft',
};

const ICONS = { info: Info, update: Download, maintenance: Wrench, warning: TriangleAlert };

function iconColor(type: AnnouncementType, colors: ThemeColors): string {
  if (type === 'info') return colors.accent.DEFAULT;
  if (type === 'update') return colors.success.strong;
  return type === 'maintenance' ? colors.warning.strong : colors.danger.strong;
}

/** The type of an announcement as an icon and a word, so color never carries it alone. */
export function AnnouncementTypeBadge({ type }: { type: AnnouncementType }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const Icon = ICONS[type];
  return (
    <View className="flex-row items-center gap-1.5">
      <Icon size={ICON_SIZE.sm} color={iconColor(type, colors)} accessibilityElementsHidden />
      <Text variant="label">{t(`announcement.types.${type}`)}</Text>
    </View>
  );
}
