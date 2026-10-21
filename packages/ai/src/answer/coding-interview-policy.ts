/**
 * M23 — Coding Mode policy.
 * Deterministic coding-question recognition + interview coding solution guidance.
 * No extra model call; M15 remains authoritative for eligibility.
 * Does not implement M24 debugging, code execution, or screen/vision workflows.
 */

import { isBehavioralQuestion } from './behavioral-interview-policy.js';
import {
  inferTechnicalInterviewLevel,
  type TechnicalInterviewLevel,
  type TechnicalProfileContextView,
} from './technical-interview-policy.js';

export type CodingQuestionShape =
  'implement' | 'optimize' | 'complexity' | 'explain' | 'code_only' | 'dry_run' | 'general_coding';

export type CodingLanguageHint =
  | 'python'
  | 'typescript'
  | 'javascript'
  | 'java'
  | 'cpp'
  | 'go'
  | 'csharp'
  | 'rust'
  | 'kotlin'
  | 'unspecified';

const CODING_CUE_RE =
  /\b(implement|write (a |an |the )?(js |javascript |python |typescript |java |go |rust )?(function|method|class|program|solution)|code (a |an |the )?|solve|algorithm|return the|find (the |two |all )?|reverse (a |the )?|detect (a |the )?|merge overlapping|traverse|shortest path|dynamic programming|data structure|leetcode|hackerrank|live coding|coding (problem|challenge|interview|exercise)|pseudocode|time and space complexity|big[- ]?o|optimize (this|the|it)|make it (faster|more efficient)|what is the complexity|dry[- ]?run|walk (me )?through (the )?(code|algorithm))\b/i;

/** Explicit asks for a concrete code/SQL artifact (not just conceptual discussion). */
const CODING_ARTIFACT_ASK_RE =
  /\b(live coding|write (a |an |the )?(js |javascript |python |typescript |java |go |rust )?(function|method|class|program|solution|query)|implement (a |an |the )?(function|method|class|solution|algorithm)|code (only|a |an |the )|sql (query|statement)|return (the )?(pair|indices|array|list)|fix (this|the) (code|bug|function)|complete (the|this) (function|implementation))\b/i;

const CODING_TOPIC_RE =
  /\b(array|hash\s?map|hash\s?set|string|substring|palindrome|linked\s?list|binary tree|bst|graph|dfs|bfs|heap|priority queue|stack|queue|interval|recursion|backtrack|greedy|two[- ]?pointer|sliding window|binary search|sort(?:ing)?|trie|union[- ]?find|topological|knapsack|dp\b|dynamic programming|kth largest|non[- ]?repeating|cycle detection)\b/i;

const OPTIMIZE_RE =
  /\b(optimize|make it (faster|more efficient)|improve (the )?(runtime|complexity|space)|better than o\(|reduce (time|space))\b/i;
const COMPLEXITY_RE =
  /\b(what is the (time|space|time and space) complexity|big[- ]?o|time complexity|space complexity|auxiliary space|amortized)\b/i;
const EXPLAIN_RE =
  /\b(explain (the )?(approach|algorithm|solution|code)|how does (this|the) (work|algorithm)|why (does|is) (this|it)|correctness|invariant|proof)\b/i;
const CODE_ONLY_RE = /\b(code only|just (the )?code|only (the )?code|no explanation)\b/i;
const DRY_RUN_RE =
  /\b(dry[- ]?run|walk (me )?through|trace (the )?(code|algorithm)|step through)\b/i;

const LANGUAGE_RULES: readonly {
  readonly language: CodingLanguageHint;
  readonly pattern: RegExp;
}[] = [
  { language: 'python', pattern: /\b(python|py)\b/i },
  { language: 'typescript', pattern: /\b(typescript|ts)\b/i },
  { language: 'javascript', pattern: /\b(javascript|js(?!\w)|node\.?js)\b/i },
  { language: 'java', pattern: /\bjava\b/i },
  { language: 'cpp', pattern: /\b(c\+\+|cpp|cplusplus)\b/i },
  { language: 'go', pattern: /\b(golang|go lang|\bgo\b)\b/i },
  { language: 'csharp', pattern: /\b(c#|csharp|c sharp)\b/i },
  { language: 'rust', pattern: /\brust\b/i },
  { language: 'kotlin', pattern: /\bkotlin\b/i },
];

/**
 * Deterministic check: does this ask for a coding/algorithm solution or related analysis?
 * Used for coding mode and for cross-mode coding-artifact requests.
 */
export function isCodingQuestion(questionText: string): boolean {
  const q = questionText.trim();
  if (!q) {
    return false;
  }
  if (isBehavioralQuestion(q) && !CODING_CUE_RE.test(q) && !CODING_TOPIC_RE.test(q)) {
    return false;
  }
  // Avoid forcing architecture/system-design prompts into coding mode.
  if (
    /\b(design (a|an|the) (url|rate|chat|notification|feed|cache|queue|system)|system design|capacity estimat|qps)\b/i.test(
      q,
    ) &&
    !CODING_CUE_RE.test(q)
  ) {
    return false;
  }
  if (CODING_CUE_RE.test(q) || CODING_TOPIC_RE.test(q)) {
    return true;
  }
  return false;
}

export function classifyCodingQuestionShape(questionText: string): CodingQuestionShape | null {
  if (!isCodingQuestion(questionText)) {
    return null;
  }
  if (CODE_ONLY_RE.test(questionText)) {
    return 'code_only';
  }
  if (COMPLEXITY_RE.test(questionText) && !/\b(implement|write|code)\b/i.test(questionText)) {
    return 'complexity';
  }
  if (OPTIMIZE_RE.test(questionText)) {
    return 'optimize';
  }
  if (DRY_RUN_RE.test(questionText) && !/\b(implement|write a function)\b/i.test(questionText)) {
    return 'dry_run';
  }
  if (EXPLAIN_RE.test(questionText) && !/\b(implement|write|code)\b/i.test(questionText)) {
    return 'explain';
  }
  if (
    /\b(implement|write|code|solve|return the|find |reverse |merge |detect |traverse)\b/i.test(
      questionText,
    )
  ) {
    return 'implement';
  }
  return 'general_coding';
}

export function detectCodingLanguageHint(questionText: string): CodingLanguageHint {
  for (const rule of LANGUAGE_RULES) {
    if (rule.pattern.test(questionText)) {
      return rule.language;
    }
  }
  return 'unspecified';
}

/**
 * True when the interviewer explicitly asked for runnable code / SQL / a live-coding solution.
 * Used so M17 still injects coding guidance outside conversationMode=coding (e.g. technical_interview).
 */
export function requiresCodingSolutionArtifact(questionText: string): boolean {
  if (!isCodingQuestion(questionText)) {
    return false;
  }
  const shape = classifyCodingQuestionShape(questionText);
  if (shape === 'implement' || shape === 'code_only' || shape === 'optimize') {
    return true;
  }
  return CODING_ARTIFACT_ASK_RE.test(questionText);
}

function levelGuidance(level: TechnicalInterviewLevel): string {
  switch (level) {
    case 'junior':
      return 'Level calibration (from user-provided role context only): junior — clear approach, correct complete code, basic edge cases, and straightforward Big-O. Avoid inventing advanced interview war stories.';
    case 'mid':
      return 'Level calibration (from user-provided role context only): mid-level — defensible algorithm, relevant edge cases, and accurate complexity with brief trade-off notes when useful.';
    case 'senior':
      return 'Level calibration (from user-provided role context only): senior — justify the approach against constraints, mention meaningful alternatives briefly, and keep complexity precise. Stay experience-independent unless authorized profile facts support a personal claim.';
    case 'staff':
      return 'Level calibration (from user-provided role context only): staff — emphasize invariants, constraint-driven choices, and clear trade-offs. Do not invent production incident anecdotes.';
    default:
      return 'Level calibration: unspecified — match depth to problem difficulty and response style; do not invent seniority or language proficiency.';
  }
}

function shapeGuidance(shape: CodingQuestionShape): string {
  switch (shape) {
    case 'code_only':
      return 'Shape hint: code-only — MUST include complete runnable code in a fenced block with a language tag; keep explanation to at most one short approach line.';
    case 'complexity':
      return 'Shape hint: complexity-only — explain time and auxiliary-space Big-O for the current/implied solution with the operations that drive those bounds; do not dump an unrelated new implementation unless needed for clarity.';
    case 'optimize':
      return 'Shape hint: optimization follow-up — retain original constraints; improve with a defensible algorithmic reason; include the improved complete fenced code; contrast prior vs improved complexity; do not claim improvement without structure that supports it.';
    case 'dry_run':
      return 'Shape hint: dry-run — walk through important state changes on a small example consistent with the algorithm; label results as illustrative unless actually executed.';
    case 'explain':
      return 'Shape hint: explanation — focus on approach/correctness/complexity; include code only if it materially helps.';
    case 'implement':
      return 'Shape hint: implementation — REQUIRED artifact: complete runnable code in a fenced language block (not pseudocode-only, not explanation-only). Preferred order: brief approach → fenced code → essential correctness/edge cases → matching Big-O. An answer that only narrates the algorithm without the requested implementation is incorrect.';
    default:
      return 'Shape hint: general coding — answer the actual request; when the prompt asks to write/implement code, include complete fenced code; do not force a full implement template onto a purely conceptual coding question.';
  }
}

function languageGuidance(language: CodingLanguageHint): string {
  if (language === 'unspecified') {
    return 'Language: none specified — use a common interview language suitable for the problem (Python is a reasonable default) or briefly note the choice. Do not invent a language preference from the user profile. Preserve the chosen language on follow-ups unless the user changes it.';
  }
  return `Language: the prompt indicates ${language} — generate syntactically plausible ${language} using idioms appropriate to that language. Preserve this language on follow-ups unless the user changes it.`;
}

/**
 * Prompt guidance for M17 when coding mode is active or a coding artifact is explicitly requested.
 * Returns null when the question should keep ordinary non-coding answer behavior.
 */
export function buildCodingInterviewGuidance(options: {
  readonly questionText: string;
  readonly profileContext?: TechnicalProfileContextView | null;
}): string | null {
  const q = options.questionText.trim();
  if (!q) {
    return null;
  }

  if (isBehavioralQuestion(q) && !isCodingQuestion(q)) {
    return [
      'Coding interview policy (M23):',
      'This question asks for a personal past experience rather than a coding problem.',
      'Do NOT invent employers, projects, metrics, or autobiographical anecdotes.',
      'Do NOT apply Behavioral STAR storytelling here — that belongs to behavioral_interview mode.',
      'Do NOT force a coding implementation. Answer honestly without fabricating personal experience.',
    ].join('\n');
  }

  if (!isCodingQuestion(q)) {
    return null;
  }

  const shape = classifyCodingQuestionShape(q) ?? 'general_coding';
  const language = detectCodingLanguageHint(q);
  const level = inferTechnicalInterviewLevel(options.profileContext ?? null);
  const artifactRequired = requiresCodingSolutionArtifact(q);

  return [
    'Coding interview policy (M23):',
    'Answer a coding/algorithm interview question with a defensible solution the candidate can explain aloud — not a canned lookup answer.',
    'Identify required behavior, inputs/outputs, constraints, edge cases, and whether the ask is code, explanation, optimization, dry-run, complexity, or a combination. Address every substantive clause.',
    'Respect stated signatures, formats, languages, and constraints. Do not invent constraints that change the algorithm. State a brief assumption when non-blocking details are missing; ask for clarification only when ambiguity would materially change the solution.',
    'Select an established correct algorithm appropriate to constraints; prefer clarity over cleverness. Avoid unjustified brute force when a standard better approach exists; avoid over-optimization without reason.',
    artifactRequired
      ? 'MUST produce complete, coherent runnable code matching the requested language/interface in a fenced block — explanation alone is not enough when the interviewer asked to write/implement a function, query, or live-coding solution. Include necessary imports/scaffolding; no ellipsis placeholders for required logic; consistent names/types/control flow. Pseudocode alone is insufficient when a language was named.'
      : 'Produce complete, coherent code (or clearly labeled pseudocode) matching the interface: necessary imports/scaffolding, no ellipsis placeholders for required logic, consistent names/types/control flow.',
    'The desktop answer panel renders plain text (whitespace preserved). Put code in a fenced block with a language tag when known (```python, ```javascript, ```typescript, etc.). Do not claim syntax highlighting or execution.',
    'Keep approach, code, example walkthrough, and Big-O consistent. Distinguish auxiliary space from total input space; include recursion-stack space when material; qualify worst/average/amortized when that distinction matters.',
    'Cover relevant edge cases proportionately (empty/minimal inputs, duplicates, boundaries, null trees/lists, cycles/disconnected graphs, overflow, etc.) — do not enumerate every possible case for simple problems.',
    'Never claim code was compiled, executed, benchmarked, or tested unless that actually happened. Present examples/expected outputs as illustrative walkthroughs. Do not invent measured runtime/memory.',
    'Do not invent the user’s personal coding projects or achievements. Do not start a debugging root-cause workflow (M24), system-design capacity exercise (M22), or code-execution sandbox.',
    'Adapt structure to the request: code-only stays tight; complexity-only focuses on bounds; optimization explains the actual improvement. Compress under concise style without dropping required code or essential constraints.',
    'Internally verify consistency before answering, but do not expose private chain-of-thought — give a concise user-facing approach and correctness notes only.',
    shapeGuidance(shape),
    languageGuidance(language),
    levelGuidance(level),
  ].join('\n');
}
