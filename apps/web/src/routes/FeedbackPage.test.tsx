import type { ContestConfig, Feedback, MyFeedback, SessionGuest } from '@contest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/ui/Toast.tsx';
import { FeedbackPage } from './FeedbackPage.tsx';

const contest: ContestConfig = {
  settings: {
    eventName: 'Party',
    tagline: '',
    photoShareUrl: '',
    location: '',
    startsAt: null,
    faqs: [],
    schedule: [],
    knownAllergies: [],
    votingOpen: false,
    votingOpensAt: null,
    submissionsOpen: false,
    submissionsOpenAt: null,
    feedbackOpen: true,
  },
  categories: [],
  criteria: [],
  awards: [],
};

const guest = { id: 'g1', name: 'Sam', allergies: [] } as unknown as SessionGuest;
const saved: Feedback = {
  rating: 3,
  liked: 'The music',
  improve: '',
  notes: '',
  createdAt: '2026-12-06T22:00:00.000Z',
  updatedAt: '2026-12-06T22:00:00.000Z',
};

const state = vi.hoisted(() => ({
  me: null as SessionGuest | null,
  mine: { feedback: null } as MyFeedback,
}));
const saveFeedback = vi.hoisted(() => vi.fn());

vi.mock('../lib/api.ts', () => ({
  api: {
    getContest: () => Promise.resolve(contest),
    me: () => Promise.resolve(state.me),
    getVoterState: () => Promise.resolve({ votes: {}, ballots: {} }),
    getMyFeedback: () => Promise.resolve(state.mine),
    saveFeedback,
  },
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <FeedbackPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  contest.settings.feedbackOpen = true;
  state.me = guest;
  state.mine = { feedback: null };
  saveFeedback.mockReset();
  saveFeedback.mockImplementation((input: Omit<Feedback, 'createdAt' | 'updatedAt'>) =>
    Promise.resolve({ ...saved, ...input }),
  );
});

describe('FeedbackPage', () => {
  it('asks a signed-out guest for their name first', async () => {
    state.me = null;
    renderPage();
    expect(await screen.findByLabelText('Your name')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send feedback' })).not.toBeInTheDocument();
  });

  it('needs a rating, then sends every answer', async () => {
    const user = userEvent.setup();
    renderPage();
    const send = await screen.findByRole('button', { name: 'Send feedback' });
    expect(send).toBeDisabled();

    await user.click(screen.getByRole('button', { name: '4 stars' }));
    await user.type(screen.getByLabelText('What did you like?'), 'The chili');
    await user.type(screen.getByLabelText('What could be better?'), 'More chairs');
    await user.click(send);

    expect(saveFeedback).toHaveBeenCalledWith({
      rating: 4,
      liked: 'The chili',
      improve: 'More chairs',
      notes: '',
    });
    expect(await screen.findByText('Thanks! Your feedback is saved.')).toBeInTheDocument();
  });

  it('fills in an earlier response so the guest can edit it', async () => {
    state.mine = { feedback: saved };
    renderPage();
    expect(await screen.findByRole('button', { name: 'Update feedback' })).toBeEnabled();
    expect(screen.getByLabelText('What did you like?')).toHaveValue('The music');
  });

  it('shows a closed notice and no way to send while feedback is closed', async () => {
    contest.settings.feedbackOpen = false;
    state.mine = { feedback: saved };
    renderPage();
    expect(await screen.findByText('Feedback is closed right now.')).toBeInTheDocument();
    expect(await screen.findByLabelText('What did you like?')).toBeDisabled();
    expect(screen.queryByRole('button', { name: /feedback/i })).not.toBeInTheDocument();
  });
});
