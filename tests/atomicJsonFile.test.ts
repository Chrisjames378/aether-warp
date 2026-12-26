import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeJsonFileAtomically } from '../server/atomicJsonFile';

test('atomic JSON writer replaces an existing file with complete valid JSON', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-state-'));
  const target = path.join(directory, 'state.json');
  try {
    fs.writeFileSync(target, '{"old":true}', 'utf8');
    writeJsonFileAtomically(target, { revision: 2, journal: [{ cycleId: 'cycle-2' }] });
    assert.deepEqual(JSON.parse(fs.readFileSync(target, 'utf8')), {
      revision: 2,
      journal: [{ cycleId: 'cycle-2' }],
    });
    assert.deepEqual(fs.readdirSync(directory), ['state.json']);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('serialization failure leaves the previous state file untouched', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-state-'));
  const target = path.join(directory, 'state.json');
  const circular: { self?: unknown } = {};
  circular.self = circular;
  try {
    fs.writeFileSync(target, '{"preserve":true}', 'utf8');
    assert.throws(() => writeJsonFileAtomically(target, circular));
    assert.equal(fs.readFileSync(target, 'utf8'), '{"preserve":true}');
    assert.deepEqual(fs.readdirSync(directory), ['state.json']);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('atomic JSON writer rejects an empty path and non-JSON top-level values', () => {
  assert.throws(() => writeJsonFileAtomically(' ', {}), /path/);
  assert.throws(() => writeJsonFileAtomically('/tmp/aether-state-invalid.json', undefined), /serialized/);
});
