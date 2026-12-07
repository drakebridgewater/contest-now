import type { AdminFeedback } from '@contest/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from './helpers.ts';

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(async () => {
  await ctx.close();
});

const setOpen = (feedbackOpen: boolean) =>
  ctx.api.put('/api/admin/settings').set(ctx.admin).send({ feedbackOpen });

const adminList = async (): Promise<AdminFeedback> => {
  const res = await ctx.api.get('/api/admin/feedback').set(ctx.admin);
  expect(res.status).toBe(200);
  return res.body as AdminFeedback;
};

describe('feedback', () => {
  it('starts closed, and the host can open it', async () => {
    const contest = await ctx.api.get('/api/contest');
    expect(contest.body.settings.feedbackOpen).toBe(false);

    const opened = await setOpen(true);
    expect(opened.status).toBe(200);
    expect(opened.body.feedbackOpen).toBe(true);
    expect((await ctx.api.get('/api/contest')).body.settings.feedbackOpen).toBe(true);
  });

  it('needs a signed-in guest', async () => {
    expect((await ctx.device().get('/api/me/feedback')).status).toBe(401);
    expect((await ctx.device().put('/api/me/feedback').send({ rating: 5 })).status).toBe(401);
  });

  it('saves one response per guest and lets them edit it', async () => {
    await setOpen(true);
    const guest = await ctx.voter('Avery Feedback');

    const empty = await guest.get('/api/me/feedback');
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual({ feedback: null });

    const first = await guest
      .put('/api/me/feedback')
      .send({ rating: 4, liked: '  The chili!  ', improve: 'More chairs' });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({
      rating: 4,
      liked: 'The chili!',
      improve: 'More chairs',
      notes: '',
    });

    const edited = await guest
      .put('/api/me/feedback')
      .send({ rating: 5, liked: 'Everything', improve: '', notes: 'Same time next year' });
    expect(edited.status).toBe(200);
    expect(edited.body.createdAt).toBe(first.body.createdAt);

    const mine = await guest.get('/api/me/feedback');
    expect(mine.body.feedback).toMatchObject({
      rating: 5,
      liked: 'Everything',
      improve: '',
      notes: 'Same time next year',
    });

    const list = await adminList();
    const avery = list.responses.filter((r) => r.guestName === 'Avery Feedback');
    expect(avery).toHaveLength(1);
    expect(avery[0]).toMatchObject({ rating: 5, notes: 'Same time next year' });
  });

  it('rejects a rating out of range or a missing one', async () => {
    await setOpen(true);
    const guest = await ctx.voter('Blake Ranges');
    expect((await guest.put('/api/me/feedback').send({ rating: 0 })).status).toBe(400);
    expect((await guest.put('/api/me/feedback').send({ rating: 6 })).status).toBe(400);
    expect((await guest.put('/api/me/feedback').send({ rating: 3.5 })).status).toBe(400);
    expect((await guest.put('/api/me/feedback').send({ liked: 'Hi' })).status).toBe(400);
    expect(
      (await guest.put('/api/me/feedback').send({ rating: 3, notes: 'x'.repeat(2001) })).status,
    ).toBe(400);
  });

  it('refuses new feedback while closed but keeps what was given', async () => {
    await setOpen(true);
    const guest = await ctx.voter('Casey Closed');
    await guest.put('/api/me/feedback').send({ rating: 2 });

    await setOpen(false);
    const refused = await guest.put('/api/me/feedback').send({ rating: 5 });
    expect(refused.status).toBe(409);
    expect(refused.body.error).toBe('Feedback is closed');

    const mine = await guest.get('/api/me/feedback');
    expect(mine.body.feedback.rating).toBe(2);
    await setOpen(true);
  });

  it('summarises every response for the host only', async () => {
    expect((await ctx.api.get('/api/admin/feedback')).status).toBe(401);

    const list = await adminList();
    const ratings = list.responses.map((r) => r.rating);
    expect(list.summary.responseCount).toBe(ratings.length);
    expect(list.summary.averageRating).toBeCloseTo(
      ratings.reduce((a, b) => a + b, 0) / ratings.length,
    );
    expect(list.summary.ratingCounts).toHaveLength(5);
    expect(list.summary.ratingCounts.reduce((a, b) => a + b, 0)).toBe(ratings.length);
    // Newest first: Casey answered last.
    expect(list.responses[0]!.guestName).toBe('Casey Closed');
  });

  it('drops a guest’s feedback when the guest is deleted', async () => {
    await setOpen(true);
    const guest = await ctx.voter('Drew Deleted');
    await guest.put('/api/me/feedback').send({ rating: 1 });
    const before = await adminList();
    const drew = before.responses.find((r) => r.guestName === 'Drew Deleted');
    expect(drew).toBeDefined();

    const removed = await ctx.api.delete(`/api/admin/guests/${drew!.guestId}`).set(ctx.admin);
    expect(removed.status).toBe(200);

    const after = await adminList();
    expect(after.responses.find((r) => r.guestName === 'Drew Deleted')).toBeUndefined();
    expect(after.summary.responseCount).toBe(before.summary.responseCount - 1);
  });
});
