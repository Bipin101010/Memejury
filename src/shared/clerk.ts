import { fnv1a } from './scoring.ts';
import type { CaseDefinition } from './types.ts';
import { CLERK_DATA_A } from './clerk-data-a.ts';
import { CLERK_DATA_B } from './clerk-data-b.ts';
import type { ClerkExhibit } from './clerk-types.ts';

export type { ClerkExhibit } from './clerk-types.ts';

export const CLERK_EXHIBITS: ClerkExhibit[] = [...CLERK_DATA_A, ...CLERK_DATA_B];

export function getClerkExhibitsForCase(
  caseDef: CaseDefinition,
  count = 4
): ClerkExhibit[] {
  if (CLERK_EXHIBITS.length === 0 || count <= 0) {
    return [];
  }
  const tagged = CLERK_EXHIBITS.filter((exhibit) => {
    if (!exhibit.tags || exhibit.tags.length === 0) {
      return true;
    }
    return (
      exhibit.tags.includes('all') || exhibit.tags.includes(caseDef.category)
    );
  });
  const pool = tagged.length > 0 ? tagged : CLERK_EXHIBITS;
  const scored = pool.map((exhibit, index) => ({
    exhibit,
    index,
    score: fnv1a(`${caseDef.id}:${exhibit.id}:${index}`),
  }));
  scored.sort((a, b) => {
    if (a.score !== b.score) {
      return a.score - b.score;
    }
    return a.index - b.index;
  });
  return scored.slice(0, Math.floor(count)).map((item) => item.exhibit);
}