import { COMMENT_MAX } from '@contest/shared';
import { Globe, Lock, MessageSquarePlus } from 'lucide-react';
import { useId, useState } from 'react';
import { TextAreaField } from '../ui/Field.tsx';

/**
 * A voter's comment on one entry, and whether everyone may read it.
 *
 * The text lives in local state while typing. The saved comment only arrives
 * after a debounced save and a round trip, so a box fed straight from it would
 * snap back to the old text on every keystroke and eat what was typed.
 */
export function CommentField({
  entryName,
  value,
  isPublic,
  disabled = false,
  startOpen = false,
  onChange,
  onFlush,
  onPublicChange,
}: {
  entryName: string;
  /** The saved comment. */
  value: string;
  isPublic: boolean;
  disabled?: boolean;
  /** Show the box straight away instead of an "Add a comment" button. */
  startOpen?: boolean;
  /** Every keystroke; the caller debounces the save. */
  onChange: (comment: string) => void;
  /** The field lost focus: save now. */
  onFlush: () => void;
  onPublicChange: (isPublic: boolean) => void;
}) {
  const publicId = useId();
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  // One-way for the life of the field: deleting what you typed must not pull
  // the box out from under you.
  const [open, setOpen] = useState(false);
  // Take a newer saved comment (another device, a refetch) only while the voter
  // is not typing. Adjusting state during render, as React recommends.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (!focused) setDraft(value);
  }

  if (!(open || startOpen || draft !== '')) {
    return (
      <button
        type="button"
        disabled={disabled}
        aria-label={`Add a comment for ${entryName}`}
        onClick={() => setOpen(true)}
        className="tap-target -my-2 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
      >
        <MessageSquarePlus className="size-4" aria-hidden="true" />
        Add a comment
      </button>
    );
  }

  return (
    <div className="space-y-1.5">
      <TextAreaField
        label="Comment (optional)"
        help={
          isPublic
            ? 'Saved when you tap away. Everyone can read it on this entry’s page.'
            : 'Saved when you tap away. Only the host sees it unless you share it.'
        }
        rows={2}
        maxLength={COMMENT_MAX}
        disabled={disabled}
        autoFocus={open}
        value={draft}
        onFocus={() => setFocused(true)}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(event.target.value);
        }}
        onBlur={() => {
          setFocused(false);
          onFlush();
        }}
      />
      <label
        htmlFor={publicId}
        className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-muted has-disabled:cursor-not-allowed has-disabled:opacity-50"
      >
        <input
          id={publicId}
          type="checkbox"
          className="size-4 accent-accent-600"
          checked={isPublic}
          disabled={disabled}
          onChange={(event) => onPublicChange(event.target.checked)}
        />
        {isPublic ? (
          <Globe className="size-4" aria-hidden="true" />
        ) : (
          <Lock className="size-4" aria-hidden="true" />
        )}
        Show to everyone
      </label>
    </div>
  );
}
