import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { useWalletStore } from '@/entities/wallet';
import { i18n } from '@/shared/i18n';
import { MOTION } from '@/shared/ui';

import { MnemonicQuiz } from './mnemonic-quiz';

import { seedWallet } from '../../../../jest.seed-wallet';

const PHRASE =
  'abandon ability able about above absent absorb abstract absurd abuse access accident';
const WORDS = PHRASE.split(' ');
const ADDRESS = '0x0000000000000000000000000000000000000001';
const WRONG_MESSAGE =
  "Those words don't match. Check what you wrote down, then try these new ones.";
// Always picks the first free positions: words #1, #2 and #3, then #4, #5 and #6.
const firstPositions = () => 0;

async function renderQuiz() {
  const walletId = await seedWallet({
    secret: { kind: 'mnemonic', phrase: PHRASE },
    address: ADDRESS,
    origin: 'created',
  });
  await render(<MnemonicQuiz walletId={walletId} randomInt={firstPositions} />);
  return screen.findAllByLabelText(/^Word #\d+$/);
}

async function tapWord(word: string) {
  await fireEvent.press(screen.getByRole('button', { name: word }));
}

const slotNumbers = (slots: readonly { props: { accessibilityLabel?: string } }[]) =>
  slots.map((slot) => slot.props.accessibilityLabel);

beforeEach(async () => {
  await i18n.changeLanguage('en');
  useWalletStore.getState().reset();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('MnemonicQuiz', () => {
  it('fills the next empty slot with a tapped word and waits for every slot', async () => {
    await renderQuiz();
    await tapWord(WORDS[0] as string);

    expect(
      within(screen.getByLabelText('Word #1')).getByText(WORDS[0] as string),
    ).toBeOnTheScreen();
    expect(within(screen.getByLabelText('Word #2')).queryByText(WORDS[1] as string)).toBeNull();
    // A placed word leaves the pool, so it can't be used twice.
    expect(screen.queryByRole('button', { name: WORDS[0] })).toBeNull();
    expect(screen.getByRole('button', { name: 'Verify' })).toBeDisabled();
  });

  it('puts a word back in the pool when its slot is tapped', async () => {
    await renderQuiz();
    await tapWord(WORDS[0] as string);
    await fireEvent.press(screen.getByLabelText('Word #1'));

    expect(within(screen.getByLabelText('Word #1')).queryByText(WORDS[0] as string)).toBeNull();
    expect(screen.getByRole('button', { name: WORDS[0] })).toBeOnTheScreen();
  });

  it('blocks activation on a wrong answer and asks for other words', async () => {
    jest.useFakeTimers();
    await renderQuiz();
    for (const word of [WORDS[1], WORDS[0], WORDS[2]]) await tapWord(word as string);
    await fireEvent.press(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByText(WRONG_MESSAGE)).toBeOnTheScreen();
    const slots = await screen.findAllByLabelText(/^Word #\d+$/);
    expect(slotNumbers(slots)).toEqual(['Word #4', 'Word #5', 'Word #6']);
    // Past the success delay, the wallet must still be waiting for its backup.
    await act(() => jest.advanceTimersByTime(MOTION.slowMs * 2));
    expect(useWalletStore.getState().status).toBe('pendingBackup');
  });

  it('moves on to PIN setup once every word is right', async () => {
    await renderQuiz();
    for (const word of WORDS.slice(0, 3)) await tapWord(word);
    await fireEvent.press(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findAllByText('Correct')).toHaveLength(1);
    await waitFor(() => expect(useWalletStore.getState().status).toBe('pendingPin'));
  });
});
