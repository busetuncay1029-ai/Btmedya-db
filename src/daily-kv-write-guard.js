// Per-isolate circuit breaker for public article-page cache writes.
// Cloudflare Workers KV Free daily write quotas reset at 00:00 UTC.
export function createDailyKvWriteGuard(now = () => Date.now()) {
  let disabledUntil = 0;

  function resetIfDue(current) {
    if (disabledUntil && current >= disabledUntil) disabledUntil = 0;
  }

  return {
    canWrite() {
      const current = Number(now());
      resetIfDue(current);
      return disabledUntil === 0;
    },

    recordError(error) {
      const current = Number(now());
      resetIfDue(current);
      if (disabledUntil > current) return "suppressed";

      const message = String(error?.message || error || "");
      if (!/KV put\\(\\) limit exceeded for the day/i.test(message)) return "other";

      const date = new Date(current);
      disabledUntil = Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate() + 1
      );
      return "daily-limit";
    }
  };
}
