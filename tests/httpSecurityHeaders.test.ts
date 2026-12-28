import assert from 'node:assert/strict';
import testCase from 'node:test';
import { applyHttpSecurityHeaders } from '../server/httpSecurityHeaders';

testCase('applies conservative browser security headers', () => {
  const headers = new Map<string, string>();
  applyHttpSecurityHeaders({
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value);
    },
  });

  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.equal(headers.get('x-frame-options'), 'DENY');
  assert.equal(headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');
  assert.equal(headers.get('x-permitted-cross-domain-policies'), 'none');
});

testCase('does not claim transport security that belongs to the TLS edge', () => {
  const headers = new Map<string, string>();
  applyHttpSecurityHeaders({ setHeader: (name, value) => headers.set(name.toLowerCase(), value) });
  assert.equal(headers.has('strict-transport-security'), false);
});
