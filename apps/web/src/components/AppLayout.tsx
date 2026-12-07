import {
  Camera,
  ClipboardList,
  Images,
  MessageSquareHeart,
  PartyPopper,
  Trophy,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useContest } from '../lib/queries.ts';
import { AnnouncementModal } from './AnnouncementModal.tsx';

const TABS: {
  to: string;
  label: string;
  shortLabel?: string;
  Icon: typeof Trophy;
  feedbackOnly?: boolean;
}[] = [
  // Details, RSVP and FAQ in one: guests read about the party before answering.
  { to: '/event', label: 'Event', Icon: PartyPopper },
  { to: '/submit', label: 'Submit', Icon: Camera },
  { to: '/vote', label: 'Vote', Icon: ClipboardList },
  // Only while the host is collecting it, so the phone tab bar stays at four during the party.
  { to: '/feedback', label: 'Feedback', Icon: MessageSquareHeart, feedbackOnly: true },
  // Two lines on the phone tab bar, so it stays as narrow as its neighbours.
  { to: '/admin', label: 'Manage Event', shortLabel: 'Manage\nEvent', Icon: Trophy },
];

export function AppLayout() {
  const contest = useContest();
  const settings = contest.data?.settings;
  const header = useHeaderHeightVar();
  const tabs = TABS.filter((tab) => !tab.feedbackOnly || settings?.feedbackOpen);

  return (
    <div className="min-h-dvh">
      <header
        ref={header}
        className="sticky top-0 z-30 bg-gradient-to-r from-brand-700 to-accent-700 text-white shadow-md"
      >
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h1
              className="truncate text-xl font-bold"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {settings?.eventName ?? 'Contest'}
            </h1>
            {settings?.tagline ? (
              <p className="truncate text-sm text-white/80">{settings.tagline}</p>
            ) : null}
          </div>

          <nav className="hidden gap-1 sm:flex" aria-label="Main">
            {tabs.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `tap-target inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
                    isActive ? 'bg-white text-brand-700' : 'text-white/90 hover:bg-white/15'
                  }`
                }
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
            {settings?.photoShareUrl ? (
              <a
                href={settings.photoShareUrl}
                target="_blank"
                rel="noreferrer"
                className="tap-target inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-white/90 hover:bg-white/15"
              >
                <Images className="size-4" aria-hidden="true" />
                Photos
              </a>
            ) : null}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-4 pb-28 sm:pb-10">
        {contest.isError ? (
          <p className="rounded-card border border-red-200 bg-red-50 px-4 py-3 text-red-800">
            Could not load the contest. Check that the server is running, then pull to refresh.
          </p>
        ) : null}
        <Outlet />
        {settings?.photoShareUrl ? (
          <a
            href={settings.photoShareUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-8 flex items-center justify-center gap-2 text-sm font-semibold text-accent-700 underline sm:hidden"
          >
            <Images className="size-4" aria-hidden="true" />
            Party photo album
          </a>
        ) : null}
      </main>

      {/* Bottom tab bar: thumb-reachable navigation on phones. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-black/10 bg-surface/95 backdrop-blur sm:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <ul className="mx-auto flex max-w-lg">
          {tabs.map(({ to, label, shortLabel, Icon }) => (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 py-2 text-center text-xs leading-tight font-semibold ${
                    isActive ? 'text-brand-700' : 'text-ink-muted'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={isActive ? 'size-6' : 'size-6 opacity-70'}
                      aria-hidden="true"
                    />
                    <span className="whitespace-pre-line">{shortLabel ?? label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <AnnouncementModal />
    </div>
  );
}

/**
 * Publishes the sticky header's height as --header-h, so things that stick
 * beneath it (the Event page's section chips) sit flush whatever the tagline does.
 */
function useHeaderHeightVar() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() =>
      root.style.setProperty('--header-h', `${el.offsetHeight}px`),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return ref;
}
