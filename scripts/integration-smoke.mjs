import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const tmp = mkdtempSync(join(tmpdir(), 'co-utils-integration-'));

try {
  // 1. Verify dual ESM + CJS dist exports directly
  const esmRoot = await import(pathToFileURL(resolve(ROOT, 'dist/esm/index.js')).href);
  const esmPatterns = await import(pathToFileURL(resolve(ROOT, 'dist/esm/patterns/index.js')).href);
  const esmTemporal = await import(pathToFileURL(resolve(ROOT, 'dist/esm/temporal/index.js')).href);
  const esmNode = await import(pathToFileURL(resolve(ROOT, 'dist/esm/node/index.js')).href);
  const esmWebhooks = await import(pathToFileURL(resolve(ROOT, 'dist/esm/webhooks/index.js')).href);
  const esmOidc = await import(pathToFileURL(resolve(ROOT, 'dist/esm/oidc/index.js')).href);
  const esmNest = await import(pathToFileURL(resolve(ROOT, 'dist/esm/nestjs/index.js')).href);

  assert.equal(typeof esmRoot.slugify, 'function');
  assert.equal(typeof esmPatterns.createStateMachine, 'function');
  assert.equal(typeof esmPatterns.match, 'function');
  assert.equal(typeof esmPatterns.retry, 'function');
  assert.equal(typeof esmRoot.paginateWithCursor, 'function');
  assert.equal(typeof esmRoot.deriveAllowedOrigins, 'function');
  assert.equal(typeof esmTemporal.nowInstant, 'function');
  assert.equal(typeof esmNode.timingSafeStringEqual, 'function');
  assert.equal(typeof esmWebhooks.signWebhookPayload, 'function');
  assert.equal(typeof esmOidc.JwksIdTokenVerifier, 'function');
  assert.equal(typeof esmNest.mapAppErrorToNestResponse, 'function');

  const instant = esmTemporal.nowInstant();
  assert.ok(instant instanceof Temporal.Instant);
  assert.equal(esmNode.timingSafeStringEqual('secret', 'secret'), true);

  const require = createRequire(import.meta.url);
  const cjsRoot = require(resolve(ROOT, 'dist/cjs/index.cjs'));
  const cjsTemporal = require(resolve(ROOT, 'dist/cjs/temporal/index.cjs'));
  const cjsNode = require(resolve(ROOT, 'dist/cjs/node/index.cjs'));

  assert.equal(cjsRoot.slugify('Hello World'), 'hello-world');
  assert.equal(cjsTemporal.formatDuration(Temporal.Duration.from({ minutes: 1, seconds: 5 })), '01:05');
  assert.equal(cjsNode.timingSafeStringEqual('a', 'b'), false);

  // 2. Pack tarball and verify package contents
  const cacheDir = join(tmp, 'npm-cache');
  const packOut = execSync(`npm pack --pack-destination "${tmp}" --cache "${cacheDir}"`, {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim();
  const tgzName = packOut.split(/\r?\n/).pop();
  assert.ok(tgzName && existsSync(join(tmp, tgzName)), `Packed tarball not found: ${packOut}`);

  // Verify package.json exports targets exist on disk
  const pkg = require(resolve(ROOT, 'package.json'));
  for (const [subpath, target] of Object.entries(pkg.exports)) {
    for (const key of ['types', 'import', 'require']) {
      if (target[key]) {
        assert.ok(existsSync(resolve(ROOT, target[key])), `Missing export ${subpath} (${key}): ${target[key]}`);
      }
    }
  }

  writeFileSync(join(tmp, 'verified.txt'), tgzName);
  console.log(`Integration smoke test passed for @co-company/utils (${tgzName}).`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
