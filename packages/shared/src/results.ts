import { z } from 'zod';
import type { Award, Category, Criterion } from './contest.ts';
import type { Entry } from './entries.ts';
import type { Rating } from './votes.ts';

export type Distribution = Record<Rating, number>;

export interface CriterionStats {
  criterionId: number;
  /** Mean rating over complete votes; 0 when there are none. */
  average: number;
  distribution: Distribution;
}

export interface EntrySummary {
  /** Votes that rated every active criterion. Only these count toward scores. */
  voteCount: number;
  /** Votes that rated some but not all active criteria. */
  partialVoteCount: number;
  /** Voters who marked the entry tasted, rated or not. */
  tastedCount: number;
  /** Weighted mean of the criterion averages, 0..5. */
  overall: number;
  criteria: CriterionStats[];
}

export interface EntryResult extends Entry, EntrySummary {
  /** 1-based rank inside its category; ties share a rank. */
  rank: number;
  comments: { voterName: string; comment: string; isPublic: boolean }[];
  /** Names of the voters who marked it tasted, sorted. */
  tasters: string[];
}

export interface CategoryResults {
  category: Category;
  criteria: Criterion[];
  entries: EntryResult[];
  /** The host's 1st/2nd/3rd picks, in place order. */
  placements: Placement[];
}

export interface AwardTally {
  entry: Entry;
  count: number;
}

export interface AwardResults {
  award: Award;
  totalBallots: number;
  tally: AwardTally[];
  /** More than one id means a tie. Empty when nobody has voted. */
  winnerEntryIds: number[];
  /** The host's 1st/2nd/3rd picks, in place order. Need not follow the tally. */
  placements: Placement[];
}

export interface ContestResults {
  categories: CategoryResults[];
  awards: AwardResults[];
  summary: {
    voterCount: number;
    entryCount: number;
    completeVoteCount: number;
    tastedCount: number;
    ballotCount: number;
  };
}

export const PLACES = [1, 2, 3] as const;
export type Place = (typeof PLACES)[number];
export const PlaceSchema = z.literal(PLACES);

export interface Placement {
  place: Place;
  entryId: number;
}

/** "1st", "2nd", "3rd". */
export function placeLabel(place: Place): string {
  return place === 1 ? '1st' : place === 2 ? '2nd' : '3rd';
}

/**
 * Puts an entry in a prize's 1st, 2nd or 3rd place; `null` clears that place.
 * An entry holds at most one place per prize, so placing it again moves it.
 */
export const SetWinnerSchema = z.object({
  entryId: z.number().int().positive().nullable(),
  place: PlaceSchema.default(1),
});
export type SetWinner = z.infer<typeof SetWinnerSchema>;
