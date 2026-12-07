import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  PHOTO_STORED_EXTENSION,
  submissionsStatus,
  type CreateEntryFields,
  type Entry,
  type EntryDetail,
} from '@contest/shared';
import { and, asc, count, desc, eq, ne, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { categories, entries, guests, votes } from '../db/schema.ts';
import { badRequest, conflict, notFound } from '../http/errors.ts';
import { getSettings } from './contest.ts';
import { findOrCreateGuestByName } from './guests.ts';
import { toStoredPhoto } from './photos.ts';

export interface PhotoStorage {
  uploadsDir: string;
  publicPath: string;
}

export function toEntry(
  row: typeof entries.$inferSelect,
  storage: PhotoStorage,
  publicCommentCount = 0,
): Entry {
  return {
    id: row.id,
    entryName: row.entryName,
    contestantName: row.contestantName,
    categoryId: row.categoryId,
    photoUrl: `${storage.publicPath}/${row.photoPath}`,
    allergens: row.allergens,
    description: row.description,
    publicCommentCount,
    createdAt: row.createdAt.toISOString(),
  };
}

/** A comment everyone may read: the voter ticked "show to everyone" and wrote something. */
const isPublicComment = and(eq(votes.commentPublic, true), ne(sql`trim(${votes.comment})`, ''));

export async function listEntries(db: Db, storage: PhotoStorage): Promise<Entry[]> {
  const [rows, counts] = await Promise.all([
    db.select().from(entries).orderBy(desc(entries.createdAt), desc(entries.id)),
    db
      .select({ entryId: votes.entryId, count: count() })
      .from(votes)
      .where(isPublicComment)
      .groupBy(votes.entryId),
  ]);
  const countOf = new Map(counts.map((c) => [c.entryId, c.count] as const));
  return rows.map((row) => toEntry(row, storage, countOf.get(row.id) ?? 0));
}

/** One entry with the comments its voters chose to show everyone, oldest first. */
export async function getEntryDetail(
  db: Db,
  id: number,
  storage: PhotoStorage,
): Promise<EntryDetail> {
  const row = await getEntry(db, id);
  const comments = await db
    .select({ voterName: guests.name, comment: votes.comment, updatedAt: votes.updatedAt })
    .from(votes)
    .innerJoin(guests, eq(guests.id, votes.guestId))
    .where(and(eq(votes.entryId, id), isPublicComment))
    .orderBy(asc(votes.updatedAt), asc(votes.id));
  return {
    ...toEntry(row, storage, comments.length),
    comments: comments.map((c) => ({
      voterName: c.voterName,
      comment: c.comment.trim(),
      updatedAt: c.updatedAt.toISOString(),
    })),
  };
}

export async function getEntry(db: Db, id: number): Promise<typeof entries.$inferSelect> {
  const row = await db
    .select()
    .from(entries)
    .where(eq(entries.id, id))
    .then((r) => r[0]);
  if (!row) throw notFound(`Entry ${id} not found`);
  return row;
}

/**
 * Converts an upload of any supported format to the stored one and writes it
 * under uploadsDir. Conversion happens fully in memory first, so a file that
 * turns out to be unreadable never leaves a stray half-written photo behind.
 */
export async function storePhoto(buffer: Buffer, storage: PhotoStorage): Promise<string> {
  const stored = await toStoredPhoto(buffer);
  const fileName = `${Date.now()}-${randomUUID().slice(0, 8)}.${PHOTO_STORED_EXTENSION}`;
  await fs.mkdir(storage.uploadsDir, { recursive: true });
  await fs.writeFile(path.join(storage.uploadsDir, fileName), stored);
  return fileName;
}

export async function createEntry(
  db: Db,
  fields: CreateEntryFields,
  photo: Buffer,
  storage: PhotoStorage,
): Promise<Entry> {
  const settings = await getSettings(db);
  const status = submissionsStatus(settings);
  if (status === 'closed') throw conflict('Submissions are closed');
  if (status === 'scheduled') {
    throw conflict('Submissions have not opened yet', { opensAt: settings.submissionsOpenAt });
  }
  const category = await db
    .select()
    .from(categories)
    .where(eq(categories.id, fields.categoryId))
    .then((r) => r[0]);
  if (!category || !category.isActive) throw badRequest(`Unknown category "${fields.categoryId}"`);

  // The name field autocompletes from the guest list. Picking a guest files the
  // entry under them without signing anyone in; a name nobody has used yet
  // becomes a new guest, so the host sees every cook on the guest list.
  const guest = fields.guestId
    ? await db
        .select({ id: guests.id, name: guests.name })
        .from(guests)
        .where(eq(guests.id, fields.guestId))
        .then((r) => r[0])
    : await findOrCreateGuestByName(db, fields.contestantName);
  if (!guest) throw badRequest('That guest is no longer on the list. Type your name again.');

  const photoPath = await storePhoto(photo, storage);
  try {
    const row = await db
      .insert(entries)
      .values({
        entryName: fields.entryName,
        contestantName: fields.guestId ? guest.name : fields.contestantName,
        categoryId: fields.categoryId,
        // Nobody eats a costume: a showcase entry never carries allergen warnings.
        allergens: category.kind === 'showcase' ? [] : fields.allergens,
        description: fields.description,
        guestId: guest.id,
        photoPath,
      })
      .returning()
      .then((r) => r[0]!);
    return toEntry(row, storage);
  } catch (error) {
    await fs.rm(path.join(storage.uploadsDir, photoPath), { force: true });
    throw error;
  }
}

export async function deleteEntry(db: Db, id: number, storage: PhotoStorage): Promise<void> {
  const row = await getEntry(db, id);
  await db.delete(entries).where(eq(entries.id, id));
  await fs.rm(path.join(storage.uploadsDir, row.photoPath), { force: true });
}
