"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { readString } from "@/lib/form-data";
import type { FormState } from "@/lib/form-state";
import { changeSignupDeadline, closeSignupsNow } from "@/lib/group-settings";
import { updateWishlist } from "@/lib/groups";
import { MIN_MEMBERS } from "@/lib/group-status";
import { revealAssignment, runRaffle } from "@/lib/raffle-service";
import { requireUser } from "@/lib/session";

const RAFFLE_MESSAGES = {
  not_found: "We could not find that group.",
  not_admin: "Only the organizer can run the raffle.",
  too_early: "The raffle can only run after the signup deadline.",
  already_raffled: "The names have already been drawn.",
  not_enough_members: `You need at least ${MIN_MEMBERS} people before the raffle can run.`,
  missing_wishlists: "Everyone needs a wishlist before the raffle can run.",
} as const;

export async function runRaffleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const groupId = readString(formData, "groupId");
  const result = await runRaffle(getDb(), { groupId, userId: user.id });
  if (!result.ok) return { error: RAFFLE_MESSAGES[result.error] };
  revalidatePath(`/groups/${groupId}`);
  return { error: null };
}

export async function revealMatchAction(
  groupId: string,
): Promise<{ ok: true; name: string; wishlist: string } | { ok: false; error: string }> {
  const user = await requireUser();
  const result = await revealAssignment(getDb(), { groupId, userId: user.id });
  if (!result.ok) return { ok: false, error: "No match is available yet." };
  return { ok: true, name: result.receiverName, wishlist: result.receiverWishlist };
}

const SETTINGS_MESSAGES = {
  not_found: "We could not find that group.",
  not_admin: "Only the organizer can change the signup settings.",
  already_raffled: "The names are already drawn, so the close date can no longer change.",
  deadline_in_past: "Pick a close date in the future, or use Close signups now.",
  invalid_deadline: "Pick a valid close date and time.",
} as const;

export async function closeSignupsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const groupId = readString(formData, "groupId");
  const result = await closeSignupsNow(getDb(), { groupId, userId: user.id });
  if (!result.ok) return { error: SETTINGS_MESSAGES[result.error] };
  revalidatePath(`/groups/${groupId}`);
  return { error: null };
}

export async function changeDeadlineAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const groupId = readString(formData, "groupId");
  const result = await changeSignupDeadline(getDb(), {
    groupId,
    userId: user.id,
    signupDeadline: new Date(readString(formData, "signupDeadline")),
  });
  if (!result.ok) return { error: SETTINGS_MESSAGES[result.error] };
  revalidatePath(`/groups/${groupId}`);
  return { error: null };
}

const WISHLIST_MESSAGES = {
  invalid_wishlist: "Add your wishlist (up to 1000 characters).",
  not_found: "We could not find that group.",
  raffled: "The names are drawn, so wishlists can no longer change.",
} as const;

export async function updateWishlistAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const groupId = readString(formData, "groupId");
  const wishlist = readString(formData, "wishlist");
  const result = await updateWishlist(getDb(), { groupId, userId: user.id, wishlist });
  if (!result.ok) return { error: WISHLIST_MESSAGES[result.error], values: { wishlist } };
  revalidatePath(`/groups/${groupId}`);
  return { error: null, values: { wishlist, saved: "1" } };
}
