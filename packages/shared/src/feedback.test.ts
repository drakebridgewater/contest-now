import { describe, expect, it } from 'vitest';
import { summarizeFeedback, UpsertFeedbackSchema } from './feedback.ts';

describe('feedback', () => {
  it('summarises ratings', () => {
    expect(summarizeFeedback([5, 4, 4, 1])).toEqual({
      responseCount: 4,
      averageRating: 3.5,
      ratingCounts: [1, 0, 0, 2, 1],
    });
    expect(summarizeFeedback([])).toEqual({
      responseCount: 0,
      averageRating: null,
      ratingCounts: [0, 0, 0, 0, 0],
    });
  });

  it('needs only a rating and trims the answers', () => {
    expect(UpsertFeedbackSchema.parse({ rating: 5, liked: '  Fun ' })).toEqual({
      rating: 5,
      liked: 'Fun',
      improve: '',
      notes: '',
    });
    expect(UpsertFeedbackSchema.safeParse({ liked: 'Fun' }).success).toBe(false);
  });
});
