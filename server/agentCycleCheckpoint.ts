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
