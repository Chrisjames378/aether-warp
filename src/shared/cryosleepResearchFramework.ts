/**
 * Evidence-aware research map for suspended-animation / cryobiology concepts.
 * This is a research-planning aid, not a clinical protocol or proof of feasibility.
 */
export type ResearchMaturity = 'established-adjacent-science' | 'early-research' | 'unsolved-human-application';
export interface CryosleepResearchWorkstream {
  id: string;
  title: string;
  maturity: ResearchMaturity;
  coreQuestion: string;
  requiredEvidence: string[];
  safetyBoundary: string;
}

export const CRYOSLEEP_RESEARCH_WORKSTREAMS: CryosleepResearchWorkstream[] = [
  {
    id: 'metabolic-suppression',
    title: 'Reversible metabolic suppression',
    maturity: 'early-research',
    coreQuestion: 'Can human metabolism be safely and reversibly reduced for long durations without irreversible injury?',
    requiredEvidence: ['Replicated mechanism studies', 'Dose-response and reversibility evidence', 'Long-duration organ-function outcomes'],
    safetyBoundary: 'No human hibernation or long-duration suspended-animation capability is established.',
  },
  {
    id: 'organ-protection',
    title: 'Whole-body organ protection',
    maturity: 'unsolved-human-application',
    coreQuestion: 'How could brain, heart, kidneys, liver and other tissues remain viable during prolonged low-metabolism states?',
    requiredEvidence: ['Organ-specific injury markers', 'Neurological function after recovery', 'Independent long-duration replication'],
    safetyBoundary: 'Success in isolated cells, organs or short-duration clinical cooling does not establish whole-human cryosleep.',
  },
  {
    id: 'rewarming',
    title: 'Controlled recovery and rewarming',
    maturity: 'unsolved-human-application',
    coreQuestion: 'Can a whole body return to normal function without thermal gradients, vascular injury or reperfusion damage?',
    requiredEvidence: ['Validated whole-body thermal models', 'Reproducible recovery outcomes', 'Long-term neurological and organ follow-up'],
    safetyBoundary: 'No validated human long-duration rewarming process exists.',
  },
  {
    id: 'muscle-bone',
    title: 'Muscle, bone and cardiovascular preservation',
    maturity: 'early-research',
    coreQuestion: 'Which countermeasures could limit deconditioning during prolonged inactivity or altered metabolism?',
    requiredEvidence: ['Long-duration comparative studies', 'Functional recovery metrics', 'Spaceflight-relevant validation'],
    safetyBoundary: 'Countermeasures for bed rest or microgravity are not evidence of suspended-animation feasibility.',
  },
  {
    id: 'immune-infection',
    title: 'Immune function and infection control',
    maturity: 'unsolved-human-application',
    coreQuestion: 'How would immune suppression, latent infection and wound response be monitored and managed?',
    requiredEvidence: ['Immune surveillance models', 'Infection-risk characterization', 'Validated emergency response pathways'],
    safetyBoundary: 'No operational cryosleep infection-management standard exists.',
  },
  {
    id: 'radiation',
    title: 'Radiation and long-duration exposure',
    maturity: 'early-research',
    coreQuestion: 'How would mission radiation exposure interact with tissue repair, altered metabolism and recovery?',
    requiredEvidence: ['Radiation transport model', 'Biological risk model', 'Shielding trade studies and uncertainty bounds'],
    safetyBoundary: 'Cryosleep would not itself shield a crew from ionizing radiation.',
  },
  {
    id: 'life-support',
    title: 'Autonomous life-support and monitoring',
    maturity: 'established-adjacent-science',
    coreQuestion: 'What fault-tolerant sensing, power, thermal control and medical telemetry would a future research system require?',
    requiredEvidence: ['Redundant sensor architecture', 'Fault-injection tests', 'Power-loss and recovery analysis'],
    safetyBoundary: 'Monitoring and life-support subsystems do not solve the underlying biological problem.',
  },
  {
    id: 'ethics-governance',
    title: 'Ethics, consent and mission governance',
    maturity: 'established-adjacent-science',
    coreQuestion: 'How would consent, incapacity, emergency wake-up, crew selection and mission abort decisions be governed?',
    requiredEvidence: ['Independent ethics review', 'Informed-consent framework', 'Emergency authority and abort criteria'],
    safetyBoundary: 'No crew deployment should be proposed without validated safety evidence and independent oversight.',
  },
];

export function createCryosleepResearchBrief(): {
  schemaVersion: 1;
  evidenceClass: 'research-roadmap-not-clinical-guidance';
  humanCryosleepStatus: 'not-demonstrated';
  aspirationalTarget: string;
  successMetric: string;
  workstreams: CryosleepResearchWorkstream[];
  decisionRule: string;
} {
  return {
    schemaVersion: 1,
    evidenceClass: 'research-roadmap-not-clinical-guidance',
    humanCryosleepStatus: 'not-demonstrated',
    aspirationalTarget: 'Investigate whether safe, reversible, long-duration human suspended animation can ever be demonstrated; do not assume the answer in advance.',
    successMetric: 'Aim for 100% traceability and review coverage of defined research questions, risks, assumptions and evidence gaps. This is a completeness target, not a 100% probability of success or proof of safety.',
    workstreams: CRYOSLEEP_RESEARCH_WORKSTREAMS.map((item) => ({ ...item, requiredEvidence: [...item.requiredEvidence] })),
    decisionRule: 'AI agents should pursue complete evidence coverage, compare literature, challenge hypotheses and propose non-clinical research questions. They must not convert an aspirational 100% target into a success probability or present an unvalidated intervention as safe, proven or suitable for human use.',
  };
}
