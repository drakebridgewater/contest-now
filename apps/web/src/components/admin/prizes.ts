import {
  normalizeVoterName,
  placeLabel,
  type ContestResults,
  type Entry,
  type Place,
  type Placement,
} from '@contest/shared';

export interface Placing {
  place: Place;
  entry: Entry;
}

/** A category or an award: anything the host hands a prize out for. */
export interface Prize {
  /** `category:<id>` or `award:<id>`, unique across both kinds. */
  key: string;
  kind: 'category' | 'award';
  id: string;
  name: string;
  emoji: string;
  /** The host's 1st/2nd/3rd picks, in place order. Empty while still open. */
  placings: Placing[];
}

/** One place a contestant holds in a prize. */
export interface Win {
  prize: Prize;
  place: Place;
}

export const PLACE_MEDALS: Record<Place, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

/** "Desserts" for a 1st place, "Desserts (2nd)" otherwise. */
export function winLabel({ prize, place }: Win): string {
  return place === 1 ? prize.name : `${prize.name} (${placeLabel(place)})`;
}

function toPlacings(placements: Placement[], entries: Map<number, Entry>): Placing[] {
  return placements.flatMap(({ place, entryId }) => {
    const entry = entries.get(entryId);
    return entry ? [{ place, entry }] : [];
  });
}

/** Every prize in announcing order (categories, then awards), with the host's picks. */
export function listPrizes(results: ContestResults): Prize[] {
  // A pick is normally a ranked or nominated entry, but it need not be.
  const entries = new Map<number, Entry>();
  for (const category of results.categories) {
    for (const entry of category.entries) entries.set(entry.id, entry);
  }
  for (const award of results.awards) {
    for (const row of award.tally) entries.set(row.entry.id, row.entry);
  }
  const categories = results.categories.map(({ category, placements }) => ({
    key: `category:${category.id}`,
    kind: 'category' as const,
    id: category.id,
    name: category.name,
    emoji: category.emoji,
    placings: toPlacings(placements, entries),
  }));
  const awards = results.awards.map(({ award, placements }) => ({
    key: `award:${award.id}`,
    kind: 'award' as const,
    id: award.id,
    name: award.name,
    emoji: award.emoji || '🏆',
    placings: toPlacings(placements, entries),
  }));
  return [...categories, ...awards];
}

/**
 * The places this contestant already holds in prizes other than `exceptKey`.
 * Entries carry only the typed name, so names are compared the way the vote page
 * matches them.
 */
export function otherWins(prizes: Prize[], contestantName: string, exceptKey: string): Win[] {
  const name = normalizeVoterName(contestantName);
  return prizes.flatMap((prize) =>
    prize.key === exceptKey
      ? []
      : prize.placings
          .filter((placing) => normalizeVoterName(placing.entry.contestantName) === name)
          .map((placing) => ({ prize, place: placing.place })),
  );
}
