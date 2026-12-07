import { z } from 'zod';

/** How long each written answer can be. Plenty for a paragraph or two. */
export const FEEDBACK_TEXT_MAX = 2000;

export const FEEDBACK_RATING_MIN = 1;
export const FEEDBACK_RATING_MAX = 5;

const Answer = z.string().trim().max(FEEDBACK_TEXT_MAX).default('');

/**
 * A guest's thoughts on the party, for planning next year. Only the rating is
 * required: a guest who just taps the stars has still told the host something.
 */
export const UpsertFeedbackSchema = z.object({
  rating: z.number().int().min(FEEDBACK_RATING_MIN).max(FEEDBACK_RATING_MAX),
  /** What they enjoyed. */
  liked: Answer,
  /** What could be better next time. */
  improve: Answer,
  /** Anything else. */
  notes: Answer,
});
export type UpsertFeedback = z.input<typeof UpsertFeedbackSchema>;

/** One guest's response, as they see it. */
export interface Feedback {
  rating: number;
  liked: string;
  improve: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

/** The signed-in guest's response, or null before they have left one. */
export interface MyFeedback {
  feedback: Feedback | null;
}

/** One response in the host's list, with who wrote it. */
export interface FeedbackResponse extends Feedback {
  id: number;
  guestId: string;
  guestName: string;
}

export interface FeedbackSummary {
  responseCount: number;
  /** Mean of the ratings, or null with no responses. */
  averageRating: number | null;
  /** How many guests gave each rating: index 0 is one star, index 4 is five. */
  ratingCounts: number[];
}

export interface AdminFeedback {
  summary: FeedbackSummary;
  /** Newest first. */
  responses: FeedbackResponse[];
}

/** Totals for the host's summary card. */
export function summarizeFeedback(ratings: readonly number[]): FeedbackSummary {
  const ratingCounts = Array.from({ length: FEEDBACK_RATING_MAX }, () => 0);
  for (const rating of ratings) {
    const slot = rating - FEEDBACK_RATING_MIN;
    if (slot >= 0 && slot < ratingCounts.length) ratingCounts[slot]! += 1;
  }
  return {
    responseCount: ratings.length,
    averageRating:
      ratings.length === 0 ? null : ratings.reduce((sum, r) => sum + r, 0) / ratings.length,
    ratingCounts,
  };
}
