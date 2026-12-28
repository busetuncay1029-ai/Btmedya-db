// The snapshot, index, archive-correction and invalidation maintenance paths
// have a 15-minute retry cadence. Do not probe their KV guards on every 5-minute
// publishing event; preserve daily setup and the legacy 15-minute trigger.
export function shouldRunKvMaintenance(cron, minute) {
  const value = Number(minute);
  if (!Number.isInteger(value) || value < 0 || value > 59) return false;
  if (cron === "*/15 * * * *") return true;
  if (cron === "0 5 * * *" || cron === "0 11 * * *") return true;
  return cron === "*/5 * * * *" && value % 15 === 0;
}
