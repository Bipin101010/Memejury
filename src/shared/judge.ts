import { JUDGE_QUIPS_A } from './judge-data-a.ts';
import { JUDGE_QUIPS_B } from './judge-data-b.ts';

/**
 * Content agent: fill JUDGE_QUIPS with original, inclusive verdict lines.
 * getJudgeQuip() stays stable for a given seed even while the list is empty.
 */
export const JUDGE_QUIPS: string[] = [...JUDGE_QUIPS_A, ...JUDGE_QUIPS_B];

export const JUDGE_FALLBACK_QUIP =
  'The court has reviewed the docket and finds this verdict legally chaotic.';

export const JUDGE_NAME = 'Judge Bea Verdict';
export const PROSECUTOR_NAME = 'August Grimm';
export const DEFENSE_NAME = 'Mara Dove';
export const CLERK_NAME = 'Clerk Writs';
export const JURY_NAME = 'The Twelve';

export const JUDGE_BIO =
  'The Honorable Bea Verdict has presided over MEMEJURY long enough to know that justice is mostly vibes with a paper trail. She runs a tight gavel, keeps a spare sense of humor under the bench, and has never met a dramatic pause she could not stretch into a commercial break.';

export const PROSECUTOR_BIO =
  'August Grimm argues every case like the fate of the internet depends on it, which, in his defense, he genuinely believes. He cross-examines punchlines with surgical precision and keeps a tiny notebook of comebacks for later.';

export const DEFENSE_BIO =
  'Mara Dove defends the underdog caption with a warm smile, a razor-sharp objection, and an uncanny ability to find the one juror who laughed. She has never lost a case she could describe as misunderstood art.';

export const CLERK_BIO =
  'Clerk Writs keeps the docket spotless, files every exhibit before anyone can blink, and quietly corrects the grammar in the margins. The rumor that the clerk writes the best captions in the building remains unconfirmed but widely believed.';

export function getJudgeQuip(seed: number): string {
  if (JUDGE_QUIPS.length === 0) {
    return JUDGE_FALLBACK_QUIP;
  }
  const normalized = Math.abs(Math.trunc(seed));
  const index = normalized % JUDGE_QUIPS.length;
  return JUDGE_QUIPS[index] ?? JUDGE_FALLBACK_QUIP;
}
