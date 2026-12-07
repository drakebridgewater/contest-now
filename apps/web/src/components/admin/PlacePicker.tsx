import { PLACES, placeLabel, type Place } from '@contest/shared';

/**
 * 1st / 2nd / 3rd for one entry in one prize. Tapping the place it already
 * holds clears it; tapping another moves it there.
 */
export function PlacePicker({
  entryName,
  prizeName,
  current,
  onChange,
}: {
  entryName: string;
  prizeName: string;
  /** The place this entry holds in the prize, if any. */
  current: Place | null;
  /** `on` false means clear `place`. */
  onChange: (place: Place, on: boolean) => void;
}) {
  return (
    <div
      role="group"
      aria-label={`Place ${entryName} in ${prizeName}`}
      className="flex shrink-0 overflow-hidden rounded-lg border border-black/15"
    >
      {PLACES.map((place) => {
        const active = current === place;
        return (
          <button
            key={place}
            type="button"
            aria-pressed={active}
            aria-label={`${entryName}: ${placeLabel(place)} place in ${prizeName}`}
            onClick={() => onChange(place, !active)}
            className={`min-h-9 w-11 text-sm font-semibold not-first:border-l not-first:border-black/15 ${
              active
                ? place === 1
                  ? 'bg-amber-400 text-amber-950'
                  : place === 2
                    ? 'bg-slate-300 text-slate-900'
                    : 'bg-orange-300 text-orange-950'
                : 'bg-white text-ink-muted hover:bg-black/5'
            }`}
          >
            {placeLabel(place)}
          </button>
        );
      })}
    </div>
  );
}
