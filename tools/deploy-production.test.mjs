import assert from "node:assert/strict";
import {
  LAST_CONFIRMED_APPLIED_MIGRATION,
  latestMigrationNumber,
  isD1DailyReadLimitError,
  canSkipMigrationReadOnQuota
} from "./deploy-production.mjs";

const quota="Your account has exceeded D1's free tier daily row read limit. [code: 7500]";
assert.equal(LAST_CONFIRMED_APPLIED_MIGRATION,34);
assert.equal(latestMigrationNumber(["0032_news.sql","0033_social_media_provenance.sql"]),33);
assert.equal(latestMigrationNumber(["0001_news.sql","0034_new_schema.sql"]),34);
assert.equal(isD1DailyReadLimitError(quota),true);
assert.equal(isD1DailyReadLimitError("Authentication failed"),false);
assert.equal(canSkipMigrationReadOnQuota(quota,["0034_yapay_zeka_calisma_alani.sql"]),true,
  "quota fallback is allowed only when no migration newer than the confirmed production schema exists");
assert.equal(canSkipMigrationReadOnQuota(quota,["0035_new_schema.sql"]),false,
  "a new D1 migration must never be skipped");
assert.equal(canSkipMigrationReadOnQuota("network timeout",["0033_social_media_provenance.sql"]),false,
  "non-quota migration errors must stop deployment");
console.log("D1_QUOTA_DEPLOY_FALLBACK_TESTS_OK");
