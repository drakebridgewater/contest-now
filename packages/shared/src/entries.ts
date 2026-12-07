import { z } from 'zod';
import { AllergenOrDietaryId } from './allergens.ts';
import { Slug } from './slug.ts';

export const ENTRY_NAME_MAX = 120;
export const CONTESTANT_NAME_MAX = 80;
export const ENTRY_DESCRIPTION_MAX = 2000;

export const EntrySchema = z.object({
  id: z.number().int().positive(),
  entryName: z.string().min(1).max(ENTRY_NAME_MAX),
  contestantName: z.string().min(1).max(CONTESTANT_NAME_MAX),
  categoryId: Slug,
  /** Absolute or root-relative URL of the photo. Always a WebP; see `photos.ts`. */
  photoUrl: z.string(),
  allergens: z.array(z.string()),
  /** The contestant's own words about it: recipe, story, what to look for. */
  description: z.string(),
  /** Comments voters chose to show to everyone. */
  publicCommentCount: z.number().int().nonnegative(),
  createdAt: z.string(),
});
export type Entry = z.infer<typeof EntrySchema>;

export const PublicCommentSchema = z.object({
  voterName: z.string(),
  comment: z.string(),
  updatedAt: z.string(),
});
export type PublicComment = z.infer<typeof PublicCommentSchema>;

/** One entry with everything its own page shows. */
export const EntryDetailSchema = EntrySchema.extend({
  comments: z.array(PublicCommentSchema),
});
export type EntryDetail = z.infer<typeof EntryDetailSchema>;

/** Text fields of the multipart submit request; the photo travels as a file part named "photo". */
export const CreateEntryFieldsSchema = z.object({
  entryName: z.string().trim().min(1, 'Give your entry a name').max(ENTRY_NAME_MAX),
  contestantName: z.string().trim().min(1, 'Enter your name').max(CONTESTANT_NAME_MAX),
  categoryId: Slug,
  allergens: z.array(AllergenOrDietaryId).max(40).default([]),
  description: z.string().trim().max(ENTRY_DESCRIPTION_MAX).default(''),
  /** The guest picked from the name autocomplete. Without it the name is matched or a guest created. */
  guestId: z.string().min(1).max(64).optional(),
});
export type CreateEntryFields = z.infer<typeof CreateEntryFieldsSchema>;
