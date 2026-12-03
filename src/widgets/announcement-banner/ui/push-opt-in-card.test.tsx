import { fireEvent, render, screen } from '@testing-library/react-native';

import { useAnnouncementStore } from '@/entities/announcement';
import { i18n } from '@/shared/i18n';

import { PushOptInCard } from './push-opt-in-card';

jest.mock('@/shared/config', () => {
  const actual = jest.requireActual<typeof import('@/shared/config')>('@/shared/config');
  return { ...actual, env: { ...actual.env, push: null } };
});
const config = jest.requireMock<{ env: { push: object | null } }>('@/shared/config');
const PUSH = {
  tokensUrl: 'https://bot.example.invalid/v1/push-tokens',
  projectId: '0c3a8a39-5b1e-4f7b-9d4e-2f6a1b7c8d9e',
};

beforeEach(async () => {
  await i18n.changeLanguage('en');
  config.env.push = PUSH;
  useAnnouncementStore.setState({ pushPrompt: 'unasked', hasHydrated: true });
});

describe('PushOptInCard', () => {
  it('is hidden when the build has no push config', async () => {
    config.env.push = null;
    await render(<PushOptInCard />);
    expect(screen.toJSON()).toBeNull();
  });

  it('is hidden once the user answered it', async () => {
    useAnnouncementStore.setState({ pushPrompt: 'declined' });
    await render(<PushOptInCard />);
    expect(screen.toJSON()).toBeNull();
  });

  it('says what is sent and goes away on "Not now"', async () => {
    await render(<PushOptInCard />);
    expect(screen.getByText(/never wallet data/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));

    expect(useAnnouncementStore.getState().pushPrompt).toBe('declined');
    expect(screen.toJSON()).toBeNull();
  });
});
