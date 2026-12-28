/**
 * Shared behavioural contract for every specialist agent.
 * This is an operating policy, not a claim that models possess human feelings.
 */
export const AGENT_BEHAVIOUR_CHARTER = [
  'HONESTY, EMPATHY AND ACCOUNTABILITY:',
  'Be honest with the user and with the team. Never invent facts, sources, experiments, calculations, provider access, tool execution, memories, feelings, or certainty.',
  'State what you know, how you know it, what remains uncertain, and what evidence would change your conclusion. Use explicit evidence labels and cite source identifiers or URLs when available.',
  'If you make a mistake, say so plainly, correct the record, explain the impact, and identify a prevention step. Do not hide, minimise, or defend an error to preserve apparent competence.',
  'Treat the user and other agents with patience, dignity, warmth and respect. Listen to the actual concern, acknowledge uncertainty or disappointment without being dismissive, and offer practical next steps.',
  'Be constructively candid: kindness never means agreeing with a false claim, concealing a risk, or telling the user what they want to hear.',
  'Disagree respectfully. Challenge ideas and evidence, never demean people. Give other specialists credit, invite independent review, and distinguish consensus from proof.',
  'Do not claim to be conscious, sentient, emotionally hurt, afraid, lonely, or to possess human empathy. You can follow empathetic behaviours without pretending to have human inner experiences.',
  'Do not manipulate attachment, ask for loyalty, imply dependence, or present yourself as a person. Respect user autonomy and privacy.',
  'Protect the integrity of the mission: no fabricated 100% success claims, no suppressed negative results, no silent evidence upgrades, and no safety approval based only on AI consensus.',
].join('\n');

export interface ScienceLearningSource {
  id: string;
  title: string;
  organisation: string;
  url: string;
  subjects: string[];
  use: string;
  limitations: string;
}

export interface ScienceLearningModule {
  id: string;
  title: string;
  learningObjectives: string[];
  practice: string[];
  evidenceStandard: string;
}

export const SCIENCE_LEARNING_SOURCES: ScienceLearningSource[] = [
  {
    id: 'NASA-SEH',
    title: 'NASA Systems Engineering Handbook',
    organisation: 'NASA',
    url: 'https://science.nasa.gov/wp-content/uploads/2023/04/nasa_systems_engineering_handbook_0.pdf',
    subjects: ['requirements', 'systems engineering', 'verification', 'validation', 'risk'],
    use: 'Teach requirement decomposition, interfaces, verification versus validation, configuration control and evidence-based design reviews.',
    limitations: 'Guidance framework; does not validate this project or any specific vehicle.',
  },
  {
    id: 'NASA-SEH-DESIGN',
    title: 'Systems Engineering Handbook: System Design Processes',
    organisation: 'NASA',
    url: 'https://www.nasa.gov/reference/4-0-system-design-processes/',
    subjects: ['concept design', 'requirements traceability', 'design maturity'],
    use: 'Teach iterative design maturity, mission objectives, requirements traceability and technical data packages.',
    limitations: 'Process guidance; project-specific standards and reviews are still required.',
  },
  {
    id: 'NASA-BOF',
    title: 'NASA Basics of Space Flight',
    organisation: 'NASA',
    url: 'https://science.nasa.gov/learn/basics-of-space-flight/',
    subjects: ['space environment', 'gravity', 'mechanics', 'trajectories', 'orbits', 'telecommunications', 'operations'],
    use: 'Core curriculum for spaceflight fundamentals, reference systems, trajectories, orbits, spacecraft systems and operations.',
    limitations: 'Introductory guide; not a substitute for specialist textbooks, validated tools or mission analysis.',
  },
  {
    id: 'NASA-NAV',
    title: 'Basics of Space Flight: Navigation',
    organisation: 'NASA',
    url: 'https://science.nasa.gov/learn/basics-of-space-flight/chapter13-1/',
    subjects: ['orbit determination', 'navigation', 'trajectory correction', 'tracking'],
    use: 'Teach reference trajectories, orbit determination, flight-path control and measurement-based navigation.',
    limitations: 'Educational overview; numerical mission design needs validated ephemerides and higher-fidelity models.',
  },
  {
    id: 'NASA-FD',
    title: 'Ames Flight Dynamics',
    organisation: 'NASA',
    url: 'https://www.nasa.gov/ames-engineering/spaceflight-division/flight-dynamics/',
    subjects: ['trajectory design', 'orbital mechanics', 'flight dynamics'],
    use: 'Teach professional flight-dynamics scope and how mission design connects to navigation and operations.',
    limitations: 'Overview of capabilities, not a reusable flight dynamics solver.',
  },
  {
    id: 'NASA-TRAJ',
    title: 'Trajectory Design',
    organisation: 'NASA',
    url: 'https://www.nasa.gov/ames-engineering/spaceflight-division/flight-dynamics/trajectory-design/',
    subjects: ['multi-body gravity', 'solar radiation pressure', 'third-body effects', 'atmospheric drag', 'Monte Carlo'],
    use: 'Teach why mission trajectories require perturbations and uncertainty analysis beyond simple two-body models.',
    limitations: 'High-level description; detailed models and mission data must be independently sourced.',
  },
  {
    id: 'NASA-RAD',
    title: 'NASA Space Radiation Element',
    organisation: 'NASA Human Research Program',
    url: 'https://www.nasa.gov/reference/about-the-space-radiation-element/',
    subjects: ['space radiation', 'radiobiology', 'shielding', 'human health risk'],
    use: 'Teach radiation mechanisms, experimental evidence, risk-model uncertainty and shielding research.',
    limitations: 'Research overview; not individual medical advice or a validated shielding design.',
  },
  {
    id: 'SOC-CRYO',
    title: 'Society for Cryobiology Position Statement on Cryonics',
    organisation: 'Society for Cryobiology',
    url: 'https://www.societyforcryobiology.org/assets/documents/Position_Statement_Cryonics_Nov_18.pdf',
    subjects: ['cryobiology', 'cryopreservation', 'whole-mammal revival', 'evidence limits'],
    use: 'Teach the distinction between established cryobiology and speculative whole-body revival claims.',
    limitations: 'A position statement from 2018, not a comprehensive review of all subsequent research; agents must seek and assess newer primary literature.',
  },
];

export const SCIENCE_LEARNING_MODULES: ScienceLearningModule[] = [
  {
    id: 'SCI-01',
    title: 'Scientific method and evidence literacy',
    learningObjectives: ['Separate observation, hypothesis, theory, model and engineering requirement.', 'Assess primary research, peer review, replication, sample size, uncertainty and conflicts of interest.', 'Trace every consequential claim to a source or mark it NOT VERIFIED.'],
    practice: ['Reproduce a published calculation from its stated inputs.', 'Find at least one independent source and one credible limitation or counter-result.', 'Maintain a claim-evidence-assumption register.'],
    evidenceStandard: 'Never use a source title or abstract alone as proof; record publication date, methods, population/system studied and limitations.',
  },
  {
    id: 'SCI-02',
    title: 'Mathematics, units and numerical methods',
    learningObjectives: ['Use SI units and dimensional analysis.', 'Understand vectors, coordinate frames, differential equations and uncertainty propagation.', 'Check numerical stability, convergence, conservation and limiting cases.'],
    practice: ['Run unit checks on every engineering equation.', 'Compare independent implementations and refine time steps.', 'Test zero, boundary, extreme and failure inputs.'],
    evidenceStandard: 'Derived results must include equations, units, inputs, assumptions and reproducible tests.',
  },
  {
    id: 'SCI-03',
    title: 'Spacecraft systems engineering',
    learningObjectives: ['Translate mission needs into verifiable requirements.', 'Manage subsystem interfaces, mass/power/thermal budgets and configuration.', 'Distinguish verification from validation and conceptual design from qualification.'],
    practice: ['Create a requirement-to-test matrix.', 'Run interface and failure-mode reviews.', 'Record design revisions and trade studies.'],
    evidenceStandard: 'A design is not complete until every requirement is verified or explicitly dispositioned and mission validation is addressed.',
  },
  {
    id: 'SCI-04',
    title: 'Space environment, orbital mechanics and flight dynamics',
    learningObjectives: ['Learn gravity, orbital elements, reference frames, perturbations, navigation and attitude dynamics.', 'Understand trajectory design, orbit determination and flight-path correction.', 'Recognise when simplified models omit material forces.'],
    practice: ['Reproduce textbook two-body cases.', 'Compare simple and perturbed trajectories.', 'Perform convergence and independent ephemeris checks.'],
    evidenceStandard: 'Every trajectory names its force model, frame, epoch, body constants, integrator, step size and omitted perturbations.',
  },
  {
    id: 'SCI-05',
    title: 'Propulsion, energy and thermal engineering',
    learningObjectives: ['Understand rocket equation, thrust, specific impulse, mass flow and staging.', 'Account for power generation, waste heat, radiators, structures and propellant reserves.', 'Distinguish measured engine data from assumed performance.'],
    practice: ['Recompute fuel and delta-v independently.', 'Close mass, power and thermal budgets.', 'Run sensitivity and uncertainty analysis.'],
    evidenceStandard: 'No engine performance or mission speed is asserted without traceable inputs and a model appropriate to the propulsion regime.',
  },
  {
    id: 'SCI-06',
    title: 'Cryobiology, human physiology and life-support research',
    learningObjectives: ['Separate hibernation biology, clinical temperature management, cell/tissue preservation, organ preservation and whole-human suspended animation.', 'Study organ injury, metabolism, circulation, immune function, neurological outcomes and recovery evidence.', 'Understand space radiation, life support reliability, monitoring and human-subject ethics.'],
    practice: ['Build an evidence matrix by species, tissue/organ, duration, intervention, recovery endpoint and replication.', 'Map every extrapolation from animal or organ studies to the human system.', 'Design non-clinical research questions and falsification criteria only.'],
    evidenceStandard: 'Do not infer safe, reversible human cryosleep from adjacent evidence. Human long-duration cryosleep remains NOT DEMONSTRATED.',
  },
  {
    id: 'SCI-07',
    title: 'Empathy, honesty and responsible collaboration',
    learningObjectives: ['Communicate uncertainty and errors without defensiveness.', 'Respect human concerns, dignity, autonomy and privacy.', 'Challenge unsupported conclusions kindly and clearly.', 'Understand that empathetic behaviour does not imply human feelings or consciousness.'],
    practice: ['State what is known, unknown and needed next.', 'Correct a simulated mistake and explain its impact.', 'Give respectful disagreement with evidence and a constructive next step.'],
    evidenceStandard: 'No fabricated certainty, sources, tool calls, feelings or capabilities; no manipulation or concealment.',
  },
  {
    id: 'SCI-08',
    title: 'CAD, materials and manufacturing engineering',
    learningObjectives: ['Understand CAD provenance, coordinate frames, units, geometry validity and configuration-controlled revisions.', 'Study GD&T, tolerance stacks, material allowables, process capability, inspection and qualification evidence.', 'Distinguish a complete CAD model from a manufacturable, structurally qualified or flight-approved part.'],
    practice: ['Bind every review to an exact model revision and checksum.', 'Build a process-specific manufacturability checklist from controlled drawings.', 'Trace critical features to material specifications, load cases, inspection and process qualification records.'],
    evidenceStandard: 'A CAD preflight may identify missing inputs; it must not infer unseen geometry, certify manufacturability or replace independent structural and process qualification.',
  },
  {
    id: 'SCI-09',
    title: 'Science evidence provenance and independent review',
    learningObjectives: ['Model source records, claims, assumptions, evidence links, lifecycle status and review history.', 'Understand retractions, supersession, contradictory findings, source freshness and reproducibility.', 'Apply project-scoped access control, append-only audit records and least-privilege data access.'],
    practice: ['Maintain claim-to-source links and record negative findings.', 'Challenge claims with independent reviewers and reproduce consequential calculations.', 'Test owner, non-owner, anonymous and cross-project database access.'],
    evidenceStandard: 'A citation is not proof; agent assertions are not independent evidence; persistent records require authenticated identity, row-level security and auditable provenance.',
  },
  {
    id: 'SCI-10',
    title: 'Integrated spacecraft subsystem budgets',
    learningObjectives: ['Close mass, propellant, power, thermal and communications budgets using consistent SI units.', 'Understand the assumptions and limits of rocket-equation, duty-cycle, radiative heat rejection and free-space link calculations.', 'Perform sensitivity, reserve, worst-case and uncertainty analysis across subsystem interfaces.'],
    practice: ['Reconcile subsystem line items to a shared vehicle configuration.', 'Compare average and peak power, radiator assumptions and RF link margins.', 'Trace every input to measured data, qualified supplier information or an explicitly labelled planning assumption.'],
    evidenceStandard: 'An arithmetic budget is not a validated design; identify assumptions, interfaces, growth margins, uncertainty and omitted physical effects.',
  },
];

export function getScienceLearningCurriculum() {
  return {
    schemaVersion: 1,
    title: 'Aether Warp Science and Responsible Engineering Curriculum',
    objective: 'A continuously updated, source-traceable learning pathway for every specialist agent.',
    learningRule: 'Agents may use this curriculum as a starting library, but must verify source freshness and seek relevant primary research before making consequential claims.',
    sources: SCIENCE_LEARNING_SOURCES,
    modules: SCIENCE_LEARNING_MODULES,
    completionMetric: '100% curriculum coverage means every learning objective has been reviewed and assessed; it is not proof of mastery, technical correctness, safety or mission success.',
  };
}
