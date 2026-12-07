import {
  activeSorted,
  categoryTerms,
  ENTRY_DESCRIPTION_MAX,
  ENTRY_NAME_MAX,
  submissionsStatus,
  type Entry,
  type GuestName,
} from '@contest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, PartyPopper } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { PhaseNotice } from '../components/PhaseNotice.tsx';
import { AllergenPicker } from '../components/submit/AllergenPicker.tsx';
import { GuestNameField } from '../components/submit/GuestNameField.tsx';
import { PhotoPicker } from '../components/submit/PhotoPicker.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Card } from '../components/ui/Card.tsx';
import { TextAreaField, TextField } from '../components/ui/Field.tsx';
import { HelpPanel } from '../components/ui/HelpPanel.tsx';
import { useToast } from '../components/ui/Toast.tsx';
import { api } from '../lib/api.ts';
import { errorMessage } from '../lib/errorMessage.ts';
import { pageTerms } from '../lib/terms.ts';
import { queryKeys, useContest, useGuestNames, useMe } from '../lib/queries.ts';
import { useNow } from '../lib/useNow.ts';

export function SubmitPage() {
  const contest = useContest();
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();

  const [entryName, setEntryName] = useState('');
  const [description, setDescription] = useState('');
  const me = useMe();
  const guestNames = useGuestNames();
  const [contestantName, setContestantName] = useState<string | null>(null);
  const [guest, setGuest] = useState<GuestName | undefined>();
  // Signed-in guests start with their own name filled in and linked.
  const signedIn = me.data ? { id: me.data.id, name: me.data.name } : undefined;
  const name = contestantName ?? signedIn?.name ?? '';
  const linkedGuest = contestantName === null ? signedIn : guest;
  const [pickedCategoryId, setCategoryId] = useState<string | null>(null);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState<Entry | null>(null);

  const categories = activeSorted(contest.data?.categories ?? []);
  // With a single category there is nothing to choose, so the picker is skipped.
  const onlyCategory = categories.length === 1 ? categories[0] : undefined;
  const categoryId = onlyCategory?.id ?? pickedCategoryId;
  const category = categories.find((c) => c.id === categoryId);
  // Until a category is picked the form speaks for all of them.
  const page = pageTerms(categories);
  const terms = category
    ? categoryTerms(category)
    : { noun: page.noun, example: page.example, allergens: page.anyTasting };
  const settings = contest.data?.settings;
  const scheduled = settings ? submissionsStatus(settings) === 'scheduled' : false;
  const now = useNow(scheduled);
  // Null until the contest has loaded, so the form never flashes up before the countdown.
  const status = settings ? submissionsStatus(settings, now) : null;

  const mutation = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.set('entryName', entryName.trim());
      if (description.trim() !== '') form.set('description', description.trim());
      form.set('contestantName', name.trim());
      if (linkedGuest) form.set('guestId', linkedGuest.id);
      form.set('categoryId', categoryId!);
      if (terms.allergens) for (const id of allergens) form.append('allergens', id);
      form.set('photo', photo!);
      return api.createEntry(form);
    },
    onSuccess: (entry) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.entries });
      void queryClient.invalidateQueries({ queryKey: queryKeys.guestNames });
      setSubmitted(entry);
      setEntryName('');
      setDescription('');
      setAllergens([]);
      setPhoto(null);
      setErrors({});
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not submit your entry.')),
  });

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (entryName.trim().length === 0) next.entryName = 'Give your entry a name';
    if (name.trim().length === 0) next.contestantName = 'Enter your name';
    if (!categoryId) next.categoryId = 'Pick a category';
    if (!photo) next.photo = 'A photo is required';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  if (status === null) {
    return <p className="text-ink-muted">Loading…</p>;
  }

  if (submitted) {
    return (
      <div className="space-y-4">
        <Card className="p-6 text-center">
          <PartyPopper className="mx-auto size-12 text-accent-600" aria-hidden="true" />
          <h2 className="mt-3 text-2xl font-bold">“{submitted.entryName}” is in!</h2>
          <p className="mt-1 text-ink-muted">
            It is on the voting page now. Guests can vote for it as soon as they find your{' '}
            {
              categoryTerms(contest.data?.categories.find((c) => c.id === submitted.categoryId))
                .noun
            }
            .
          </p>
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            <Button onClick={() => setSubmitted(null)} variant="secondary">
              Submit another entry
            </Button>
            <Button onClick={() => void navigate('/vote')}>Go vote</Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <HelpPanel id="submit" title="How submitting works">
        <ol>
          <li>Take a photo of your {terms.noun} and give it a name.</li>
          {onlyCategory ? null : <li>Pick the category it is competing in.</li>}
          {page.anyTasting ? (
            <li>
              {page.anyShowcase ? 'For food and drink, tap' : 'Tap'} every allergen it contains so
              guests can taste safely.
            </li>
          ) : null}
        </ol>
        <p>You can submit as many entries as you like{onlyCategory ? '' : ', in any category'}.</p>
      </HelpPanel>

      <PhaseNotice
        status={status}
        opensAt={settings?.submissionsOpenAt ?? null}
        now={now}
        scheduledTitle="Entries open"
        closedText="Submissions are closed for now. Ask the host to reopen them."
      />

      {/* The form only exists while entries are open; the notice says when. */}
      {status === 'open' ? (
        <Card className="space-y-5 p-4 sm:p-6">
          <GuestNameField
            guests={guestNames.data ?? []}
            value={name}
            error={errors.contestantName}
            onChange={(next, match) => {
              setContestantName(next);
              setGuest(match);
            }}
          />

          <TextField
            label="Entry name"
            help={`Something memorable, like “${terms.example}”.`}
            value={entryName}
            onChange={(event) => setEntryName(event.target.value)}
            maxLength={ENTRY_NAME_MAX}
            counter={`${entryName.length}/${ENTRY_NAME_MAX}`}
            error={errors.entryName}
          />

          <TextAreaField
            label="Description (optional)"
            help={`Tell guests about your ${terms.noun}: the story, the recipe, what to look for. It shows on its own page.`}
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={ENTRY_DESCRIPTION_MAX}
            counter={`${description.length}/${ENTRY_DESCRIPTION_MAX}`}
          />

          {onlyCategory ? null : (
            <fieldset>
              <legend className="text-sm font-semibold">Category</legend>
              <p className="mt-0.5 text-sm text-ink-muted">
                Each category is judged on its own criteria.
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {categories.map((category) => {
                  const selected = categoryId === category.id;
                  return (
                    <button
                      key={category.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setCategoryId(category.id)}
                      className={`rounded-xl border-2 p-3 text-left transition-colors ${
                        selected
                          ? 'border-brand-600 bg-brand-50'
                          : 'border-black/10 bg-white hover:border-brand-200'
                      }`}
                    >
                      <span className="text-2xl" aria-hidden="true">
                        {category.emoji}
                      </span>
                      <span className="mt-1 block font-semibold">{category.name}</span>
                      {category.description ? (
                        <span className="block text-xs text-ink-muted">{category.description}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {errors.categoryId ? (
                <p className="mt-1 text-xs font-medium text-red-700">{errors.categoryId}</p>
              ) : null}
              {categories.length === 0 && contest.isSuccess ? (
                <p className="mt-2 text-sm text-ink-muted">
                  No categories yet. The host can add them under Results → Setup.
                </p>
              ) : null}
            </fieldset>
          )}

          {terms.allergens ? <AllergenPicker selected={allergens} onChange={setAllergens} /> : null}

          <PhotoPicker onChange={setPhoto} error={errors.photo} noun={terms.noun} />

          <Button
            size="lg"
            className="w-full"
            loading={mutation.isPending}
            onClick={() => {
              if (validate()) mutation.mutate();
            }}
          >
            <CheckCircle2 className="size-5" aria-hidden="true" />
            Submit entry
          </Button>
        </Card>
      ) : null}
    </div>
  );
}
