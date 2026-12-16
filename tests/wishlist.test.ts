import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { query } from "@/lib/db";
import { cleanWishlist, createGroup, getGroupForMember, joinGroup, updateWishlist } from "@/lib/groups";
import { revealAssignment, runRaffle } from "@/lib/raffle-service";
import { AFTER_DEADLINE, DEADLINE, T0, makeGroup, makeUsers } from "./helpers/scenario";
import { createTestDb, type TestDb } from "./helpers/test-db";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.stop();
});
beforeEach(async () => {
  await t.reset();
});

describe("cleanWishlist", () => {
  it("trims, keeps line breaks, and enforces 1 to 1000 characters", () => {
    expect(cleanWishlist("  socks\r\n\r\ntea  ")).toBe("socks\n\ntea");
    expect(cleanWishlist("   ")).toBeNull();
    expect(cleanWishlist("a".repeat(1000))).not.toBeNull();
    expect(cleanWishlist("a".repeat(1001))).toBeNull();
  });
});

describe("wishlist is required to sign up", () => {
  it("rejects a blank wishlist when creating a group", async () => {
    const [owner] = await makeUsers(t.db, 1);
    const result = await createGroup(t.db, { userId: owner.id, name: "G", displayName: "Ann", wishlist: " ", signupDeadline: DEADLINE, now: T0 });
    expect(result).toEqual({ ok: false, error: "invalid_wishlist" });
    expect(await query(t.db, "SELECT 1 FROM groups")).toHaveLength(0);
  });

  it("rejects a blank wishlist when joining, and stores a valid one", async () => {
    const { inviteCode } = await makeGroup(t.db, 1);
    const [, guest] = await makeUsers(t.db, 2);
    expect(await joinGroup(t.db, { userId: guest.id, inviteCode, displayName: "Bob", wishlist: "", now: T0 })).toEqual({ ok: false, error: "invalid_wishlist" });
    expect((await joinGroup(t.db, { userId: guest.id, inviteCode, displayName: "Bob", wishlist: " Tea \n Books ", now: T0 })).ok).toBe(true);
    const [row] = await query<{ wishlist: string }>(t.db, "SELECT wishlist FROM memberships WHERE display_name = 'Bob'");
    expect(row.wishlist).toBe("Tea \n Books");
  });
});

describe("updateWishlist", () => {
  it("lets a member change their own wishlist before the draw", async () => {
    const { users, groupId } = await makeGroup(t.db, 3);
    expect(await updateWishlist(t.db, { groupId, userId: users[1].id, wishlist: "New list" })).toEqual({ ok: true });
    const view = await getGroupForMember(t.db, { groupId, userId: users[1].id });
    expect(view?.me.wishlist).toBe("New list");
    const other = await getGroupForMember(t.db, { groupId, userId: users[0].id });
    expect(other?.me.wishlist).toBe("Socks");
  });

  it("rejects blanks, strangers and changes after the draw", async () => {
    const { users, groupId } = await makeGroup(t.db, 3);
    expect(await updateWishlist(t.db, { groupId, userId: users[1].id, wishlist: "  " })).toEqual({ ok: false, error: "invalid_wishlist" });
    const [outsider] = await makeUsers(t.db, 1).then(() => query<{ id: string }>(t.db, "INSERT INTO users (workos_user_id, email) VALUES ('x', 'x@example.com') RETURNING id"));
    expect(await updateWishlist(t.db, { groupId, userId: outsider.id, wishlist: "hi" })).toEqual({ ok: false, error: "not_found" });
    await runRaffle(t.db, { groupId, userId: users[0].id, now: AFTER_DEADLINE });
    expect(await updateWishlist(t.db, { groupId, userId: users[1].id, wishlist: "late" })).toEqual({ ok: false, error: "raffled" });
  });
});

describe("raffle and reveal", () => {
  it("blocks the raffle while any member has no wishlist, then allows it", async () => {
    const { users, groupId } = await makeGroup(t.db, 3);
    await query(t.db, "UPDATE memberships SET wishlist = '' WHERE display_name = 'Member 2'");
    const view = await getGroupForMember(t.db, { groupId, userId: users[0].id });
    expect(view?.missingWishlistCount).toBe(1);
    expect(await runRaffle(t.db, { groupId, userId: users[0].id, now: AFTER_DEADLINE })).toEqual({ ok: false, error: "missing_wishlists" });
    expect(await query(t.db, "SELECT 1 FROM assignments")).toHaveLength(0);
    expect((await query<{ raffled_at: Date | null }>(t.db, "SELECT raffled_at FROM groups"))[0].raffled_at).toBeNull();

    await updateWishlist(t.db, { groupId, userId: users[1].id, wishlist: "Filled in" });
    expect((await runRaffle(t.db, { groupId, userId: users[0].id, now: AFTER_DEADLINE })).ok).toBe(true);
  });

  it("shows the receiver's wishlist only once the match is revealed", async () => {
    const { users, groupId } = await makeGroup(t.db, 3);
    for (const [i, user] of users.entries()) {
      await updateWishlist(t.db, { groupId, userId: user.id, wishlist: `List ${i + 1}` });
    }
    await runRaffle(t.db, { groupId, userId: users[0].id, now: AFTER_DEADLINE });
    const before = await getGroupForMember(t.db, { groupId, userId: users[0].id });
    expect(before?.myMatch).toEqual({ revealed: false, receiverName: null, receiverWishlist: null });

    const revealed = await revealAssignment(t.db, { groupId, userId: users[0].id });
    expect(revealed.ok).toBe(true);
    if (!revealed.ok) return;
    const n = revealed.receiverName.replace("Member ", "");
    expect(revealed.receiverWishlist).toBe(`List ${n}`);
    const after = await getGroupForMember(t.db, { groupId, userId: users[0].id });
    expect(after?.myMatch?.receiverWishlist).toBe(`List ${n}`);
  });
});
