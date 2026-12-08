import type { CaseCategory } from './types.ts';

export const APP_NAME = 'MEMEJURY';
export const APP_TAGLINE = 'Every meme deserves a verdict.';

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;
export const SUBMISSION_WINDOW_MS = 12 * HOUR_MS;
export const VOTING_WINDOW_MS = 12 * HOUR_MS;
export const CASE_WINDOW_MS = 24 * HOUR_MS;

export const SESSION_OPEN_MS = 11 * HOUR_MS + 58 * 60 * 1000;
export const SESSION_SEALED_MS = 2 * 60 * 1000;
export const SESSIONS_PER_DAY = 2;

export const CAPTION_MIN_LENGTH = 2;
export const CAPTION_MAX_LENGTH = 220;
export const CAPTION_MAX_REPEATED_RUN = 12;
export const CAPTION_ALL_CAPS_MIN_LENGTH = 30;
export const CAPTION_ALL_CAPS_MAX_RATIO = 0.8;

export const IMAGE_MAX_BYTES = 20 * 1024 * 1024;
export const IMAGE_MAX_DIMENSION = 1600;

export const CONTENT_POSTS_PER_UTC_DAY = 10;
export const CONTENT_POST_WINDOW_SECONDS = 86400;
export const CONTENT_POST_LIMIT_MESSAGE =
  'You can post up to 10 memes and replies combined per UTC day. Please try again tomorrow.';
export const CONTENT_POST_RATE_CODE = 'content_post_rate_limited';

export const SUBMIT_XP = 10;
export const VOTE_CAST_XP = 2;
export const VOTE_RECEIVED_POINTS = 1;
export const LOSSES_PER_CANCELLED_WIN = 5;
export const WIN_POINTS = [50, 20, 10] as const;
export const AURA_PER_SUBMISSION = 5;
export const AURA_PER_VOTE = 2;
export const AURA_PLACEMENT = [100, 50, 25] as const;
export const AURA_LAST_PLACE = -10;
export const BATTLE_WIN_POINTS = 2;
export const BATTLE_DAILY_CAP = 10;

export type LevelDefinition = {
  level: number;
  minXp: number;
  title: string;
};

export const LEVEL_THRESHOLDS: readonly LevelDefinition[] = [
  { level: 1, minXp: 0, title: 'Lurker in the Gallery' },
  { level: 2, minXp: 50, title: 'Petitioner' },
  { level: 3, minXp: 150, title: 'Jury Rookie' },
  { level: 4, minXp: 300, title: 'Brief Writer' },
  { level: 5, minXp: 500, title: 'Cross-Examiner' },
  { level: 6, minXp: 800, title: 'Case Cracker' },
  { level: 7, minXp: 1200, title: 'Courtroom Regular' },
  { level: 8, minXp: 1700, title: 'Meme Advocate' },
  { level: 9, minXp: 2400, title: 'Chief Justice of Chaos' },
  { level: 10, minXp: 3200, title: 'Legend of the Docket' },
];

export type AchievementDefinition = {
  id: string;
  name: string;
  description: string;
  icon: string;
};

export const ACHIEVEMENT_CATALOG: readonly AchievementDefinition[] = [
  {
    id: 'first_submission',
    name: 'Opening Statement',
    description: 'Submit your first caption to the court.',
    icon: 'ðŸ“',
  },
  {
    id: 'five_submissions',
    name: 'Repeat Offender',
    description: 'Submit five captions.',
    icon: 'ðŸ—‚ï¸',
  },
  {
    id: 'dedicated_submitter',
    name: 'Docket Regular',
    description: 'Submit twenty-five captions.',
    icon: 'ðŸ“š',
  },
  {
    id: 'first_win',
    name: 'Case Closed',
    description: 'Win your first daily verdict.',
    icon: 'ðŸ†',
  },
  {
    id: 'ten_wins',
    name: 'Winning Streak',
    description: 'Win ten daily verdicts.',
    icon: 'ðŸ‘‘',
  },
  {
    id: 'fifty_votes',
    name: 'Crowd Favorite',
    description: 'Receive fifty votes across your captions.',
    icon: 'â¤ï¸',
  },
  {
    id: 'votes_magnet',
    name: 'Vote Magnet',
    description: 'Receive two hundred fifty votes across your captions.',
    icon: 'ðŸ§²',
  },
  {
    id: 'three_day_streak',
    name: 'Three Day Docket',
    description: 'Play three days in a row.',
    icon: 'ðŸ”¥',
  },
  {
    id: 'seven_day_streak',
    name: 'Week of Wonders',
    description: 'Play seven days in a row.',
    icon: 'ðŸŒŸ',
  },
  {
    id: 'battle_rookie',
    name: 'First Duel',
    description: 'Win your first caption battle.',
    icon: 'âš”ï¸',
  },
  {
    id: 'battle_champion',
    name: 'Duel Specialist',
    description: 'Win twenty-five caption battles.',
    icon: 'ðŸ›¡ï¸',
  },
  {
    id: 'champion',
    name: 'Champion of the Day',
    description: 'Top the eligible daily verdict.',
    icon: 'ðŸŽ–ï¸',
  },
];

export const CASE_CATEGORIES: readonly CaseCategory[] = [
  'School',
  'Gaming',
  'Tech',
  'Relationships',
  'Work',
  'Food',
  'Travel',
  'Internet',
  'Sports',
  'Animals',
  'Home',
  'Money',
];

export const BROADCAST_JUDGE_QUIPS: readonly string[] = [
  'Court is now in session. Please keep your memes brief.',
  'The jury has reviewed the evidence and requests snacks.',
  'Objection noted. The court will consult the group chat.',
  'This docket is adjourned until the vibes improve.',
  'The clerk reminds everyone that captions are not legal advice.',
  'Order in the thread. The judge is reading every caption twice.',
  'The defense rests. The defense also forgot its slides.',
  'The prosecution would like to submit one very loud meme.',
  'The court finds this situation extremely relatable.',
  'No appeals will be heard before the coffee arrives.',
  'The gavel has spoken. The gavel is also a potato.',
  'Please direct all complaints to the suggestion box in the lobby.',
  'The judge has consulted the ancient scrolls, also known as the comments.',
  'Today we learned that chaos is a valid legal strategy.',
  'The court appreciates your patience and your questionable taste.',
  'The record will show that everyone tried their best.',
  'The jury is deadlocked between funny and deeply cursed.',
  'A moment of silence for the captions that almost made it.',
  'The clerk has filed the paperwork under "later."',
  'The judge would like to remind the court that snacks are not evidence.',
  'This verdict was reviewed by a panel of extremely online peers.',
  'The court recognizes the brave soul who posted first.',
  'All rise for the honorable caption of the day.',
  'The docket has been updated. The vibes remain under review.',
  'The judge is taking a five minute recess to recover from that one.',
  'Court dismissed. Please meme responsibly on your way out.',
];