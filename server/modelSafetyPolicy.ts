export function isSafetyCriticalReview(
  systemInstruction: string,
  prompt: string,
): boolean {
  return /fleet safety officer|safety review|go\s*\/\s*no-go|flight safety|safety-critical/i.test(
    `${systemInstruction}\n${prompt}`,
  );
}

export function shouldAllowOfflineDiagnosticFallback(
  allowOfflineFallback: boolean,
  systemInstruction: string,
  prompt: string,
): boolean {
  return allowOfflineFallback && !isSafetyCriticalReview(systemInstruction, prompt);
}
