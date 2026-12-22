import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
assert.ok(workflow.includes('fetch-depth: 0'),
  'checkout must fetch the parent commit for reliable changed-path detection');

const start = workflow.indexOf('Wait for Cloudflare Workers Builds deployment');
const end = workflow.indexOf('Production smoke test', start);
assert.ok(start >= 0 && end > start, 'production deployment gate must exist');
const gate = workflow.slice(start, end);

assert.ok(gate.includes('git diff --name-only "$GITHUB_SHA^" "$GITHUB_SHA"'),
  'gate must inspect the current commit changed paths');
assert.ok(gate.includes('if [[ -n "$worker_changed" ]]; then'),
  'version freshness must be required only for deployable changes');
assert.ok(gate.includes('commit_epoch=0'),
  'workflow-only commits must not wait for a Worker deployment');
assert.match(gate, /version_epoch.*-ge.*commit_epoch/,
  'deployable changes must still require a current Worker version');

const isDeployable = path => /^(src\/|public\/|migrations\/|cloudflare\/|tools\/|wrangler\.toml$|package\.json$|package-lock\.json$)/.test(path);
for (const path of ['src/worker.js', 'public/index.html', 'migrations/004.sql', 'cloudflare/routes.json', 'tools/seo-health.mjs', 'wrangler.toml', 'package.json', 'package-lock.json']) {
  assert.ok(isDeployable(path), path + ' must require a new Worker version');
}
for (const path of ['.github/workflows/deploy.yml', 'README.md', 'docs/operations.md']) {
  assert.ok(!isDeployable(path), path + ' must not require a Worker deployment');
}

console.log('Production deployment gate: Worker changes wait for rollout; workflow/docs-only commits do not.');
