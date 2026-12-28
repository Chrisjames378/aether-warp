export const DEFAULT_MAX_PROVIDER_ATTEMPTS = 4;
export const MAX_PROVIDER_ATTEMPTS = 12;

/** Returns whether another eligible provider may be invoked in this request. */
export function canAttemptProvider(attempted: number, maximum = DEFAULT_MAX_PROVIDER_ATTEMPTS): boolean {
  if (!Number.isSafeInteger(attempted) || attempted < 0) {
    throw new TypeError('Provider attempt count must be a non-negative safe integer.');
  }
  if (!Number.isSafeInteger(maximum) || maximum < 1 || maximum > MAX_PROVIDER_ATTEMPTS) {
    throw new TypeError(`Provider attempt limit must be an integer from 1 to ${MAX_PROVIDER_ATTEMPTS}.`);
  }
  return attempted < maximum;
}

/**
 * Budgeted ensemble stages currently cannot safely retry across providers:
 * rejected attempts do not expose trustworthy partial usage. Restrict them to
 * one provider attempt so a successful settlement covers all billable work;
 * a failed attempt is conservatively charged by settleFailure().
 */
export function resolveProviderAttemptLimit(maximum: number, workflowBudgeted: boolean): number {
  if (!Number.isSafeInteger(maximum) || maximum < 1 || maximum > MAX_PROVIDER_ATTEMPTS) {
    throw new TypeError(`Provider attempt limit must be an integer from 1 to ${MAX_PROVIDER_ATTEMPTS}.`);
  }
  return workflowBudgeted ? 1 : maximum;
}
