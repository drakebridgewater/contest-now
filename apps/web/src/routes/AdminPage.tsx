import {
  placeLabel,
  type AdminGuest,
  type Award,
  type Category,
  type Criterion,
  type EntryResult,
  type EventSettings,
} from '@contest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, LockOpen } from 'lucide-react';
import { useState } from 'react';
import { AnnounceTab } from '../components/admin/AnnounceTab.tsx';
import { AwardsTab } from '../components/admin/AwardsTab.tsx';
import { FeedbackTab } from '../components/admin/FeedbackTab.tsx';
import { GuestsTab, RsvpSummaryCard, type GuestActions } from '../components/admin/GuestsTab.tsx';
import { listPrizes } from '../components/admin/prizes.ts';
import { ResultsTab } from '../components/admin/ResultsTab.tsx';
import { ScheduleTab } from '../components/admin/ScheduleTab.tsx';
import { SetupTab, type SetupActions } from '../components/admin/SetupTab.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Card } from '../components/ui/Card.tsx';
import { TextField } from '../components/ui/Field.tsx';
import { HelpPanel } from '../components/ui/HelpPanel.tsx';
import { useToast } from '../components/ui/Toast.tsx';
import { api, getAdminPassword, setAdminPassword } from '../lib/api.ts';
import { errorMessage } from '../lib/errorMessage.ts';
import { queryKeys } from '../lib/queries.ts';

type Tab = 'results' | 'guests' | 'announce' | 'schedule' | 'awards' | 'feedback' | 'setup';

const TABS: { id: Tab; label: string }[] = [
  { id: 'results', label: 'Results' },
  { id: 'guests', label: 'Guests' },
  { id: 'announce', label: 'Announce' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'awards', label: 'Awards' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'setup', label: 'Setup' },
];

export function AdminPage() {
  const [unlocked, setUnlocked] = useState(() => getAdminPassword() !== null);
  const [tab, setTab] = useState<Tab>('results');
  const toast = useToast();
  const queryClient = useQueryClient();

  const results = useQuery({
    queryKey: queryKeys.adminResults,
    queryFn: api.adminResults,
    enabled: unlocked,
    refetchInterval: 20_000,
  });
  const config = useQuery({
    queryKey: queryKeys.adminConfig,
    queryFn: api.adminConfig,
    enabled: unlocked,
  });
  const guests = useQuery({
    queryKey: queryKeys.adminGuests,
    queryFn: api.adminGuests,
    enabled: unlocked,
    refetchInterval: 30_000,
  });
  const announcements = useQuery({
    queryKey: queryKeys.adminAnnouncements,
    queryFn: api.adminAnnouncements,
    enabled: unlocked && tab === 'announce',
    refetchInterval: 30_000,
  });
  const feedback = useQuery({
    queryKey: queryKeys.adminFeedback,
    queryFn: api.adminFeedback,
    enabled: unlocked && tab === 'feedback',
    refetchInterval: 30_000,
  });
  const mailStatus = useQuery({
    queryKey: queryKeys.adminMailStatus,
    queryFn: api.adminMailStatus,
    enabled: unlocked,
  });

  function refreshAll() {
    void queryClient.invalidateQueries({ queryKey: queryKeys.adminResults });
    void queryClient.invalidateQueries({ queryKey: queryKeys.adminConfig });
    void queryClient.invalidateQueries({ queryKey: queryKeys.adminGuests });
    void queryClient.invalidateQueries({ queryKey: queryKeys.contest });
    void queryClient.invalidateQueries({ queryKey: queryKeys.entries });
    void queryClient.invalidateQueries({ queryKey: queryKeys.adminAnnouncements });
    void queryClient.invalidateQueries({ queryKey: queryKeys.announcements });
  }

  /** Every admin write goes through here so errors surface the same way. */
  const run = useMutation({
    mutationFn: async ({ action }: { action: () => Promise<unknown>; success?: string }) =>
      action(),
    onSuccess: (_data, variables) => {
      refreshAll();
      if (variables.success) toast.success(variables.success);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const act = (action: () => Promise<unknown>, success?: string) => run.mutate({ action, success });

  if (!unlocked) {
    return (
      <PasswordGate
        onUnlocked={() => {
          setUnlocked(true);
          refreshAll();
        }}
      />
    );
  }

  const hasRatings = (results.data?.summary.completeVoteCount ?? 0) > 0;
  const prizes = results.data ? listPrizes(results.data) : [];

  const actions: SetupActions = {
    saveSettings: (input: Partial<EventSettings>) =>
      act(() => api.updateSettings(input), 'Event details saved'),
    createCategory: (name, emoji, kind) =>
      act(() => api.createCategory({ name, emoji, kind }), `Added ${name}`),
    updateCategory: (category: Category, patch) =>
      act(() => api.updateCategory(category.id, { ...category, ...patch })),
    deleteCategory: (category: Category) =>
      act(() => api.deleteCategory(category.id), `Deleted ${category.name}`),
    createCriterion: (categoryId, name, helpText) =>
      act(() => api.createCriterion({ categoryId, name, helpText }), `Added ${name}`),
    updateCriterion: (criterion: Criterion, patch) =>
      act(() => api.updateCriterion(criterion.id, patch)),
    deleteCriterion: (criterion: Criterion) =>
      act(() => api.deleteCriterion(criterion.id), `Deleted ${criterion.name}`),
    createAward: (name, emoji, description, categoryIds) =>
      act(() => api.createAward({ name, emoji, description, categoryIds }), `Added ${name}`),
    updateAward: (award: Award, patch) =>
      act(() => api.updateAward(award.id, { ...award, ...patch })),
    deleteAward: (award: Award) => act(() => api.deleteAward(award.id), `Deleted ${award.name}`),
  };

  const categoryNames = new Map(
    (config.data?.categories ?? []).map((category) => [category.id, category.name] as const),
  );

  const guestActions: GuestActions = {
    add: (list) =>
      act(
        async () => {
          const result = await api.addGuests(list);
          if (result.skipped.length > 0) {
            toast.error(
              `Skipped ${result.skipped.length}: ${result.skipped.map((s) => s.name).join(', ')}`,
            );
          }
          return result;
        },
        `Added ${list.length === 1 ? list[0]!.name : `${list.length} guests`}`,
      ),
    inviteLink: async (guest: AdminGuest) => {
      try {
        const { url } = await api.inviteLink(guest.id);
        refreshAll();
        return url;
      } catch (error) {
        toast.error(errorMessage(error));
        throw error;
      }
    },
    sendInvites: (guestIds) =>
      act(
        async () => {
          const result = await api.sendInvites({ guestIds });
          if (result.failed.length > 0) {
            toast.error(`Could not email ${result.failed.map((f) => f.name).join(', ')}`);
          }
          return result;
        },
        `Sent ${guestIds.length === 1 ? '1 invite' : `${guestIds.length} invites`}`,
      ),
    update: (list, patch) =>
      act(
        () => Promise.all(list.map((guest) => api.updateGuest(guest.id, patch))),
        list.length === 1 ? `Updated ${list[0]!.name}` : `Updated ${list.length} guests`,
      ),
    setAccess: (list, access) =>
      act(
        async () => {
          const results = await Promise.all(
            list.map((guest) => api.setGuestAccess(guest.id, access)),
          );
          const failed = results.flatMap((result) => result?.failed ?? []);
          if (failed.length > 0) {
            toast.error(`Could not email ${failed.map((f) => f.name).join(', ')}`);
          }
          return results;
        },
        access === 'invited'
          ? list.length === 1
            ? `${list[0]!.name} is on the list`
            : `${list.length} guests are on the list`
          : list.length === 1
            ? `Declined ${list[0]!.name}`
            : `Declined ${list.length} guests`,
      ),
    remove: (list) =>
      act(
        () => Promise.all(list.map((guest) => api.deleteGuest(guest.id))),
        list.length === 1 ? `Deleted ${list[0]!.name}` : `Deleted ${list.length} guests`,
      ),
    sendEmail: (email) =>
      act(
        async () => {
          const result = await api.sendCustomEmail(email);
          if (result.failed.length > 0) {
            toast.error(`Could not email ${result.failed.map((f) => f.name).join(', ')}`);
          }
          return result;
        },
        `Email sent to ${email.guestIds.length === 1 ? '1 guest' : `${email.guestIds.length} guests`}`,
      ),
  };

  return (
    <div className="space-y-4">
      <HelpPanel id="admin" title="What you can do here">
        <ul>
          <li>
            <strong>Results</strong> ranks each category from the star ratings. Only fully rated
            entries count.
          </li>
          <li>
            <strong>Awards</strong> tallies the nominations. Pick 1st, 2nd and 3rd for each category
            and award; the list at the top of Awards is what you read out, and warns when one guest
            is picked twice.
          </li>
          <li>
            <strong>Feedback</strong> opens the after-party survey and shows what guests said about
            the evening.
          </li>
          <li>
            <strong>Guests</strong> is the guest list: who is coming, plus-ones, allergies and
            invites. Click a cell to edit it. Tick guests to send invites, email them, or change
            their RSVP or access together.
          </li>
          <li>
            <strong>Announce</strong> pops a message up on every guest&rsquo;s screen, like
            &ldquo;voting closes in 10 minutes&rdquo;. It disappears when it expires.
          </li>
          <li>
            <strong>Schedule</strong> sets when the party starts, when entries and voting open, and
            the evening&rsquo;s timeline guests see on the Event page.
          </li>
          <li>
            <strong>Setup</strong> is where you add categories, criteria, awards, allergies and the
            FAQ. Guests see changes within a minute.
          </li>
          <li>
            Hiding something keeps its data. Deleting is blocked once people have voted on it.
          </li>
        </ul>
      </HelpPanel>

      <div className="flex flex-wrap items-center gap-2">
        <div className="-mx-1 flex flex-1 gap-1 overflow-x-auto px-1" role="tablist">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`tap-target shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
                tab === id ? 'bg-brand-600 text-white' : 'bg-white text-ink border border-black/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setAdminPassword(null);
            setUnlocked(false);
            queryClient.clear();
          }}
        >
          <Lock className="size-4" aria-hidden="true" />
          Lock
        </Button>
      </div>

      {results.isError ? (
        <p className="rounded-card border border-red-200 bg-red-50 px-4 py-3 text-red-800">
          {errorMessage(results.error, 'Could not load results.')}
        </p>
      ) : null}

      {tab === 'results' && guests.data && guests.data.length > 0 ? (
        <RsvpSummaryCard guests={guests.data} categoryNames={categoryNames} />
      ) : null}

      {tab === 'results' ? (
        <ResultsTab
          results={results.data?.categories ?? []}
          onDeleteEntry={(entry: EntryResult) => {
            if (
              !confirm(`Delete “${entry.entryName}” and all of its ratings? This cannot be undone.`)
            )
              return;
            act(() => api.deleteEntry(entry.id), `Deleted ${entry.entryName}`);
          }}
          prizes={prizes}
          onSetWinner={(categoryId, entryId, place) =>
            act(
              () => api.setCategoryWinner(categoryId, entryId, place),
              `${placeLabel(place)} place ${entryId === null ? 'cleared' : 'picked'}`,
            )
          }
        />
      ) : null}

      {tab === 'awards' ? (
        <AwardsTab
          awards={results.data?.awards ?? []}
          prizes={prizes}
          onSetWinner={(awardId, entryId, place) =>
            act(
              () => api.setAwardWinner(awardId, entryId, place),
              `${placeLabel(place)} place ${entryId === null ? 'cleared' : 'picked'}`,
            )
          }
        />
      ) : null}

      {tab === 'feedback' ? (
        <FeedbackTab
          feedback={feedback.data}
          open={config.data?.settings.feedbackOpen ?? false}
          onOpenChange={(feedbackOpen) =>
            act(
              () => api.updateSettings({ feedbackOpen }),
              feedbackOpen ? 'Feedback is open' : 'Feedback is closed',
            )
          }
        />
      ) : null}

      {tab === 'guests' ? (
        <GuestsTab
          guests={guests.data ?? []}
          categoryNames={categoryNames}
          mailConfigured={mailStatus.data?.configured ?? false}
          hasPhotoAlbum={(config.data?.settings.photoShareUrl ?? '') !== ''}
          sending={run.isPending}
          actions={guestActions}
        />
      ) : null}

      {tab === 'announce' ? (
        <AnnounceTab
          announcements={announcements.data ?? []}
          sending={run.isPending}
          onSend={(input) =>
            run.mutateAsync({
              action: () => api.sendAnnouncement(input),
              success: 'Announcement sent',
            })
          }
          onExpire={(announcement) =>
            act(() => api.expireAnnouncement(announcement.id), 'Announcement ended')
          }
        />
      ) : null}

      {tab === 'schedule' ? (
        config.data ? (
          <ScheduleTab settings={config.data.settings} onSave={actions.saveSettings} />
        ) : (
          <p className="text-ink-muted">Loading schedule…</p>
        )
      ) : null}

      {tab === 'setup' ? (
        config.data ? (
          <SetupTab config={config.data} hasRatings={hasRatings} actions={actions} />
        ) : (
          <p className="text-ink-muted">Loading setup…</p>
        )
      ) : null}
    </div>
  );
}

function PasswordGate({ onUnlocked }: { onUnlocked: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>();

  const login = useMutation({
    mutationFn: (value: string) => api.adminLogin(value),
    onSuccess: (_data, value) => {
      setAdminPassword(value);
      onUnlocked();
    },
    onError: (err) => setError(errorMessage(err, 'That password did not work.')),
  });

  return (
    <Card className="mx-auto max-w-md space-y-4 p-6">
      <div className="text-center">
        <LockOpen className="mx-auto size-10 text-brand-600" aria-hidden="true" />
        <h2 className="mt-2 text-xl font-bold">Host area</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Results and contest setup. Ask the host for the password.
        </p>
      </div>
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        value={password}
        error={error}
        onChange={(event) => {
          setPassword(event.target.value);
          setError(undefined);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && password) login.mutate(password);
        }}
      />
      <Button
        className="w-full"
        loading={login.isPending}
        disabled={password.length === 0}
        onClick={() => login.mutate(password)}
      >
        Unlock
      </Button>
    </Card>
  );
}
