import test from 'node:test';
import assert from 'node:assert/strict';
import { isAuthorizedOpsRequest } from '../server/opsAccess.ts';

test('ops endpoint requires a configured sufficiently long bearer token', () => {
  assert.equal(isAuthorizedOpsRequest('Bearer abc', 'abc'), false);
  assert.equal(isAuthorizedOpsRequest('Bearer 123456789012345678901234', undefined), false);
  assert.equal(isAuthorizedOpsRequest(undefined, '123456789012345678901234'), false);
});

test('ops endpoint accepts only the exact bearer token', () => {
  const token = 'a-long-random-operations-token-123456';
  assert.equal(isAuthorizedOpsRequest(`Bearer ${token}`, token), true);
  assert.equal(isAuthorizedOpsRequest(`Bearer ${token}x`, token), false);
  assert.equal(isAuthorizedOpsRequest(token, token), false);
});
