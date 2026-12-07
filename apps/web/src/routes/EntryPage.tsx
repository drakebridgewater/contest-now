import {
  activeCriteriaFor,
  categoryTerms,
  scoreKey,
  votingStatus,
  type Rating,
} from '@contest/shared';
import { ArrowLeft, MessageCircle, Square, SquareCheck } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { AllergenBadges } from '../components/AllergenBadges.tsx';
import { Card } from '../components/ui/Card.tsx';
import { useToast } from '../components/ui/Toast.tsx';
import { CommentField } from '../components/vote/CommentField.tsx';
import { StarRating } from '../components/vote/StarRating.tsx';
import { errorMessage } from '../lib/errorMessage.ts';
import { useContest, useEntry } from '../lib/queries.ts';
import { useDebouncedCallback } from '../lib/useDebouncedCallback.ts';
import { useVoterSession } from '../lib/useVoterSession.ts';

/**
 * One entry on its own page: the full description, the voter's own stars and
 * comment, and every comment its voters chose to share.
 */
export function EntryPage() {
  const id = Number(useParams().id);
  const valid = Number.isInteger(id) && id > 0;
  const entryQuery = useEntry(valid ? id : 0);
  const contest = useContest();
  const session = useVoterSession();
  const toast = useToast();

  const saveComment = useDebouncedCallback((comment: string) => {
    session.setComment(id, comment).catch((error: unknown) => {
      toast.error(errorMessage(error, 'Could not save your comment.'));
    });
  }, 700);

  const back = (
    <Link
      to="/vote"
      className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      All entries
    </Link>
  );

  if (!valid || entryQuery.isError) {
    return (
      <div className="space-y-4">
        {back}
        <Card className="p-8 text-center">
          <p className="text-lg font-semibold">That entry isn’t here</p>
          <p className="mt-1 text-ink-muted">It may have been removed by the host.</p>
        </Card>
      </div>
    );
  }
  const entry = entryQuery.data;
  if (!entry || !contest.data) return <p className="text-ink-muted">Loading…</p>;

  const category = contest.data.categories.find((c) => c.id === entry.categoryId);
  const terms = categoryTerms(category);
  const criteria = activeCriteriaFor(contest.data.criteria, entry.categoryId);
  const votingOpen = votingStatus(contest.data.settings) === 'open';
  const vote = session.state.votes[String(entry.id)];
  const tasted = vote?.tasted ?? false;
  const MarkIcon = tasted ? SquareCheck : Square;
  const canVote = votingOpen && session.voterName !== null && session.isReady;

  return (
    <div className="space-y-4">
      {back}

      <Card className="overflow-hidden">
        <img
          src={entry.photoUrl}
          alt={entry.entryName}
          className="max-h-[70vh] w-full bg-black/5 object-contain"
        />
        <div className="space-y-3 p-4">
          <div>
            {category ? (
              <p className="text-sm font-semibold text-ink-muted">
                <span aria-hidden="true">{category.emoji}</span> {category.name}
              </p>
            ) : null}
            <h1 className="text-2xl leading-tight font-bold">{entry.entryName}</h1>
            <p className="text-ink-muted">by {entry.contestantName}</p>
          </div>
          {terms.allergens ? <AllergenBadges ids={entry.allergens} /> : null}
          {entry.description !== '' ? (
            <p className="whitespace-pre-line">{entry.description}</p>
          ) : null}
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="text-lg font-bold">Your vote</h2>
        {!votingOpen ? (
          <p className="text-ink-muted">Voting is closed.</p>
        ) : session.voterName === null ? (
          <p className="text-ink-muted">
            <Link to="/vote" className="font-semibold text-brand-700 hover:underline">
              Enter your name on the vote page
            </Link>{' '}
            to rate this {terms.noun} and leave a comment.
          </p>
        ) : !session.isReady ? (
          <p className="text-ink-muted">Loading your vote…</p>
        ) : null}
        {canVote ? (
          <>
            <button
              type="button"
              aria-pressed={tasted}
              onClick={() => {
                session.setTasted(entry.id, !tasted).catch((error: unknown) => {
                  toast.error(errorMessage(error, 'Could not save that.'));
                });
              }}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold ${
                tasted
                  ? 'border-accent-500/40 bg-accent-100 text-accent-700'
                  : 'border-black/10 bg-surface-muted text-ink-muted'
              }`}
            >
              <MarkIcon className="size-4" aria-hidden="true" />
              {terms.mark}
            </button>
            {criteria.map((criterion) => (
              <StarRating
                key={criterion.id}
                label={criterion.name}
                help={criterion.helpText}
                value={vote?.scores[scoreKey(criterion.id)] as Rating | undefined}
                onChange={(rating) => {
                  session.setScore(entry.id, criterion.id, rating).catch((error: unknown) => {
                    toast.error(errorMessage(error, 'Could not save that rating.'));
                  });
                }}
              />
            ))}
            <CommentField
              entryName={entry.entryName}
              value={vote?.comment ?? ''}
              isPublic={vote?.commentPublic ?? false}
              startOpen
              onChange={(comment) => saveComment.call(comment)}
              onFlush={saveComment.flush}
              onPublicChange={(isPublic) => {
                session.setCommentPublic(entry.id, isPublic).catch((error: unknown) => {
                  toast.error(errorMessage(error, 'Could not save that.'));
                });
              }}
            />
          </>
        ) : null}
      </Card>

      <Card className="p-4">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <MessageCircle className="size-5" aria-hidden="true" />
          Comments
          <span className="text-sm font-normal text-ink-muted">{entry.comments.length}</span>
        </h2>
        {entry.comments.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">
            No shared comments yet. Tick “Show to everyone” under yours to add it here.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {entry.comments.map((comment) => (
              <li
                key={`${comment.voterName}-${comment.updatedAt}`}
                className="rounded-lg bg-surface-muted p-3"
              >
                <p className="text-sm font-semibold text-brand-700">{comment.voterName}</p>
                <p className="whitespace-pre-line">{comment.comment}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
