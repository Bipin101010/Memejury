import type { PublicCaption } from '../shared/types';

export type UserRef = {
  userId: string;
  username: string;
};

export type CaseMeta = {
  caseId: string;
  sessionId?: string;
  dateKey?: string;
  createdAt: number;
  postId?: string;
  juryCommentAt?: number;
  demoJuryCommentAt?: number;
  verdictCommentId?: string;
  demoVerdictCommentId?: string;
  verdictComputedAt?: number;
  runoffStage?: number;
  runoffStartedAt?: number;
  runoffEndsAt?: number;
  runoffCandidates?: string[];
  runoffNoticeAt?: number;
};

export type PlayerProfile = {
  userId: string;
  username: string;
  xp: number;
  aura: number;
  wins: number;
  submissions: number;
  votesReceived: number;
  daysPlayed: number;
  streak: number;
  lastPlayedDate: string;
  bestRank?: number;
  battleWins: number;
  createdAt: number;
  updatedAt: number;
};

export type CaseHistoryEntry = {
  dateKey: string;
  sessionId?: string;
  caseId: string;
  caseTitle: string;
  captionId: string;
  caption: string;
  votes: number;
  rank: number;
  points: number;
  isChampion: boolean;
  computedAt: number;
};

export type AwardSpec = {
  points: number;
  aura?: number;
  submissions?: number;
  wins?: number;
  votesReceived?: number;
  daysPlayed?: number;
  streak?: number;
  bestRank?: number;
  battleWins?: number;
  weeklyWeek: string;
  daily?: {
    dateKey: string;
    votes: number;
  };
};

export type VerdictTopEntry = PublicCaption & {
  authorName: string;
  votes: number;
  rank: number;
};

export type CourtClockResult = {
  dateKey: string;
  sessionId?: string;
  postId?: string;
  createdPost: boolean;
  juryAnnounced: boolean;
  verdictComputed: boolean;
  demoPostId?: string;
  errors: string[];
};
