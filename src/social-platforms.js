/* BTMEDYA social publishing status.
 * Publisher is the first-party Direct Social queue. Metricool is not required.
 * Real account readiness is determined from encrypted OAuth connections in D1.
 */
const NATIVE = {
  facebook: { label: "Facebook", managedBy: "BTMEDYA Direct" },
  instagram: { label: "Instagram", managedBy: "BTMEDYA Direct" },
  tiktok: { label: "TikTok", managedBy: "BTMEDYA Direct" },
  youtube: { label: "YouTube", managedBy: "BTMEDYA Direct" },
};

export function metricoolConnectedNetworks(_env) {
  // Compatibility shim for legacy call sites: all supported native providers
  // are considered selectable; account-level OAuth status is checked at queue time.
  return new Set(Object.keys(NATIVE));
}

export function socialProviderStatus(env = {}) {
  const missing = [];
  if (!String(env.META_APP_ID || "").trim()) missing.push("META_APP_ID");
  if (!String(env.META_APP_SECRET || "").trim()) missing.push("META_APP_SECRET");
  if (!String(env.SOCIAL_TOKEN_ENCRYPTION_KEY || "").trim()) missing.push("SOCIAL_TOKEN_ENCRYPTION_KEY");
  if (!env.DB) missing.push("DB");
  if (!env.KV) missing.push("KV");
  return Object.fromEntries(Object.entries(NATIVE).map(([id, p]) => [id, {
    label: p.label,
    api: "Official platform API",
    managedBy: p.managedBy,
    configured: missing.length === 0,
    connected: false,
    missing: id === "facebook" || id === "instagram" ? [...missing] : [...missing, id === "tiktok" ? "TIKTOK_CLIENT_KEY/TIKTOK_CLIENT_SECRET" : id === "youtube" ? "YOUTUBE_CLIENT_ID/YOUTUBE_CLIENT_SECRET" : "OAuth connection"],
    note: "Hesap bazlı OAuth bağlantısı Direct Social çalışma alanında ayrıca doğrulanır."
  }]));
}
