-- Manual social jobs need an explicit, auditable media provenance record.
ALTER TABLE social_direct_jobs ADD COLUMN media_rights TEXT NOT NULL DEFAULT '';
ALTER TABLE social_direct_jobs ADD COLUMN media_source_url TEXT NOT NULL DEFAULT '';
ALTER TABLE social_direct_jobs ADD COLUMN media_credit TEXT NOT NULL DEFAULT '';
ALTER TABLE social_direct_jobs ADD COLUMN media_note TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_social_direct_jobs_media_rights
  ON social_direct_jobs(media_rights);
