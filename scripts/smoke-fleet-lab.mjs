import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const dist = resolve('dist');
const routeHtml = resolve(dist, 'fleet-lab/index.html');
const registryPath = resolve(dist, 'fleet-lab/fleet-registry.json');

for (const path of [routeHtml, registryPath]) {
  let stat;
  try {
    stat = statSync(path);
  } catch {
    throw new Error(`Fleet Lab production route is incomplete: missing ${path}`);
  }
  assert.ok(stat.isFile() && stat.size > 0, `Expected non-empty production asset: ${path}`);
}

const html = readFileSync(routeHtml, 'utf8');
const registry = JSON.parse(readFileSync(registryPath, 'utf8'));

assert.match(html, /<title>Aether Fleet Design Lab<\\/title>/i);
assert.match(html, /fleet-registry\\.json/);
assert.equal(registry.schemaVersion, 1);
assert.ok(Array.isArray(registry.vessels), 'Fleet registry must expose a vessels array');
assert.equal(registry.vessels.length, 6, 'Expected all six registered fleet concepts');
assert.equal(
  new Set(registry.vessels.map((vessel) => vessel.id)).size,
  registry.vessels.length,
  'Fleet vessel IDs must be unique',
);

console.log('Fleet Lab production route smoke check passed: HTML and six-vessel registry are present in dist/.');
