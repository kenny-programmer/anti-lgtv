-- Existing members get an empty wishlist; the app requires a non-empty one
-- on signup and before the raffle can run.
ALTER TABLE memberships
  ADD COLUMN wishlist text NOT NULL DEFAULT '' CHECK (char_length(wishlist) <= 1000);
