import { placeLabel, type AwardResults, type Place } from '@contest/shared';
import { Trophy, TriangleAlert } from 'lucide-react';
import { Button } from '../ui/Button.tsx';
import { Card } from '../ui/Card.tsx';
import { PlacePicker } from './PlacePicker.tsx';
import { otherWins, PLACE_MEDALS, winLabel, type Placing, type Prize } from './prizes.ts';

/**
 * Every prize with the host's podium, in announcing order. Read off at the
 * ceremony, and where a guest picked for two prizes stands out.
 */
function PrizeList({ prizes }: { prizes: Prize[] }) {
  if (prizes.length === 0) return null;
  const picked = prizes.filter((prize) => prize.placings.some((p) => p.place === 1)).length;
  return (
    <Card className="p-4">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Trophy className="size-5 text-amber-600" aria-hidden="true" />
        Winners
      </h2>
      <p className="text-sm text-ink-muted">
        {picked} of {prizes.length} have a 1st place. Pick 1st, 2nd and 3rd under Results for a
        category, or below for an award.
      </p>
      <ul className="mt-3 divide-y divide-black/5">
        {prizes.map((prize) => (
          <li key={prize.key} className="flex items-start gap-3 py-2">
            <span className="text-xl" aria-hidden="true">
              {prize.emoji}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{prize.name}</p>
              {prize.placings.length === 0 ? (
                <p className="text-sm text-ink-muted">Not picked yet</p>
              ) : (
                <ol className="space-y-0.5">
                  {prize.placings.map((placing) => (
                    <PlacingLine
                      key={placing.place}
                      placing={placing}
                      prizes={prizes}
                      prize={prize}
                    />
                  ))}
                </ol>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function PlacingLine({
  placing,
  prize,
  prizes,
}: {
  placing: Placing;
  prize: Prize;
  prizes: Prize[];
}) {
  const repeats = otherWins(prizes, placing.entry.contestantName, prize.key);
  return (
    <li className="text-sm">
      <p className="truncate">
        <span aria-label={`${placeLabel(placing.place)}:`}>{PLACE_MEDALS[placing.place]}</span>{' '}
        {placing.entry.entryName}{' '}
        <span className="text-ink-muted">by {placing.entry.contestantName}</span>
      </p>
      {repeats.length > 0 ? (
        <p className="flex items-center gap-1 text-xs font-semibold text-amber-700">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          Also won {repeats.map(winLabel).join(', ')}
        </p>
      ) : null}
    </li>
  );
}

export function AwardsTab({
  awards,
  prizes,
  onSetWinner,
}: {
  awards: AwardResults[];
  prizes: Prize[];
  onSetWinner: (awardId: string, entryId: number | null, place: Place) => void;
}) {
  if (awards.length === 0) {
    return (
      <div className="space-y-4">
        <PrizeList prizes={prizes} />
        <p className="text-ink-muted">No awards yet. Add one under Setup.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PrizeList prizes={prizes} />
      {awards.map(({ award, tally, totalBallots, winnerEntryIds }) => {
        const leaders = tally.filter((row) => winnerEntryIds.includes(row.entry.id));
        const prizeKey = `award:${award.id}`;
        const placings = prizes.find((prize) => prize.key === prizeKey)?.placings ?? [];
        const placeOf = (entryId: number) =>
          placings.find((placing) => placing.entry.id === entryId)?.place ?? null;
        return (
          <Card key={award.id} className="p-4">
            <header className="flex items-start gap-3">
              <span className="text-2xl" aria-hidden="true">
                {award.emoji || '🏆'}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold">
                  {award.name}
                  {!award.isActive ? (
                    <span className="ml-2 rounded-full bg-black/10 px-2 py-0.5 text-xs font-semibold text-ink-muted">
                      Hidden
                    </span>
                  ) : null}
                </h2>
                <p className="text-sm text-ink-muted">
                  {totalBallots} {totalBallots === 1 ? 'nomination' : 'nominations'}
                </p>
              </div>
            </header>

            {placings.length > 0 ? (
              <ol className="mt-3 space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                {placings.map(({ place, entry }) => (
                  <li key={place} className="flex items-center gap-3">
                    <span className="text-2xl" aria-label={`${placeLabel(place)} place`}>
                      {PLACE_MEDALS[place]}
                    </span>
                    <img
                      src={entry.photoUrl}
                      alt=""
                      loading="lazy"
                      className="size-10 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{entry.entryName}</p>
                      <p className="truncate text-sm text-ink-muted">{entry.contestantName}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Clear ${placeLabel(place)} place in ${award.name}`}
                      onClick={() => onSetWinner(award.id, null, place)}
                    >
                      Clear
                    </Button>
                  </li>
                ))}
              </ol>
            ) : leaders.length > 0 ? (
              <p className="mt-3 text-sm text-ink-muted">
                {leaders.length > 1
                  ? `Tied for most nominations: ${leaders.map((l) => l.entry.entryName).join(', ')}.`
                  : `Most nominations: ${leaders[0]!.entry.entryName}.`}{' '}
                Pick 1st, 2nd and 3rd below.
              </p>
            ) : (
              <p className="mt-3 text-sm text-ink-muted">Nobody has nominated an entry yet.</p>
            )}

            {tally.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {tally.map(({ entry, count }) => {
                  const percent = totalBallots > 0 ? (count / totalBallots) * 100 : 0;
                  const alsoWon = otherWins(prizes, entry.contestantName, prizeKey);
                  return (
                    <li key={entry.id} className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="w-32 min-w-0 sm:w-48">
                        <span className="block truncate">{entry.entryName}</span>
                        <span className="block truncate text-xs text-ink-muted">
                          {entry.contestantName}
                        </span>
                        {alsoWon.length > 0 ? (
                          <span className="block truncate text-xs font-semibold text-amber-700">
                            Won {alsoWon.map(winLabel).join(', ')}
                          </span>
                        ) : null}
                      </span>
                      <span className="h-2 min-w-16 flex-1 overflow-hidden rounded-full bg-black/10">
                        <span
                          className="block h-full rounded-full bg-accent-500"
                          style={{ width: `${percent}%` }}
                        />
                      </span>
                      <span className="w-6 text-right font-semibold">{count}</span>
                      <PlacePicker
                        entryName={entry.entryName}
                        prizeName={award.name}
                        current={placeOf(entry.id)}
                        onChange={(place, on) => onSetWinner(award.id, on ? entry.id : null, place)}
                      />
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}
