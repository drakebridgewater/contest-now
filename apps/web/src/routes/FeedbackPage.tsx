import { FEEDBACK_TEXT_MAX, VOTER_NAME_MIN, type Feedback, type Rating } from '@contest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../components/ui/Button.tsx';
import { Card, CardHeader } from '../components/ui/Card.tsx';
import { TextAreaField, TextField } from '../components/ui/Field.tsx';
import { useToast } from '../components/ui/Toast.tsx';
import { StarRating } from '../components/vote/StarRating.tsx';
import { api } from '../lib/api.ts';
import { errorMessage } from '../lib/errorMessage.ts';
import { queryKeys, useContest } from '../lib/queries.ts';
import { useVoterSession } from '../lib/useVoterSession.ts';

/** After the party: each guest rates the evening and says what to keep or change. */
export function FeedbackPage() {
  const contest = useContest();
  const session = useVoterSession();
  const guestId = session.guest?.id ?? null;
  const mine = useQuery({
    queryKey: queryKeys.myFeedback(guestId ?? ''),
    queryFn: api.getMyFeedback,
    enabled: guestId !== null,
  });

  const open = contest.data?.settings.feedbackOpen;
  if (open === undefined || !session.sessionKnown)
    return <p className="text-ink-muted">Loading…</p>;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold">How was the party?</h2>
        <p className="mt-1 text-ink-muted">
          Tell the host what you loved and what would make next year even better.
        </p>
      </div>
      {!open ? (
        <p className="rounded-card border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
          Feedback is closed right now.
        </p>
      ) : null}
      {!guestId ? (
        open ? (
          <NameForm onSubmit={session.signIn} />
        ) : null
      ) : mine.isSuccess ? (
        <FeedbackForm
          key={mine.data.feedback?.updatedAt ?? 'new'}
          guestId={guestId}
          saved={mine.data.feedback}
          disabled={!open}
        />
      ) : (
        <p className="text-ink-muted">Loading…</p>
      )}
    </div>
  );
}

function NameForm({ onSubmit }: { onSubmit: (name: string) => Promise<void> }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  function submit() {
    if (name.trim().length < VOTER_NAME_MIN) {
      setError(`Enter at least ${VOTER_NAME_MIN} characters`);
      return;
    }
    setBusy(true);
    onSubmit(name)
      .catch((err: unknown) => setError(errorMessage(err, 'Could not sign in. Try again.')))
      .finally(() => setBusy(false));
  }

  return (
    <Card className="space-y-4 p-4 sm:p-6">
      <TextField
        label="Your name"
        help="The same name you voted with, so the host knows who said what."
        value={name}
        autoComplete="name"
        error={error}
        onChange={(event) => {
          setName(event.target.value);
          setError(undefined);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') submit();
        }}
      />
      <Button className="w-full" loading={busy} onClick={submit}>
        Continue
      </Button>
    </Card>
  );
}

function FeedbackForm({
  guestId,
  saved,
  disabled,
}: {
  guestId: string;
  saved: Feedback | null;
  disabled: boolean;
}) {
  const [rating, setRating] = useState<Rating | null>((saved?.rating as Rating) ?? null);
  const [liked, setLiked] = useState(saved?.liked ?? '');
  const [improve, setImprove] = useState(saved?.improve ?? '');
  const [notes, setNotes] = useState(saved?.notes ?? '');
  const queryClient = useQueryClient();
  const toast = useToast();

  const save = useMutation({
    mutationFn: () => api.saveFeedback({ rating: rating!, liked, improve, notes }),
    onSuccess: (feedback) => {
      queryClient.setQueryData(queryKeys.myFeedback(guestId), { feedback });
      toast.success('Thanks! Your feedback is saved.');
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not save your feedback.')),
  });

  const counter = (text: string) => `${text.length}/${FEEDBACK_TEXT_MAX}`;

  return (
    <Card>
      <CardHeader
        title={saved ? 'Your feedback' : 'Leave feedback'}
        subtitle={saved ? 'You can change it any time while feedback is open.' : undefined}
      />
      <div className="space-y-4 p-4">
        <StarRating
          label="Overall"
          help="How much did you enjoy the evening?"
          value={rating ?? undefined}
          onChange={setRating}
          disabled={disabled}
        />
        <TextAreaField
          label="What did you like?"
          rows={3}
          maxLength={FEEDBACK_TEXT_MAX}
          counter={counter(liked)}
          value={liked}
          disabled={disabled}
          onChange={(event) => setLiked(event.target.value)}
        />
        <TextAreaField
          label="What could be better?"
          rows={3}
          maxLength={FEEDBACK_TEXT_MAX}
          counter={counter(improve)}
          value={improve}
          disabled={disabled}
          onChange={(event) => setImprove(event.target.value)}
        />
        <TextAreaField
          label="Anything else? (optional)"
          rows={2}
          maxLength={FEEDBACK_TEXT_MAX}
          counter={counter(notes)}
          value={notes}
          disabled={disabled}
          onChange={(event) => setNotes(event.target.value)}
        />
        {disabled ? null : (
          <Button
            className="w-full"
            loading={save.isPending}
            disabled={rating === null}
            onClick={() => save.mutate()}
          >
            {saved ? 'Update feedback' : 'Send feedback'}
          </Button>
        )}
      </div>
    </Card>
  );
}
