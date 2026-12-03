-- Tekil Haber Havuzu: Gemini, Grok, Manus, ChatGPT ve manuel adaylar için provenance kaydı.
-- Haber tablosu veya news_intelligence yerine paralel yayın kaynağı değildir; yalnızca
-- adayın sağlayıcı, kaynak ve radar sonucunu kalıcı tutar.
CREATE TABLE IF NOT EXISTS haber_havuzu_intake (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  intake_key TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL DEFAULT 'manual',
  external_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Gündem',
  source_url TEXT NOT NULL DEFAULT '',
  source_name TEXT NOT NULL DEFAULT '',
  media_rights TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'review',
  radar_json TEXT NOT NULL DEFAULT '{}',
  news_id INTEGER,
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_haber_havuzu_status_updated
  ON haber_havuzu_intake(status, updated_at DESC);
