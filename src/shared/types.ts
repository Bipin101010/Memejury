export type CaseCategory =
  | 'School'
  | 'Gaming'
  | 'Tech'
  | 'Relationships'
  | 'Work'
  | 'Food'
  | 'Travel'
  | 'Internet'
  | 'Sports'
  | 'Animals'
  | 'Home'
  | 'Money';

export type Phase = 'submission' | 'voting' | 'final';

export type Session = 'day' | 'night';

export type SessionPhase = 'open' | 'sealed' | 'final';

export type Reaction = 'W' | 'L';

export type CaseDifficulty = 'mild' | 'spicy' | 'chaotic';

export type CaseDefinition = {
  id: string;
  title: string;
  scenario: string;
  category: CaseCategory;
  difficulty: CaseDifficulty;
  exhibit?: string;
  tags?: string[];
};

export type CaseTimeline = {
  dateKey: string;
  opensAt: number;
  submissionsCloseAt: number;
  verdictAt: number;
  phase: Phase;
  closesAt?: number;
  middayAt?: number;
};

export type SessionTimeline = {
  dateKey: string;
  session: Session;
  sessionId: string;
  opensAt: number;
  closesAt: number;
  sealedUntil: number;
  resultAt: number;
  phase: SessionPhase;
  canPost: boolean;
  canVote: boolean;
};

export type CertificateRecord = {
  sessionId: string;
  dateKey: string;
  caseId: string;
  caseTitle: string;
  captionId: string;
  caption: string;
  imageUrl?: string;
  imageAssetId?: string;
  imageAlt?: string;
  rank: number;
  title: string;
  level: number;
  levelTitle: string;
  aura: number;
  wins: number;
  losses: number;
  netScore: number;
  isChampion: boolean;
  resultAt: number;
};

export type CertificatesResponse = {
  status: 'ok';
  certificates: CertificateRecord[];
};

export type CaptionEntry = {
  id: string;
  caseId: string;
  dateKey: string;
  sessionId?: string;
  authorId: string;
  authorName: string;
  isClerk: boolean;
  text: string;
  imageUrl?: string;
  imageAssetId?: string;
  imageAlt?: string;
  createdAt: number;
  votes: number;
  wins?: number;
  losses?: number;
  netScore?: number;
  replyCount?: number;
  removed?: boolean;
  reportCount?: number;
  pointsAwarded?: number;
};

export type PublicCaption = {
  id: string;
  text: string;
  imageUrl?: string;
  imageAssetId?: string;
  imageAlt?: string;
  isClerk: boolean;
  isOwn?: boolean;
  votes?: number;
  wins?: number;
  losses?: number;
  netScore?: number;
  viewerReaction?: Reaction;
  replyCount?: number;
  rank?: number;
};

export type MemeReply = {
  id: string;
  captionId: string;
  authorName: string;
  text: string;
  imageUrl?: string;
  imageAlt?: string;
  createdAt: number;
};

export type RankedCaption = PublicCaption & {
  authorName: string;
  votes: number;
};

export type VerdictView = {
  caseId: string;
  dateKey: string;
  status: 'computed' | 'pending' | 'empty';
  champion?: PublicCaption & { authorName: string; votes: number };
  galleryFavorite?: PublicCaption & { authorName: string; votes: number };
  top: Array<PublicCaption & { authorName: string; votes: number; rank: number }>;
  totalVotes: number;
  submissionCount: number;
  judgeQuip: string;
  computedAt: number;
  tieBreakNote?: string;
  championIsClerk?: boolean;
  message?: string;
  runoffStage?: number;
  runoffEndsAt?: number;
  stage?: 'midday' | 'final';
  session?: Session;
  sessionId?: string;
};

export type AchievementView = {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlockedAt?: number;
};

export type PlayerView = {
  userId: string;
  username: string;
  xp: number;
  level: number;
  levelTitle: string;
  levelProgress: number;
  xpIntoLevel: number;
  xpForNext: number;
  wins: number;
  submissions: number;
  votesReceived: number;
  daysPlayed: number;
  streak: number;
  bestRank?: number;
  achievements: AchievementView[];
  todayRank?: number | null;
  aura?: number;
};

export type LeaderboardRow = {
  rank: number;
  userId: string;
  username: string;
  score: number;
  wins: number;
  streak: number;
  achievement?: string;
  isYou?: boolean;
  aura?: number;
};

export type LeaderboardResponse = {
  board: 'daily' | 'weekly' | 'all';
  label: string;
  rows: LeaderboardRow[];
  you?: LeaderboardRow | null;
  updatedAt: number;
  pending?: boolean;
  totalPlayers: number;
};

export type BattleCaption = {
  id: string;
  text: string;
  imageUrl?: string;
  imageAssetId?: string;
  imageAlt?: string;
  caseTitle?: string;
};

export type BattlePair = {
  battleId: string;
  left: BattleCaption;
  right: BattleCaption;
};

export type CaseView = {
  case: CaseDefinition;
  timeline: CaseTimeline;
  phase: Phase;
  serverNow: number;
  postId?: string;
  submission?: CaptionEntry | null;
  submissionCount: number;
  captionCount: number;
  totalVotes: number;
  hasVoted: boolean;
  ballot?: PublicCaption[];
  tallies?: Record<string, number>;
  losses?: Record<string, number>;
  verdict?: VerdictView | null;
  previous?: {
    dateKey: string;
    case: CaseDefinition;
    verdict: VerdictView | null;
  } | null;
  player?: PlayerView;
  streak: number;
  session?: Session;
  sessionId?: string;
  sessionPhase?: SessionPhase;
  canPost?: boolean;
  canVote?: boolean;
  closesAt?: number;
  resultAt?: number;
  middayAt?: number;
  middayVerdict?: VerdictView | null;
};

export type FunnelEvent =
  | 'app_ready'
  | 'case_viewed'
  | 'verdict_viewed'
  | 'share_clicked'
  | 'subscribe_clicked'
  | 'tour_started'
  | 'tour_completed'
  | 'caption_submitted'
  | 'vote_cast';
export type InitResponse = {
  type: 'init';
  userId?: string;
  username: string;
  subredditName?: string;
  postId?: string;
  isModerator: boolean;
  serverNow: number;
};

export type SubmitImageInput = {
  kind: 'library' | 'url' | 'data';
  assetId?: string;
  url?: string;
  dataUrl?: string;
};

export type SubmitCaptionRequest = {
  text: string;
  image?: SubmitImageInput;
  imageAlt?: string;
};

export type VoteRequest = {
  caseId: string;
  captionId: string;
  reaction?: Reaction;
};

export type ReplyRequest = {
  captionId: string;
  text: string;
  image?: SubmitImageInput;
  imageAlt?: string;
};

export type BattleVoteRequest = {
  battleId: string;
  winnerId: string;
};

export type ReportRequest = {
  captionId: string;
  reason: string;
};

export type ShareRequest = {
  kind: 'result' | 'verdict' | 'badge' | 'meme' | 'certificate';
  caseId?: string;
  captionId?: string;
  sessionId?: string;
  channel?: 'reddit' | 'external';
};

export type SubscribeRequest = {
  subscribe?: boolean;
};

export type RunoffVoteRequest = {
  dateKey: string;
  captionId: string;
};

export type RunoffVoteResponse = {
  status: 'ok';
  stage: number;
  endsAt: number;
};