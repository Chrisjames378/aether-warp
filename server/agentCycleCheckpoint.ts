/** Enforces a durable checkpoint before an autonomous cycle advances. */
export function persistAgentCycleCheckpoint(persist: () => void): void {
  try {
    persist();
  } catch (error) {
    throw new Error(
      'Autonomous cycle halted because its required checkpoint could not be persisted.',
      { cause: error },
    );
  }
}

/**
 * Applies a terminal journal snapshot only for the duration of its durable write.
 * If persistence fails, restore the prior in-memory checkpoint so later best-effort
 * state writes cannot accidentally publish an uncommitted terminal status.
 */
export function persistAgentCycleCheckpointWithRollback<T>(
  previous: T,
  next: T,
  assign: (value: T) => void,
  persist: () => void,
): void {
  assign(next);
  try {
    persistAgentCycleCheckpoint(persist);
  } catch (error) {
    assign(previous);
    throw error;
  }
}
