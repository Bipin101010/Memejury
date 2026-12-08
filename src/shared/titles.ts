export type RankTitle = {
  minRank: number;
  maxRank: number;
  title: string;
  description: string;
  aura: boolean;
};

const PETITIONER_TITLE: RankTitle = {
  minRank: 20,
  maxRank: Number.POSITIVE_INFINITY,
  title: 'Petitioner',
  description: 'Here to make a case and earn a place on the docket.',
  aura: false,
};

export const RANK_TITLES: RankTitle[] = [
  {
    minRank: 1,
    maxRank: 1,
    title: 'Meme God',
    description: 'The final word in funny. One seat, no appeals.',
    aura: false,
  },
  {
    minRank: 2,
    maxRank: 2,
    title: 'Aura Overlord',
    description: 'Commands the room before the caption even lands.',
    aura: true,
  },
  {
    minRank: 3,
    maxRank: 3,
    title: 'Aura Demon',
    description: 'Turns quiet confidence into a courtroom hazard.',
    aura: true,
  },
  {
    minRank: 4,
    maxRank: 4,
    title: 'Aura King',
    description: 'Rules the daily docket with effortless presence.',
    aura: true,
  },
  {
    minRank: 5,
    maxRank: 5,
    title: 'Rizz Judge',
    description: 'Reads the room, rules the vote, never flinches.',
    aura: false,
  },
  {
    minRank: 6,
    maxRank: 6,
    title: 'Savage Supreme',
    description: 'Delivers the line everyone repeats tomorrow.',
    aura: false,
  },
  {
    minRank: 7,
    maxRank: 7,
    title: 'Aura Farmer',
    description: 'Grows influence one ruthless caption at a time.',
    aura: true,
  },
  {
    minRank: 8,
    maxRank: 8,
    title: 'Aura Merchant',
    description: 'Trades in momentum and always collects interest.',
    aura: true,
  },
  {
    minRank: 9,
    maxRank: 9,
    title: 'Chaos Lawyer',
    description: 'Files objections at the worst possible moment.',
    aura: false,
  },
  {
    minRank: 10,
    maxRank: 19,
    title: 'Courtroom Regular',
    description: 'A familiar face the jury expects to see.',
    aura: false,
  },
  PETITIONER_TITLE,
];

export function titleForRank(rank: number): RankTitle {
  const safeRank = Number.isFinite(rank) ? Math.max(1, Math.floor(rank)) : 20;
  for (const band of RANK_TITLES) {
    if (safeRank >= band.minRank && safeRank <= band.maxRank) {
      return band;
    }
  }
  return PETITIONER_TITLE;
}

export type SpecialTitle = {
  achievementId: string;
  title: string;
  hint: string;
};

export const SPECIAL_TITLES: SpecialTitle[] = [
  {
    achievementId: 'first_submission',
    title: 'Opening Statement',
    hint: 'Unlocked by submitting your first caption.',
  },
  {
    achievementId: 'five_submissions',
    title: 'Certified Yapster',
    hint: 'Unlocked by submitting five captions.',
  },
  {
    achievementId: 'dedicated_submitter',
    title: 'Big Brain Barrister',
    hint: 'Unlocked by submitting twenty-five captions.',
  },
  {
    achievementId: 'first_win',
    title: 'Case Closer',
    hint: 'Unlocked by winning your first daily verdict.',
  },
  {
    achievementId: 'ten_wins',
    title: 'Savage Supreme',
    hint: 'Unlocked by winning ten daily verdicts.',
  },
  {
    achievementId: 'fifty_votes',
    title: 'Meme Dealer',
    hint: 'Unlocked by receiving fifty votes across your captions.',
  },
  {
    achievementId: 'votes_magnet',
    title: 'Aura Farmer',
    hint: 'Unlocked by receiving two hundred fifty votes across your captions.',
  },
  {
    achievementId: 'three_day_streak',
    title: 'Courtroom Regular',
    hint: 'Unlocked by playing three days in a row.',
  },
  {
    achievementId: 'seven_day_streak',
    title: 'No Cap Judge',
    hint: 'Unlocked by playing seven days in a row.',
  },
  {
    achievementId: 'battle_rookie',
    title: 'Objection King',
    hint: 'Unlocked by winning your first caption battle.',
  },
  {
    achievementId: 'battle_champion',
    title: 'Ratio Reaper',
    hint: 'Unlocked by winning twenty-five caption battles.',
  },
  {
    achievementId: 'champion',
    title: 'Meme God',
    hint: 'Unlocked by topping the eligible daily verdict.',
  },
];

export function specialTitleForAchievement(
  id: string
): SpecialTitle | undefined {
  return SPECIAL_TITLES.find((special) => special.achievementId === id);
}
