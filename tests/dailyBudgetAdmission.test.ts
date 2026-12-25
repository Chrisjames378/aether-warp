import test from 'node:test';
import assert from 'node:assert/strict';
import { DailyBudgetAdmissionLedger } from '../server/dailyBudgetAdmission';

test('daily budget admission serialises concurrent requests against the same remaining balance', () => {
  const ledger = new DailyBudgetAdmissionLedger();
  const first = ledger.reserve({ dayKey: '2026-12-25', budgetUsd: 5, spentUsd: 1.25 });
  assert.ok(first);
  assert.equal(first.reservedUsd, 3.75);
  assert.equal(ledger.reserve({ dayKey: '2026-12-25', budgetUsd: 5, spentUsd: 1.25 }), null);
  assert.equal(ledger.getActiveReservationCount('2026-12-25'), 1);
});

test('daily budget admission can be released and the reservation is idempotent', () => {
  const ledger = new DailyBudgetAdmissionLedger();
  const reservation = ledger.reserve({ dayKey: '2026-12-25', budgetUsd: 5, spentUsd: 2 });
  assert.ok(reservation);
  reservation.release();
  reservation.release();
  assert.equal(ledger.getActiveReservationCount(), 0);
  assert.ok(ledger.reserve({ dayKey: '2026-12-25', budgetUsd: 5, spentUsd: 2 }));
});

test('reservations are isolated by UTC day key', () => {
  const ledger = new DailyBudgetAdmissionLedger();
  const today = ledger.reserve({ dayKey: '2026-12-25', budgetUsd: 5, spentUsd: 1 });
  const tomorrow = ledger.reserve({ dayKey: '2026-12-26', budgetUsd: 5, spentUsd: 1 });
  assert.ok(today);
  assert.ok(tomorrow);
  assert.equal(ledger.getActiveReservationCount(), 2);
  today.release();
  tomorrow.release();
});

test('daily budget admission rejects exhausted and invalid budgets', () => {
  const ledger = new DailyBudgetAdmissionLedger();
  assert.equal(ledger.reserve({ dayKey: '2026-12-25', budgetUsd: 5, spentUsd: 5 }), null);
  assert.equal(ledger.reserve({ dayKey: '2026-12-25', budgetUsd: 5, spentUsd: 6 }), null);
  assert.throws(
    () => ledger.reserve({ dayKey: 'invalid', budgetUsd: 5, spentUsd: 0 }),
    /inputs are invalid/,
  );
  assert.throws(
    () => ledger.reserve({ dayKey: '2026-12-25', budgetUsd: Number.NaN, spentUsd: 0 }),
    /inputs are invalid/,
  );
});
