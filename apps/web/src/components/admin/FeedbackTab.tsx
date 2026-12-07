import type { AdminFeedback } from '@contest/shared';
import { Card, CardHeader } from '../ui/Card.tsx';
import { Toggle } from '../ui/Field.tsx';

const stars = (rating: number) => '★'.repeat(rating) + '☆'.repeat(5 - rating);

/** Guests' thoughts on the party, for planning next year, and the switch that collects them. */
export function FeedbackTab({
  feedback,
  open,
  onOpenChange,
}: {
  feedback: AdminFeedback | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const summary = feedback?.summary;
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <Toggle
          label="Collecting feedback"
          help="Turn on after the party so guests can rate the evening on the Feedback page."
          checked={open}
          onChange={onOpenChange}
        />
      </Card>

      <Card>
        <CardHeader
          title="Summary"
          subtitle={
            summary && summary.averageRating !== null
              ? `${summary.averageRating.toFixed(1)} average from ${summary.responseCount} ${
                  summary.responseCount === 1 ? 'response' : 'responses'
                }`
              : 'No responses yet.'
          }
        />
        {summary && summary.responseCount > 0 ? (
          <ul className="space-y-1 p-4 text-sm">
            {[5, 4, 3, 2, 1].map((rating) => (
              <li key={rating} className="flex gap-3">
                <span className="w-24 text-amber-500" aria-label={`${rating} stars`}>
                  {stars(rating)}
                </span>
                <span>{summary.ratingCounts[rating - 1] ?? 0}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      {feedback?.responses.map((response) => (
        <Card key={response.id} className="space-y-2 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-bold">{response.guestName}</h3>
            <span className="text-amber-500" aria-label={`${response.rating} stars`}>
              {stars(response.rating)}
            </span>
          </div>
          <Answer label="Liked" text={response.liked} />
          <Answer label="Could be better" text={response.improve} />
          <Answer label="Notes" text={response.notes} />
        </Card>
      ))}
    </div>
  );
}

function Answer({ label, text }: { label: string; text: string }) {
  if (!text) return null;
  return (
    <p className="text-sm whitespace-pre-line">
      <span className="font-semibold">{label}: </span>
      {text}
    </p>
  );
}
