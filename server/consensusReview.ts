export type ConsensusReviewStatus = 'review_required' | 'no_obvious_conflict_detected';

export interface ConsensusReview {
  status: ConsensusReviewStatus;
  lexicalOverlap: number;
  primaryNumbers: string[];
  verifierNumbers: string[];
  unmatchedNumbers: string[];
  contradictionSignals: string[];
  limitation: string;
}

const CONTRADICTION_PAIRS: Array<[RegExp, RegExp, string]> = [
  [/\b(impossible|cannot|can't|not feasible|violates)\b/i, /\b(possible|feasible|can be achieved|is feasible)\b/i, 'Opposing feasibility language'],
  [/\b(unstable|instability|will fail)\b/i, /\b(stable|stability|will succeed)\b/i, 'Opposing stability language'],
  [/\b(unsafe|dangerous|harmful)\b/i, /\b(safe|harmless|low risk)\b/i, 'Opposing safety language'],
  [/\b(no evidence|unsupported|unverified)\b/i, /\b(proven|demonstrated|verified|confirmed)\b/i, 'Different evidence-strength claims'],
];

function meaningfulTokens(value: string): Set<string> {
  return new Set(
    (value.toLowerCase().match(/[a-z]{4,}/g) ?? [])
      .filter((token) => !['that', 'this', 'with', 'from', 'have', 'will', 'would', 'could', 'should', 'there', 'their', 'about'].includes(token)),
  );
}

function extractNumbers(value: string): string[] {
  return [...new Set(value.match(/[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?%?/gi) ?? [])].sort();
}

export function reviewConsensusOutputs(primary: string, verifier: string): ConsensusReview {
  const a = meaningfulTokens(primary);
  const b = meaningfulTokens(verifier);
  const union = new Set([...a, ...b]);
  const intersection = [...a].filter((token) => b.has(token));
  const lexicalOverlap = union.size ? Number((intersection.length / union.size).toFixed(3)) : 0;
  const primaryNumbers = extractNumbers(primary);
  const verifierNumbers = extractNumbers(verifier);
  const unmatchedNumbers = [
    ...primaryNumbers.filter((value) => !verifierNumbers.includes(value)).map((value) => `primary:${value}`),
    ...verifierNumbers.filter((value) => !primaryNumbers.includes(value)).map((value) => `verifier:${value}`),
  ];
  const contradictionSignals = CONTRADICTION_PAIRS
    .filter(([left, right]) => (left.test(primary) && right.test(verifier)) || (right.test(primary) && left.test(verifier)))
    .map(([, , label]) => label);
  const reviewRequired = contradictionSignals.length > 0 || (unmatchedNumbers.length >= 2 && lexicalOverlap >= 0.12);
  return {
    status: reviewRequired ? 'review_required' : 'no_obvious_conflict_detected',
    lexicalOverlap,
    primaryNumbers,
    verifierNumbers,
    unmatchedNumbers,
    contradictionSignals,
    limitation: 'Heuristic comparison only. Text overlap and numeric differences do not establish semantic agreement, factual correctness, or scientific validity; human and source-based review remain necessary.',
  };
}
