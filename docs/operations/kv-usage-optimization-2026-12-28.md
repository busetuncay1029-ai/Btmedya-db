# BTMEDYA KV Usage Optimization Plan

Date: 2026-12-28

## Confirmed findings

- The production `btmedya-db` Worker binds `KV` to the namespace named `BTMedya Login Rate Limits`.
- That namespace currently contains 594 keys. Key prefixes include:
  - `public-news-page-stale`: 290
  - `news-intelligence`: 248
  - `autopilot`: 18
  - `news`: 12
  - `sabah`: 6
  - `automation`: 4
  - `schema`: 4
- The namespace is therefore not dedicated to login rate limiting, despite the name.
- Cloudflare KV GraphQL analytics for the observed portion of 2026-12-28 returned 1,511 reads, 819 writes, and 3 deletes against the primary namespace, plus a small number of read/list calls in other namespaces. This is a partial-day observation, not a full-day total and not an exact attribution of the 50% alert.
- The deployed production Worker has bindings to D1, R2, a KV namespace, a Workflow, and a Durable Object namespace. It runs scheduled tasks at 5-minute and twice-daily cron intervals.
- GitHub main's most recent BTMEDYA live site audit and Worker observability runs completed successfully.
- The login rate-limit implementation fails closed when KV is unavailable. Do not weaken or disable it.
- The public article route currently reads hot and stale HTML from KV and writes both on cache misses. It already sends public cache-control headers.
- The homepage live-content module reads two KV keys and can write two more on cold cache.
- `/api/health` reads multiple KV keys to assemble non-secret monitoring state; frequent external probes can multiply those reads.

## Recommended next steps

1. Create a new dedicated KV namespace for login rate limiting and bind it to the production Worker under a dedicated binding such as `LOGIN_RATE_LIMITS`. Migrate only live `ratelimit:login:` keys if preserving active windows is needed. Verify deployed login behavior before removing the old binding. Do not delete any other keys.
2. Move non-security telemetry / schema flags / retry markers to D1 or to a small durable store where appropriate; keep operational status reads bounded and batched.
3. Cache public GET responses using the existing `btmedya-edge-cache` Worker / Workers Cache layer or Workers Cache in front of the Worker; do not cache admin, authenticated, POST, or session-setting responses.
4. Reduce duplicated KV hot/stale cache writes in the homepage, article, category, and feed paths. Keep last-good news fallback semantics and freshness checks.
5. Measure KV analytics again after a staged deployment. Verify read/write/delete/list operation counts per namespace.
6. Consider the $5/month Workers Paid plan only if actual traffic and the remaining free quota make it operationally necessary.

## Not done

- No Cloudflare production setting, binding, namespace, billing plan, or stored KV value has been changed.
- No GitHub main-branch code has been modified.
