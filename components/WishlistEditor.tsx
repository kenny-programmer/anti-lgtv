"use client";

import { useActionState } from "react";
import { updateWishlistAction } from "@/app/groups/[groupId]/actions";
import { FormAlert } from "@/components/FormAlert";
import { buttonPrimary, monoLabel, textareaClass } from "@/components/ui";
import type { FormState } from "@/lib/form-state";

const initialState: FormState = { error: null };

/** The member's own wishlist, editable until the names are drawn. */
export function WishlistEditor({ groupId, wishlist }: { groupId: string; wishlist: string }) {
  const [state, formAction, pending] = useActionState(updateWishlistAction, initialState);
  const missing = wishlist === "";

  return (
    <form action={formAction} className="mt-10 max-w-[44ch]">
      <input type="hidden" name="groupId" value={groupId} />
      <label htmlFor="wishlist" className={`${monoLabel} block`}>
        {missing ? "Add your wishlist" : "Your wishlist"}
      </label>
      {missing ? (
        <p className="mt-2 text-sm font-medium text-accent">
          Your wishlist is empty. The raffle cannot run until everyone has one.
        </p>
      ) : null}
      <textarea
        id="wishlist"
        name="wishlist"
        required
        maxLength={1000}
        rows={4}
        defaultValue={state.values?.wishlist ?? wishlist}
        placeholder="Things you would love to get, sizes, favourite colours..."
        className={`${textareaClass} mt-2`}
      />
      <p className="mt-2 text-sm text-muted">
        Only the person who draws you sees this, after the names are drawn.
      </p>
      {state.error ? (
        <FormAlert trigger={state} className="mt-3 text-sm font-medium text-accent">
          {state.error}
        </FormAlert>
      ) : null}
      <div className="mt-4 flex items-center gap-4">
        <button type="submit" disabled={pending} className={buttonPrimary}>
          {pending ? "Saving..." : "Save wishlist"}
        </button>
        {state.values?.saved && !state.error ? (
          <span role="status" className="text-sm text-muted">
            Saved.
          </span>
        ) : null}
      </div>
    </form>
  );
}
