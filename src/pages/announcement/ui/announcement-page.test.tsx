import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { useAnnouncementStore, type Announcement } from '@/entities/announcement';
import { i18n } from '@/shared/i18n';

import { AnnouncementPage } from './announcement-page';

let mockId = 'a1';
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => ({ id: mockId }),
}));

const ITEM: Announcement = {
  id: 'a1',
  type: 'maintenance',
  title: 'Node maintenance',
  message: 'Nodes restart at 22:00 WIB. Sending may fail for 10 minutes.',
  platforms: ['mobile'],
  minVersion: null,
  maxVersion: null,
  startAtMs: Date.parse('2026-12-02T08:00:00+07:00'),
  endAtMs: Date.parse('2026-12-03T08:00:00+07:00'),
  link: 'https://docs.cointmu.net/maintenance',
  isDismissible: true,
};

let refresh: jest.Mock;

beforeEach(async () => {
  await i18n.changeLanguage('en');
  mockId = 'a1';
  refresh = jest.fn(async () => undefined);
  useAnnouncementStore.setState({
    items: [ITEM],
    hasRefreshed: true,
    lastRejectReason: null,
    refresh,
  });
});

describe('AnnouncementPage', () => {
  it('shows the verified announcement with its type and official link', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<AnnouncementPage />);

    expect(screen.getByText('Maintenance')).toBeOnTheScreen();
    expect(screen.getByText('Node maintenance')).toBeOnTheScreen();
    expect(screen.getByText(ITEM.message)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Open link' }));
    expect(openURL).toHaveBeenCalledWith('https://docs.cointmu.net/maintenance');
  });

  it('offers no link button when the announcement has none', async () => {
    useAnnouncementStore.setState({ items: [{ ...ITEM, link: null }] });
    await render(<AnnouncementPage />);
    expect(screen.queryByRole('button', { name: 'Open link' })).toBeNull();
  });

  it('refreshes for an id it does not know, then says it is gone', async () => {
    mockId = 'missing';
    let finish: () => void = () => undefined;
    refresh.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    await render(<AnnouncementPage />);

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Loading announcement…')).toBeOnTheScreen();

    await act(async () => finish());

    expect(screen.getByText('This announcement is no longer available.')).toBeOnTheScreen();
  });

  it('asks to check the device time when the feed was refused for its clock', async () => {
    mockId = 'missing';
    refresh.mockImplementation(async () => {
      useAnnouncementStore.setState({ lastRejectReason: 'future' });
    });
    await render(<AnnouncementPage />);

    expect(
      await screen.findByText("Couldn't verify announcements. Check your phone's date and time."),
    ).toBeOnTheScreen();
  });
});
