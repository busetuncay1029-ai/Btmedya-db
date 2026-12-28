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
  const metaMissing = [];
  if (!String(env.META_APP_ID || "").trim()) metaMissing.push("META_APP_ID");
  if (!String(env.META_APP_SECRET || "").trim()) metaMissing.push("META_APP_SECRET");
  if (!String(env.SOCIAL_TOKEN_ENCRYPTION_KEY || "").trim()) metaMissing.push("SOCIAL_TOKEN_ENCRYPTION_KEY");
  if (!env.DB) metaMissing.push("DB");
  if (!env.KV) metaMissing.push("KV");
  const tiktokMissing = ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"].filter(k => !String(env[k] || "").trim());
  const youtubeMissing = ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"].filter(k => !String(env[k] || "").trim());
  const readiness = {
    facebook: metaMissing,
    instagram: metaMissing,
    tiktok: tiktokMissing,
    youtube: youtubeMissing
  };
  return Object.fromEntries(Object.entries(NATIVE).map(([id, p]) => [id, {
    label: p.label,
    api: "Official platform API",
    managedBy: p.managedBy,
    configured: readiness[id].length === 0,
    connected: false,
    connectionRequired: true,
    missing: readiness[id],
    note: readiness[id].length ? "Gerekli geliştirici yapılandırması eksik." : "Geliştirici yapılandırması hazır; OAuth ile hesap bağlantısı bekleniyor."
  }]));
}

/* Legacy Metricool compatibility exports. Legacy queue is disabled in production
 * publisher mode, but existing modules still import these named functions.
 */
export const SOCIAL_ACCOUNT_SCOPES = {
  company: { label: "Legacy company", brandEnv: "METRICOOL_BRAND_ID", networksEnv: "METRICOOL_CONNECTED_NETWORKS" },
  personal: { label: "Legacy personal", brandEnv: "METRICOOL_PERSONAL_BRAND_ID", networksEnv: "METRICOOL_PERSONAL_CONNECTED_NETWORKS" }
};
export function metricoolAccountConfig(env = {}, scope = "company") {
  const cfg = SOCIAL_ACCOUNT_SCOPES[scope === "personal" ? "personal" : "company"];
  const connectedNetworks = new Set();
  return { scope: scope === "personal" ? "personal" : "company", label: cfg.label, brandId: "", connectedNetworks, configured: false };
}
export function metricoolAccountCanPublish(_env, _scope, _network) { return false; }
