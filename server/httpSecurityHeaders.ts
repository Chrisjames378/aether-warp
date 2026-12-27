export interface HeaderWriter {
  setHeader(name: string, value: string): unknown;
}

/**
 * Conservative browser-facing headers that do not assume a particular
 * frontend asset policy or break the app's external engineering resources.
 * HSTS is deliberately handled by the trusted TLS edge, not inferred here.
 */
export function applyHttpSecurityHeaders(response: HeaderWriter): void {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
}
