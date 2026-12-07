import type {
  ContestConfig,
  GuestProfile,
  RequestLinkResult,
  RsvpSummary,
  SessionGuest,
  UpdateProfile,
} from '@contest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/ui/Toast.tsx';
import type * as ApiModule from '../lib/api.ts';
import { EventPage, ToEvent } from './EventPage.tsx';

const contest: ContestConfig = {
  settings: {
    eventName: 'Party',
    tagline: '',
    photoShareUrl: '',
    location: '',
    startsAt: null,
    faqs: [],
    schedule: [],
    knownAllergies: [],
    votingOpen: true,
    votingOpensAt: null,
    submissionsOpen: true,
    submissionsOpenAt: null,
    feedbackOpen: false,
  },
  categories: [
    {
      id: 'dessert',
      name: 'Desserts',
      emoji: '🍰',
      description: 'Sweet bites and baked goods',
      kind: 'tasting',
      noun: '',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: 'cocktail',
      name: 'Cocktails',
      emoji: '🍹',
      description: '',
      kind: 'tasting',
      noun: '',
      sortOrder: 2,
      isActive: true,
    },
  ],
  criteria: [],
  awards: [],
};

const summary: RsvpSummary = {
  yes: 3,
  maybe: 0,
  no: 0,
  pending: 0,
  plusOnes: 0,
  headcount: 3,
  preregistered: { dessert: 3 },
  allergies: [],
};

let me: SessionGuest | null;
let profile: GuestProfile;
const requestLink =
  vi.fn<(email: string, name?: string, requestAccess?: boolean) => Promise<RequestLinkResult>>();
const inviteSignIn = vi.fn<(token: string) => Promise<{ guestId: string }>>();
const updateProfile = vi.fn<(input: UpdateProfile) => Promise<GuestProfile>>();

vi.mock('../lib/api.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof ApiModule>();
  return {
    ...actual,
    api: {
      me: () => Promise.resolve(me),
      getContest: () => Promise.resolve(contest),
      rsvpSummary: () => Promise.resolve(summary),
      getProfile: () => Promise.resolve(profile),
      requestLink: (email: string, name?: string, requestAccess?: boolean) =>
        requestLink(email, name, requestAccess),
      inviteSignIn: (token: string) => inviteSignIn(token),
      updateProfile: (input: UpdateProfile) => updateProfile(input),
      signOut: () => Promise.resolve({}),
    },
  };
});

/** Shows the current query string, so tests can see what a refresh would reload. */
function LocationProbe() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function renderPage(url = '/event') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/event" element={<EventPage />} />
            <Route path="/register" element={<ToEvent />} />
          </Routes>
          <LocationProbe />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  me = null;
  profile = {
    id: 'g1',
    name: 'Nora Park',
    email: 'nora@example.com',
    phone: '',
    rsvpStatus: 'pending',
    plusOneFirstName: '',
    plusOneLastName: '',
    allergies: [],
    preregistrations: ['dessert'],
  };
  requestLink.mockReset().mockResolvedValue({ sent: true });
  inviteSignIn.mockReset();
  updateProfile
    .mockReset()
    .mockImplementation((input) => Promise.resolve({ ...profile, ...input } as GuestProfile));
});

describe('Event page RSVP', () => {
  it('emails a sign-in link when signed out', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(await screen.findByLabelText('Your name'), 'Nora Park');
    await user.type(screen.getByLabelText('Email'), 'nora@example.com');
    await user.click(screen.getByRole('button', { name: /Email me a link/ }));
    expect(requestLink).toHaveBeenCalledWith('nora@example.com', 'Nora Park', false);
    expect(await screen.findByText('Check your inbox')).toBeInTheDocument();
  });

  it('tells someone not on the list, and lets them ask the host to add them', async () => {
    const { ApiRequestError } = await vi.importActual<typeof ApiModule>('../lib/api.ts');
    requestLink.mockImplementation((_email, _name, requestAccess) =>
      requestAccess
        ? Promise.resolve({ requested: true })
        : Promise.reject(
            new ApiRequestError(403, 'You’re not on the guest list yet.', {
              notInvited: true,
              canRequest: true,
            }),
          ),
    );
    const user = userEvent.setup();
    renderPage();
    await user.type(await screen.findByLabelText('Your name'), 'Sam Stranger');
    await user.type(screen.getByLabelText('Email'), 'sam@example.com');
    await user.click(screen.getByRole('button', { name: /Email me a link/ }));
    expect(await screen.findByText('You’re not on the guest list yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ask the host to add me' }));
    expect(requestLink).toHaveBeenLastCalledWith('sam@example.com', 'Sam Stranger', true);
    expect(await screen.findByText('Request sent')).toBeInTheDocument();
  });

  it('does not offer to ask again once someone has asked', async () => {
    const { ApiRequestError } = await vi.importActual<typeof ApiModule>('../lib/api.ts');
    requestLink.mockRejectedValue(
      new ApiRequestError(403, 'You’ve asked to join.', {
        notInvited: true,
        canRequest: false,
        alreadyRequested: true,
      }),
    );
    const user = userEvent.setup();
    renderPage();
    await user.type(await screen.findByLabelText('Your name'), 'Sam Stranger');
    await user.type(screen.getByLabelText('Email'), 'sam@example.com');
    await user.click(screen.getByRole('button', { name: /Email me a link/ }));
    expect(await screen.findByText('You’ve already asked to join')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Ask the host to add me' }),
    ).not.toBeInTheDocument();
  });

  it('trades an invite link for a session, even from an old /register link', async () => {
    inviteSignIn.mockImplementation(() => {
      me = { id: 'g1', name: 'Nora Park', scope: 'full', allergies: [] };
      return Promise.resolve({ guestId: 'g1' });
    });
    renderPage('/register?invite=tok-123');
    expect(await screen.findByText('Hi, Nora!')).toBeInTheDocument();
    expect(inviteSignIn).toHaveBeenCalledWith('tok-123');
  });

  it('shows a spent sign-in link once and drops it from the address', async () => {
    renderPage('/event?error=INVALID_TOKEN');
    expect(
      await screen.findByText(/sign-in link has expired or was already used/),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('search')).toBeEmptyDOMElement());
  });

  it('skips the spent-link warning when this device is already signed in', async () => {
    me = { id: 'g1', name: 'Nora Park', scope: 'full', allergies: [] };
    renderPage('/event?error=INVALID_TOKEN');
    expect(await screen.findByText('Hi, Nora!')).toBeInTheDocument();
    expect(screen.queryByText(/sign-in link has expired/)).not.toBeInTheDocument();
  });

  it('a vote-only session still needs the email link to open the RSVP', async () => {
    me = { id: 'g1', name: 'Nora Park', scope: 'vote', allergies: [] };
    renderPage();
    expect(await screen.findByText(/signed in to vote as/)).toBeInTheDocument();
    expect(screen.getByLabelText('Your name')).toHaveValue('Nora Park');
  });

  describe('signed in', () => {
    beforeEach(() => {
      me = { id: 'g1', name: 'Nora Park', scope: 'full', allergies: [] };
    });

    it('shows how many others might enter each category, not counting you', async () => {
      renderPage();
      await screen.findByText('Hi, Nora!');
      await waitFor(() =>
        expect(screen.getByText('2 others are planning this')).toBeInTheDocument(),
      );
      expect(screen.getByText('Nobody else yet — be the first!')).toBeInTheDocument();
    });

    it('explains the contests next to the boxes and links to the rules', async () => {
      renderPage();
      await screen.findByText('Hi, Nora!');
      expect(await screen.findByText('Contests you plan to enter')).toBeInTheDocument();
      // Once in the checkbox row, once in the competitions card further down.
      expect(screen.getAllByText('Sweet bites and baked goods')).toHaveLength(2);
      expect(
        screen.getByRole('link', { name: 'See the categories, awards and rules below.' }),
      ).toHaveAttribute('href', '#contest');
    });

    it('saves the RSVP with a plus-one, allergies and pre-registrations', async () => {
      const user = userEvent.setup();
      renderPage();
      await screen.findByText('Hi, Nora!');
      await user.click(screen.getByRole('button', { name: /Coming/ }));
      await user.click(screen.getByLabelText(/bringing a plus-one/));
      await user.type(screen.getByLabelText('First name'), 'Ike');
      await user.type(screen.getByLabelText('Last name'), 'Park');
      await user.click(screen.getAllByRole('button', { name: 'Be specific' })[0]!);
      await user.click(screen.getByRole('button', { name: /Peanuts/ }));
      await user.click(screen.getByRole('checkbox', { name: /Cocktails/ }));
      await user.click(screen.getByRole('button', { name: 'Save my RSVP' }));
      await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1));
      expect(updateProfile).toHaveBeenCalledWith({
        name: 'Nora Park',
        rsvpStatus: 'yes',
        plusOneFirstName: 'Ike',
        plusOneLastName: 'Park',
        phone: '',
        allergies: ['peanuts'],
        preregistrations: ['dessert', 'cocktail'],
      });
    });

    it('insists on an answer and on both halves of the plus-one name', async () => {
      const user = userEvent.setup();
      renderPage();
      await screen.findByText('Hi, Nora!');
      await user.click(screen.getByLabelText(/bringing a plus-one/));
      await user.type(screen.getByLabelText('First name'), 'Ike');
      await user.click(screen.getByRole('button', { name: 'Save my RSVP' }));
      expect(screen.getByText('Let us know if you can make it')).toBeInTheDocument();
      expect(screen.getByText('Give your plus-one a first and last name')).toBeInTheDocument();
      expect(updateProfile).not.toHaveBeenCalled();
    });
  });
});
