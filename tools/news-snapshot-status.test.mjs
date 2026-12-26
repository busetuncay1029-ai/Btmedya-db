import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker = readFileSync(new URL("../src/worker.js", import.meta.url), "utf8");
const newsPage = readFileSync(new URL("../public/haberler-akisi.js", import.meta.url), "utf8");

assert.match(
  worker,
  /SELECT id,slug,title,excerpt,body,category,author,cover_url,video_url,status,published_at,source_url,original_date,archive_note,updated_at FROM news WHERE status='published'/,
  "published-news KV snapshot must retain the status field"
);
assert.match(
  worker,
  /return \{\.\.\.n,status:'published',cover_url:coverUrl\|\|n\.cover_url\|\|''/,
  "published snapshot API responses must mark every snapshot row as published"
);
assert.match(
  newsPage,
  /n\.status === 'published'/,
  "the Haber Merkezi client must continue to exclude drafts"
);

console.log("NEWS_SNAPSHOT_STATUS_OK");
