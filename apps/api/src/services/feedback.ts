import {
  summarizeFeedback,
  type AdminFeedback,
  type Feedback,
  type MyFeedback,
  type UpsertFeedbackSchema,
} from '@contest/shared';
import { desc, eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { Db } from '../db/client.ts';
import { feedback, guests } from '../db/schema.ts';
import { conflict } from '../http/errors.ts';
import { getSettings } from './contest.ts';

type Row = typeof feedback.$inferSelect;

const toFeedback = (row: Row): Feedback => ({
  rating: row.rating,
  liked: row.liked,
  improve: row.improve,
  notes: row.notes,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export async function getMyFeedback(db: Db, guestId: string): Promise<MyFeedback> {
  const [row] = await db.select().from(feedback).where(eq(feedback.guestId, guestId));
  return { feedback: row ? toFeedback(row) : null };
}

/** Saves the guest's response, replacing any earlier one. Refused while the host has feedback closed. */
export async function upsertFeedback(
  db: Db,
  guestId: string,
  input: z.output<typeof UpsertFeedbackSchema>,
  now = new Date(),
): Promise<Feedback> {
  const { feedbackOpen } = await getSettings(db);
  if (!feedbackOpen) throw conflict('Feedback is closed');
  const [row] = await db
    .insert(feedback)
    .values({ guestId, ...input, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: feedback.guestId, set: { ...input, updatedAt: now } })
    .returning();
  return toFeedback(row!);
}

/** Every response with its guest's name, newest first, and the totals. */
export async function listFeedback(db: Db): Promise<AdminFeedback> {
  const rows = await db
    .select({ row: feedback, guestName: guests.name })
    .from(feedback)
    .innerJoin(guests, eq(guests.id, feedback.guestId))
    .orderBy(desc(feedback.updatedAt), desc(feedback.id));
  return {
    summary: summarizeFeedback(rows.map(({ row }) => row.rating)),
    responses: rows.map(({ row, guestName }) => ({
      id: row.id,
      guestId: row.guestId,
      guestName,
      ...toFeedback(row),
    })),
  };
}
