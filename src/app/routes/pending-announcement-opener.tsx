import { useOpenPendingAnnouncement } from '../model/use-notification-taps';

/** Opens a tapped announcement after unlock (D-102). Renders nothing. */
export function PendingAnnouncementOpener() {
  useOpenPendingAnnouncement();
  return null;
}
