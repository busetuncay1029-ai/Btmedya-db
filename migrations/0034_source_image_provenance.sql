-- Preserve original publisher image evidence and its explicit reuse license.
ALTER TABLE news_intelligence ADD COLUMN source_image_url TEXT NOT NULL DEFAULT '';
ALTER TABLE news_intelligence ADD COLUMN source_image_alt TEXT NOT NULL DEFAULT '';
ALTER TABLE news_intelligence ADD COLUMN source_image_license TEXT NOT NULL DEFAULT '';
ALTER TABLE news_intelligence ADD COLUMN source_image_rights TEXT NOT NULL DEFAULT 'unknown';
CREATE INDEX IF NOT EXISTS idx_news_intelligence_image_rights ON news_intelligence(source_image_rights, updated_at DESC);
