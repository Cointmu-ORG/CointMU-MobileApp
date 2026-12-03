import { fireEvent, render, screen } from '@testing-library/react-native';

import { useAnnouncementStore, type Announcement } from '@/entities/announcement';
import { i18n } from '@/shared/i18n';

import { AnnouncementBanner } from './announcement-banner';

const HOUR_MS = 3_600_000;

function item(id: string, overrides: Partial<Announcement> = {}): Announcement {
  return {
    id,
    type: 'info',
    title: `Title ${id}`,
    message: `Message ${id}`,
    platforms: ['mobile'],
    minVersion: null,
    maxVersion: null,
    startAtMs: Date.now() - HOUR_MS,
    endAtMs: Date.now() + HOUR_MS,
    link: null,
    isDismissible: true,
    ...overrides,
  };
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  useAnnouncementStore.setState({
    items: [],
    dismissedIds: [],
    pushPrompt: 'unasked',
    checkedAtMs: Date.now(),
  });
});

describe('AnnouncementBanner', () => {
  it('renders nothing without announcements', async () => {
    await render(<AnnouncementBanner onOpen={jest.fn()} />);
    expect(screen.toJSON()).toBeNull();
  });

  it('labels each card with its type, not only its color', async () => {
    useAnnouncementStore.setState({
      items: [item('w', { type: 'warning', isDismissible: false }), item('u', { type: 'update' })],
    });
    await render(<AnnouncementBanner onOpen={jest.fn()} />);
    expect(screen.getByText('Warning')).toBeOnTheScreen();
    expect(screen.getByText('Update')).toBeOnTheScreen();
  });

  it('shows three, then all of them, then three again', async () => {
    useAnnouncementStore.setState({ items: ['a', 'b', 'c', 'd', 'e'].map((id) => item(id)) });
    await render(<AnnouncementBanner onOpen={jest.fn()} />);
    expect(screen.getAllByText(/^Title /)).toHaveLength(3);

    await fireEvent.press(screen.getByRole('button', { name: '+2 more' }));
    expect(screen.getAllByText(/^Title /)).toHaveLength(5);

    await fireEvent.press(screen.getByRole('button', { name: 'Show less' }));
    expect(screen.getAllByText(/^Title /)).toHaveLength(3);
  });

  it('dismisses a dismissible card and offers no dismiss on a warning', async () => {
    useAnnouncementStore.setState({
      items: [item('w', { type: 'warning', isDismissible: false }), item('i')],
    });
    await render(<AnnouncementBanner onOpen={jest.fn()} />);
    const dismissButtons = screen.getAllByRole('button', { name: 'Dismiss' });
    expect(dismissButtons).toHaveLength(1);

    await fireEvent.press(dismissButtons[0]!);

    expect(useAnnouncementStore.getState().dismissedIds).toEqual(['i']);
    expect(screen.queryByText('Title i')).toBeNull();
    expect(screen.getByText('Title w')).toBeOnTheScreen();
  });

  it('opens the details of a tapped card', async () => {
    const onOpen = jest.fn();
    useAnnouncementStore.setState({ items: [item('a')] });
    await render(<AnnouncementBanner onOpen={onOpen} />);

    await fireEvent.press(screen.getByText('Title a'));

    expect(onOpen).toHaveBeenCalledWith('a');
  });

  it('hides items for other platforms or outside their window', async () => {
    useAnnouncementStore.setState({
      items: [
        item('desk', { platforms: ['desktop'] }),
        item('soon', { startAtMs: Date.now() + HOUR_MS }),
        item('ok'),
      ],
    });
    await render(<AnnouncementBanner onOpen={jest.fn()} />);
    expect(screen.getAllByText(/^Title /).map((node) => node.props.children)).toEqual(['Title ok']);
  });
});
