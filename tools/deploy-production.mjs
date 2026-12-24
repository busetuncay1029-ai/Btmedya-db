import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const LAST_CONFIRMED_APPLIED_MIGRATION = 33;

export function latestMigrationNumber(names) {
  return names.reduce((latest,name) => {
    const match=String(name).match(/^(\d+)[_-].+\.sql$/i);
    return match ? Math.max(latest,Number(match[1])) : latest;
  },0);
}

export function isD1DailyReadLimitError(output) {
  return /exceeded D1(?:'s|’s) free tier daily row read limit|code:\s*7500/i.test(String(output||""));
}

export function canSkipMigrationReadOnQuota(output,migrationNames) {
  return isD1DailyReadLimitError(output) &&
    latestMigrationNumber(migrationNames) <= LAST_CONFIRMED_APPLIED_MIGRATION;
}

function run(command,args) {
  const result=spawnSync(command,args,{encoding:"utf8",maxBuffer:12*1024*1024});
  if(result.stdout) process.stdout.write(result.stdout);
  if(result.stderr) process.stderr.write(result.stderr);
  return result;
}

export function deployProduction() {
  const migrationNames=readdirSync(new URL("../migrations/",import.meta.url))
    .filter(name => /^\d+[_-].+\.sql$/i.test(name));
  const migration=run("npx",[
    "wrangler","d1","migrations","apply","DB","--remote","--config","wrangler.toml"
  ]);
  if(migration.error) {
    console.error("D1 migration command could not start:",migration.error.message);
    return migration.status ?? 1;
  }
  if(migration.status!==0) {
    const output=String(migration.stdout||"")+"\n"+String(migration.stderr||"");
    if(canSkipMigrationReadOnQuota(output,migrationNames) && latestMigrationNumber(migrationNames) <= LAST_CONFIRMED_APPLIED_MIGRATION) {
      console.warn(
        "[BTMEDYA deploy] D1 günlük satır-okuma kotası dolu. " +
        "Depodaki en yüksek migration 0033 ve bu migration'ın üretimde uygulandığı " +
        "önceki başarılı dağıtımla doğrulandı; yeni D1 şeması yok. " +
        "Yalnızca migration durum okuması atlanıyor, Worker dağıtımı sürdürülecek."
      );
    } else {
      console.error("D1 migrations apply failed; deploy stopped.");
      return migration.status || 1;
    }
  }
  // Keep dashboard-managed vars while Wrangler reconciles code, bindings and routes.
  const deployment=run("npx",["wrangler","deploy","--config","wrangler.toml","--keep-vars"]);
  if(deployment.error) {
    console.error("Wrangler deploy command could not start:",deployment.error.message);
    return deployment.status ?? 1;
  }
  return deployment.status ?? 1;
}

if(process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])) {
  process.exitCode=deployProduction();
}
