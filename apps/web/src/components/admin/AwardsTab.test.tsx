import type { AwardResults, Entry, Placement } from '@contest/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AwardsTab } from './AwardsTab.tsx';
import type { Placing, Prize } from './prizes.ts';

const entry = (id: number, entryName: string, contestantName: string): Entry => ({
  id,
  entryName,
  contestantName,
  categoryId: 'dessert',
  photoUrl: `/uploads/${id}.webp`,
  allergens: [],
  description: '',
  publicCommentCount: 0,
  createdAt: new Date().toISOString(),
});

const pie = entry(1, 'Pecan Pie', 'Sam');
const cake = entry(2, 'Carrot Cake', 'Ann');

const award = (placements: Placement[] = []): AwardResults => ({
  award: {
    id: 'best-presented',
    name: 'Best Presented',
    emoji: '🎨',
    description: '',
    sortOrder: 1,
    isActive: true,
    categoryIds: [],
  },
  totalBallots: 5,
  tally: [
    { entry: pie, count: 3 },
    { entry: cake, count: 2 },
  ],
  winnerEntryIds: [1],
  placements,
});

const prize = (key: string, name: string, placings: Placing[] = []): Prize => ({
  key,
  kind: key.startsWith('award:') ? 'award' : 'category',
  id: key.split(':')[1]!,
  name,
  emoji: '🏆',
  placings,
});

describe('AwardsTab', () => {
  it('picks the runner-up when the leader already won elsewhere', async () => {
    const user = userEvent.setup();
    const onSetWinner = vi.fn();
    render(
      <AwardsTab
        awards={[award()]}
        prizes={[
          prize('category:dessert', 'Desserts', [{ place: 1, entry: pie }]),
          prize('award:best-presented', 'Best Presented'),
        ]}
        onSetWinner={onSetWinner}
      />,
    );
    // The leader's row says Sam already has a prize.
    const pieRow = screen
      .getByRole('button', { name: 'Pecan Pie: 1st place in Best Presented' })
      .closest('li')!;
    expect(within(pieRow).getByText('Won Desserts')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Carrot Cake: 1st place in Best Presented' }),
    );
    expect(onSetWinner).toHaveBeenCalledWith('best-presented', 2, 1);
  });

  it('picks 2nd and 3rd as well as 1st, and clears a place again', async () => {
    const user = userEvent.setup();
    const onSetWinner = vi.fn();
    render(
      <AwardsTab
        awards={[award([{ place: 1, entryId: 2 }])]}
        prizes={[
          prize('category:cocktail', 'Cocktails'),
          prize('award:best-presented', 'Best Presented', [{ place: 1, entry: cake }]),
        ]}
        onSetWinner={onSetWinner}
      />,
    );
    expect(screen.getByText('1 of 2 have a 1st place.', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Not picked yet')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Pecan Pie: 2nd place in Best Presented' }),
    );
    expect(onSetWinner).toHaveBeenLastCalledWith('best-presented', 1, 2);
    await user.click(
      screen.getByRole('button', { name: 'Pecan Pie: 3rd place in Best Presented' }),
    );
    expect(onSetWinner).toHaveBeenLastCalledWith('best-presented', 1, 3);

    const first = screen.getByRole('button', { name: 'Carrot Cake: 1st place in Best Presented' });
    expect(first).toHaveAttribute('aria-pressed', 'true');
    await user.click(first);
    expect(onSetWinner).toHaveBeenLastCalledWith('best-presented', null, 1);

    await user.click(screen.getByRole('button', { name: 'Clear 1st place in Best Presented' }));
    expect(onSetWinner).toHaveBeenLastCalledWith('best-presented', null, 1);
  });

  it('warns in the winners list when one guest is picked twice', () => {
    render(
      <AwardsTab
        awards={[award([{ place: 2, entryId: 1 }])]}
        prizes={[
          prize('category:dessert', 'Desserts', [{ place: 1, entry: pie }]),
          prize('award:best-presented', 'Best Presented', [{ place: 2, entry: pie }]),
        ]}
        onSetWinner={vi.fn()}
      />,
    );
    expect(screen.getByText('Also won Best Presented (2nd)')).toBeInTheDocument();
    expect(screen.getByText('Also won Desserts')).toBeInTheDocument();
  });
});
