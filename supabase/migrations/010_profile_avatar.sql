-- ============================================================
-- Migration 010: Profile photo
-- ============================================================
-- Stores the user's profile photo as a data URI (resized to 512px on the
-- device before saving). Keeping it in the row means the avatar follows the
-- user across devices without a storage bucket or signed URLs.
-- ============================================================

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar TEXT;

COMMENT ON COLUMN profiles.avatar IS 'Profile photo as a data URI (image/jpeg;base64), resized client-side';
