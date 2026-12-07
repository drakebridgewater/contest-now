import type { ContestResults } from '@contest/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestContext, submitEntry, type TestContext } from './helpers.ts';

let ctx: TestContext;
let pie: number;
let cake: number;
let fudge: number;
let ids: [number, number, number];

async function vote(
  voter: string,
  entryId: number,
  ratings: [number, number, number] | [number],
  comment?: string,
) {
  const scores: Record<string, number> = {};
  ratings.forEach((r, i) => {
    scores[String(ids[i])] = r;
  });
  const res = await (await ctx.voter(voter)).put(`/api/votes/${entryId}`).send({ scores, comment });
  expect(res.status).toBe(200);
}

beforeAll(async () => {
  ctx = await createTestContext();
  pie = (await submitEntry(ctx, { entryName: 'Pie', categoryId: 'dessert' })).body.id;
  cake = (await submitEntry(ctx, { entryName: 'Cake', categoryId: 'dessert' })).body.id;
  fudge = (await submitEntry(ctx, { entryName: 'Fudge', categoryId: 'dessert' })).body.id;
  const config = await ctx.api.get('/api/contest');
  ids = config.body.criteria
    .filter((c: { categoryId: string }) => c.categoryId === 'dessert')
    .map((c: { id: number }) => c.id);

  await vote('Ann Lee', pie, [5, 5, 5], 'Best pie: ever');
  await vote('ben', pie, [3, 3, 3]);
  await vote('ann lee', cake, [4, 4, 4]);
  await vote('ben', cake, [4, 4, 4]);
  await vote('cal', cake, [4]); // partial, must not count
  await vote('ANN LEE', fudge, [4, 4, 4]);

  await (
    await ctx.voter('ann lee')
  )
    .put('/api/award-ballots/best-presented')
    .send({ entryId: pie });
  await (await ctx.voter('ben')).put('/api/award-ballots/best-presented').send({ entryId: cake });
});
afterAll(async () => {
  await ctx.close();
});

describe('GET /api/admin/results', () => {
  it('ranks entries on complete votes only, with ties and comments', async () => {
    const res = await ctx.api.get('/api/admin/results').set(ctx.admin);
    expect(res.status).toBe(200);
    const results = res.body as ContestResults;
    const dessert = results.categories.find((c) => c.category.id === 'dessert')!;
    const byName = Object.fromEntries(dessert.entries.map((e) => [e.entryName, e]));

    expect(byName.Pie?.overall).toBe(4);
    expect(byName.Pie?.voteCount).toBe(2);
    expect(byName.Cake?.overall).toBe(4);
    expect(byName.Cake?.voteCount).toBe(2);
    expect(byName.Cake?.partialVoteCount).toBe(1);
    expect(byName.Fudge?.overall).toBe(4);
    expect(byName.Fudge?.voteCount).toBe(1);

    // Pie and Cake tie on overall and vote count -> shared rank 1; Fudge is rank 3.
    expect(byName.Pie?.rank).toBe(1);
    expect(byName.Cake?.rank).toBe(1);
    expect(byName.Fudge?.rank).toBe(3);
    // The guest's name as first typed, however they typed it later.
    expect(byName.Pie?.comments).toEqual([
      { voterName: 'Ann Lee', comment: 'Best pie: ever', isPublic: false },
    ]);
    // Rating an entry marks it tasted, so every rater shows up as a taster.
    expect(byName.Pie?.tastedCount).toBe(2);
    expect(byName.Pie?.tasters).toEqual(['Ann Lee', 'ben']);
    expect(byName.Cake?.tastedCount).toBe(3); // includes cal's partial rating
    expect(byName.Pie?.criteria[0]?.distribution).toEqual({ 1: 0, 2: 0, 3: 1, 4: 0, 5: 1 });

    const award = results.awards.find((a) => a.award.id === 'best-presented')!;
    expect(award.totalBallots).toBe(2);
    expect(award.winnerEntryIds.sort()).toEqual([pie, cake].sort());
    expect(award.tally.map((t) => t.count)).toEqual([1, 1]);

    expect(results.summary).toEqual({
      voterCount: 3,
      entryCount: 3,
      completeVoteCount: 5,
      tastedCount: 6,
      ballotCount: 2,
    });
  });

  it('deactivating a criterion makes partial votes complete', async () => {
    const [, , third] = ids;
    const res = await ctx.api
      .put(`/api/admin/criteria/${third}`)
      .set(ctx.admin)
      .send({ isActive: false });
    expect(res.status).toBe(200);
    // cal rated only the first criterion; still incomplete (2 active remain)
    let results = (await ctx.api.get('/api/admin/results').set(ctx.admin)).body as ContestResults;
    let cakeRow = results.categories[2]!.entries.find((e) => e.entryName === 'Cake')!;
    expect(cakeRow.partialVoteCount).toBe(1);

    const [, second] = ids;
    await ctx.api.put(`/api/admin/criteria/${second}`).set(ctx.admin).send({ isActive: false });
    results = (await ctx.api.get('/api/admin/results').set(ctx.admin)).body as ContestResults;
    cakeRow = results.categories[2]!.entries.find((e) => e.entryName === 'Cake')!;
    expect(cakeRow.voteCount).toBe(3);
    expect(cakeRow.partialVoteCount).toBe(0);
  });

  it('blocks deleting a criterion that has ratings', async () => {
    const res = await ctx.api.delete(`/api/admin/criteria/${ids[0]}`).set(ctx.admin);
    expect(res.status).toBe(409);
  });
});

describe('host-picked winners', () => {
  const results = async () =>
    (await ctx.api.get('/api/admin/results').set(ctx.admin)).body as ContestResults;

  it('starts with no picks', async () => {
    const r = await results();
    expect(r.categories.every((c) => c.placements.length === 0)).toBe(true);
    expect(r.awards.every((a) => a.placements.length === 0)).toBe(true);
  });

  it('records a category pick that need not be the top score, and replaces it', async () => {
    let res = await ctx.api
      .put('/api/admin/categories/dessert/winner')
      .set(ctx.admin)
      .send({ entryId: fudge });
    expect(res.status).toBe(204);
    expect(
      (await results()).categories.find((c) => c.category.id === 'dessert')!.placements,
    ).toEqual([{ place: 1, entryId: fudge }]);

    res = await ctx.api
      .put('/api/admin/categories/dessert/winner')
      .set(ctx.admin)
      .send({ entryId: cake });
    expect(res.status).toBe(204);
    expect(
      (await results()).categories.find((c) => c.category.id === 'dessert')!.placements,
    ).toEqual([{ place: 1, entryId: cake }]);
  });

  it('keeps 1st, 2nd and 3rd apart, and moves an entry that is placed again', async () => {
    const put = (entryId: number | null, place: number) =>
      ctx.api.put('/api/admin/categories/dessert/winner').set(ctx.admin).send({ entryId, place });
    const placements = async () =>
      (await results()).categories.find((c) => c.category.id === 'dessert')!.placements;

    expect((await put(cake, 1)).status).toBe(204);
    expect((await put(fudge, 2)).status).toBe(204);
    expect(await placements()).toEqual([
      { place: 1, entryId: cake },
      { place: 2, entryId: fudge },
    ]);

    // Placing fudge again moves it rather than giving it two places.
    expect((await put(fudge, 3)).status).toBe(204);
    expect(await placements()).toEqual([
      { place: 1, entryId: cake },
      { place: 3, entryId: fudge },
    ]);

    expect((await put(null, 1)).status).toBe(204);
    expect(await placements()).toEqual([{ place: 3, entryId: fudge }]);
    expect((await put(cake, 4)).status).toBe(400);
    await put(null, 3);
  });

  it('refuses an entry from another category', async () => {
    const res = await ctx.api
      .put('/api/admin/categories/appetizer/winner')
      .set(ctx.admin)
      .send({ entryId: pie });
    expect(res.status).toBe(400);
  });

  it('records and clears an award pick', async () => {
    let res = await ctx.api
      .put('/api/admin/awards/best-presented/winner')
      .set(ctx.admin)
      .send({ entryId: cake });
    expect(res.status).toBe(204);
    expect(
      (await results()).awards.find((a) => a.award.id === 'best-presented')!.placements,
    ).toEqual([{ place: 1, entryId: cake }]);

    res = await ctx.api
      .put('/api/admin/awards/best-presented/winner')
      .set(ctx.admin)
      .send({ entryId: pie, place: 2 });
    expect(res.status).toBe(204);
    expect(
      (await results()).awards.find((a) => a.award.id === 'best-presented')!.placements,
    ).toEqual([
      { place: 1, entryId: cake },
      { place: 2, entryId: pie },
    ]);

    res = await ctx.api
      .put('/api/admin/awards/best-presented/winner')
      .set(ctx.admin)
      .send({ entryId: null });
    expect(res.status).toBe(204);
    expect(
      (await results()).awards.find((a) => a.award.id === 'best-presented')!.placements,
    ).toEqual([{ place: 2, entryId: pie }]);
  });

  it('404s for an unknown prize or entry, and needs the admin password', async () => {
    expect(
      (await ctx.api.put('/api/admin/awards/nope/winner').set(ctx.admin).send({ entryId: pie }))
        .status,
    ).toBe(404);
    expect(
      (
        await ctx.api
          .put('/api/admin/awards/best-presented/winner')
          .set(ctx.admin)
          .send({ entryId: 99999 })
      ).status,
    ).toBe(404);
    expect(
      (await ctx.api.put('/api/admin/awards/best-presented/winner').send({ entryId: pie })).status,
    ).toBe(401);
  });

  it('drops the pick when its entry is deleted', async () => {
    const extra = (await submitEntry(ctx, { entryName: 'Tart', categoryId: 'appetizer' })).body
      .id as number;
    await ctx.api
      .put('/api/admin/categories/appetizer/winner')
      .set(ctx.admin)
      .send({ entryId: extra });
    expect((await ctx.api.delete(`/api/admin/entries/${extra}`).set(ctx.admin)).status).toBe(204);
    expect(
      (await results()).categories.find((c) => c.category.id === 'appetizer')!.placements,
    ).toEqual([]);
  });
});
