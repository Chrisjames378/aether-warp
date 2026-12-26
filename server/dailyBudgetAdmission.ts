export interface DailyBudgetReservationInput {
  dayKey: string;
  budgetUsd: number;
  spentUsd: number;
}

export interface DailyBudgetReservation {
  readonly reservedUsd: number;
  release(): void;
}

/**
 * Process-local admission lock for a single daily budget.
 *
 * The caller reserves the entire currently unspent balance before dispatch.
 * This intentionally serialises covered requests so concurrent calls cannot
 * each pass the same stale spend check. It is not a provider-side spend cap,
 * does not cover routes that do not use this ledger, and is not shared across
 * multiple server instances.
 */
export class DailyBudgetAdmissionLedger {
  private readonly active = new Map<symbol, { dayKey: string; reservedUsd: number }>();

  reserve(input: DailyBudgetReservationInput): DailyBudgetReservation | null {
    const { dayKey, budgetUsd, spentUsd } = input;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)
      || !Number.isFinite(budgetUsd) || budgetUsd < 0
      || !Number.isFinite(spentUsd) || spentUsd < 0) {
      throw new TypeError('Daily budget reservation inputs are invalid.');
    }

    const remainingUsd = Math.max(0, Number((budgetUsd - spentUsd).toFixed(4)));
    const alreadyReservedUsd = [...this.active.values()]
      .filter((reservation) => reservation.dayKey === dayKey)
      .reduce((total, reservation) => total + reservation.reservedUsd, 0);

    // Reserve the full remaining balance: only one covered dispatch can be
    // admitted at a time until its actual reported cost has been recorded.
    if (remainingUsd <= 0 || alreadyReservedUsd > 0
      || remainingUsd + alreadyReservedUsd > budgetUsd - spentUsd + 0.0000001) {
      return null;
    }

    const token = Symbol('daily-budget-reservation');
    this.active.set(token, { dayKey, reservedUsd: remainingUsd });
    let released = false;
    return Object.freeze({
      reservedUsd: remainingUsd,
      release: () => {
        if (released) return;
        released = true;
        this.active.delete(token);
      },
    });
  }

  getActiveReservationCount(dayKey?: string): number {
    return [...this.active.values()]
      .filter((reservation) => dayKey === undefined || reservation.dayKey === dayKey)
      .length;
  }
}
