import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAgentCycleJournalRuntimeConfig } from '../server/agentCycleJournalRuntimeConfig';

const token = 'a'.repeat(40);

test('journal runtime defaults to local without requiring remote credentials', () => {
  assert.deepEqual(resolveAgentCycleJournalRuntimeConfig({}), {
    backend: 'local',
    workerUrl: null,
    authToken: null,
  });
});

test('journal runtime accepts explicit local mode and ignores unused remote settings', () => {
  assert.equal(
    resolveAgentCycleJournalRuntimeConfig({
      AGENT_JOURNAL_BACKEND: ' LOCAL ',
      AGENT_JOURNAL_WORKER_URL: 'not-a-url',
    }).backend,
    'local',
  );
});

test('journal runtime accepts a valid Cloudflare Worker origin', () => {
  assert.deepEqual(
    resolveAgentCycleJournalRuntimeConfig({
      AGENT_JOURNAL_BACKEND: 'cloudflare',
      AGENT_JOURNAL_WORKER_URL: 'https://journal.example.workers.dev/',
      AGENT_JOURNAL_AUTH_TOKEN: token,
    }),
    {
      backend: 'cloudflare',
      workerUrl: 'https://journal.example.workers.dev',
      authToken: token,
    },
  );
});

test('journal runtime rejects unknown backends', () => {
  assert.throws(
    () => resolveAgentCycleJournalRuntimeConfig({ AGENT_JOURNAL_BACKEND: 'fallback' }),
    /must be either/,
  );
});

test('journal runtime rejects insecure or non-origin Worker URLs', () => {
  for (const workerUrl of [
    'http://journal.example.workers.dev',
    'https://user:pass@journal.example.workers.dev',
    'https://journal.example.workers.dev/v1',
    'https://journal.example.workers.dev?debug=1',
    'https://journal.example.workers.dev#fragment',
  ]) {
    assert.throws(
      () => resolveAgentCycleJournalRuntimeConfig({
        AGENT_JOURNAL_BACKEND: 'cloudflare',
        AGENT_JOURNAL_WORKER_URL: workerUrl,
        AGENT_JOURNAL_AUTH_TOKEN: token,
      }),
      /bare HTTPS origin|valid HTTPS/,
    );
  }
});

test('journal runtime rejects missing, short, or whitespace-padded tokens', () => {
  for (const authToken of ['', 'short', ` ${token}`, `${token} `]) {
    assert.throws(
      () => resolveAgentCycleJournalRuntimeConfig({
        AGENT_JOURNAL_BACKEND: 'cloudflare',
        AGENT_JOURNAL_WORKER_URL: 'https://journal.example.workers.dev',
        AGENT_JOURNAL_AUTH_TOKEN: authToken,
      }),
      /auth token/,
    );
  }
});
