import crypto from 'node:crypto';

export function isAuthorizedOpsRequest(
  authorizationHeader: string | undefined,
  expectedToken: string | undefined,
): boolean {
  const expected = expectedToken?.trim() ?? '';
  if (!expected || expected.length < 24) return false;
  const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader ?? '');
  if (!match) return false;
  const supplied = Buffer.from(match[1].trim(), 'utf8');
  const secret = Buffer.from(expected, 'utf8');
  return supplied.length === secret.length && crypto.timingSafeEqual(supplied, secret);
}
