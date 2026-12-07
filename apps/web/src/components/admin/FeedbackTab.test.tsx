import { summarizeFeedback, type AdminFeedback } from '@contest/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FeedbackTab } from './FeedbackTab.tsx';

const at = '2026-12-06T22:00:00.000Z';
const feedback: AdminFeedback = {
  summary: summarizeFeedback([5, 4]),
  responses: [
    {
      id: 2,
      guestId: 'a',
      guestName: 'Avery',
      rating: 5,
      liked: 'Chili',
      improve: '',
      notes: '',
      createdAt: at,
      updatedAt: at,
    },
    {
      id: 1,
      guestId: 'b',
      guestName: 'Blake',
      rating: 4,
      liked: '',
      improve: 'More chairs',
      notes: 'See you next year',
      createdAt: at,
      updatedAt: at,
    },
  ],
};

describe('FeedbackTab', () => {
  it('shows the average, the count and every response with its guest', () => {
    render(<FeedbackTab feedback={feedback} open onOpenChange={() => {}} />);
    expect(screen.getByText('4.5 average from 2 responses')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Avery' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Blake' })).toBeInTheDocument();
    expect(screen.getByText('More chairs')).toBeInTheDocument();
    expect(screen.getByText('See you next year')).toBeInTheDocument();
  });

  it('says so when nobody has answered', () => {
    render(
      <FeedbackTab
        feedback={{ summary: summarizeFeedback([]), responses: [] }}
        open={false}
        onOpenChange={() => {}}
      />,
    );
    expect(screen.getByText('No responses yet.')).toBeInTheDocument();
  });

  it('turns collection on and off', async () => {
    const onOpenChange = vi.fn();
    render(<FeedbackTab feedback={feedback} open={false} onOpenChange={onOpenChange} />);
    await userEvent.setup().click(screen.getByRole('switch', { name: /Collecting feedback/ }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });
});
