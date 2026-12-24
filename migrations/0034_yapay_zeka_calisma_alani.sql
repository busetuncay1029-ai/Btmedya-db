-- Yapay Zekâ Çalışma Alanı: müşteri başına erişim bağlantısı + uzman modül seçimi.
-- Bağlantı tokenı D1'de yalnız SHA-256 özetiyle tutulur; açık hali yalnız oluşturma
-- yanıtında bir kez gösterilir. Kod bu tabloyu ayrıca çalışma anında da
-- (CREATE TABLE IF NOT EXISTS) oluşturur; bu dosya şema kaydı içindir.
CREATE TABLE IF NOT EXISTS client_portal_tokens (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  FOREIGN KEY (client_id) REFERENCES client_workspaces(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_client_portal_tokens_client ON client_portal_tokens(client_id);
ALTER TABLE client_workspaces ADD COLUMN modules_json TEXT NOT NULL DEFAULT '{}';
