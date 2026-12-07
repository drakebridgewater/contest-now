import { isEntryInAwardScope, type Place } from '@contest/shared';
import { and, eq, ne } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import {
  awardCategories,
  awards,
  awardWinners,
  categories,
  categoryWinners,
} from '../db/schema.ts';
import { badRequest, notFound } from '../http/errors.ts';
import { getEntry } from './entries.ts';

/**
 * Puts `entryId` in the category's `place`, or clears that place when it is null.
 * An entry holds one place per category, so placing it again moves it there.
 */
export async function setCategoryWinner(
  db: Db,
  categoryId: string,
  entryId: number | null,
  place: Place = 1,
): Promise<void> {
  const category = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .then((r) => r[0]);
  if (!category) throw notFound(`Category "${categoryId}" not found`);
  if (entryId === null) {
    await db
      .delete(categoryWinners)
      .where(and(eq(categoryWinners.categoryId, categoryId), eq(categoryWinners.place, place)));
    return;
  }
  const entry = await getEntry(db, entryId);
  if (entry.categoryId !== categoryId) {
    throw badRequest(`"${entry.entryName}" is not in this category`);
  }
  await db.transaction(async (tx) => {
    await tx
      .delete(categoryWinners)
      .where(
        and(
          eq(categoryWinners.categoryId, categoryId),
          eq(categoryWinners.entryId, entryId),
          ne(categoryWinners.place, place),
        ),
      );
    await tx
      .insert(categoryWinners)
      .values({ categoryId, place, entryId })
      .onConflictDoUpdate({
        target: [categoryWinners.categoryId, categoryWinners.place],
        set: { entryId, updatedAt: new Date() },
      });
  });
}

/**
 * Puts `entryId` in the award's `place`, or clears that place when it is null.
 * An entry holds one place per award, so placing it again moves it there.
 */
export async function setAwardWinner(
  db: Db,
  awardId: string,
  entryId: number | null,
  place: Place = 1,
): Promise<void> {
  const award = await db
    .select({ id: awards.id })
    .from(awards)
    .where(eq(awards.id, awardId))
    .then((r) => r[0]);
  if (!award) throw notFound(`Award "${awardId}" not found`);
  if (entryId === null) {
    await db
      .delete(awardWinners)
      .where(and(eq(awardWinners.awardId, awardId), eq(awardWinners.place, place)));
    return;
  }
  const entry = await getEntry(db, entryId);
  const scope = await db
    .select({ categoryId: awardCategories.categoryId })
    .from(awardCategories)
    .where(eq(awardCategories.awardId, awardId));
  if (!isEntryInAwardScope({ categoryIds: scope.map((s) => s.categoryId) }, entry)) {
    throw badRequest(`"${entry.entryName}" is not eligible for this award`);
  }
  await db.transaction(async (tx) => {
    await tx
      .delete(awardWinners)
      .where(
        and(
          eq(awardWinners.awardId, awardId),
          eq(awardWinners.entryId, entryId),
          ne(awardWinners.place, place),
        ),
      );
    await tx
      .insert(awardWinners)
      .values({ awardId, place, entryId })
      .onConflictDoUpdate({
        target: [awardWinners.awardId, awardWinners.place],
        set: { entryId, updatedAt: new Date() },
      });
  });
}
