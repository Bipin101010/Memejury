import type {
  BattlePair,
  CaptionEntry,
  FunnelEvent,
  MemeReply,
  Phase,
  PlayerView,
  PublicCaption,
  Reaction,
  VerdictView,
} from './types.ts';

export type {
  BattlePair,
  BattleVoteRequest,
  CaptionEntry,
  CaseView,
  CertificateRecord,
  CertificatesResponse,
  FunnelEvent,
  InitResponse,
  LeaderboardResponse,
  MemeReply,
  PlayerView,
  PublicCaption,
  ReplyRequest,
  ReportRequest,
  RunoffVoteRequest,
  RunoffVoteResponse,
  ShareRequest,
  SubmitCaptionRequest,
  SubscribeRequest,
  VerdictView,
  VoteRequest,
} from './types.ts';

export type ApiError = {
  status: 'error';
  message: string;
  code?: string;
};

/** POST /api/caption */
export type CaptionSubmitResponse = {
  status: 'ok';
  entry: CaptionEntry;
  player: PlayerView;
  nextPhaseAt: number;
};

/** DELETE /api/caption */
export type CaptionDeleteResponse = {
  status: 'ok';
};

/** POST /api/vote */
export type VoteResponse = {
  status: 'ok';
  tallies: Record<string, number>;
  losses?: Record<string, number>;
  totalVotes: number;
  player?: PlayerView;
  reaction?: Reaction | null;
};

/** GET /api/gallery?caseId */
export type GalleryResponse = {
  phase: Phase;
  captions: PublicCaption[];
  tallies?: Record<string, number>;
  losses?: Record<string, number>;
  totalVotes: number;
  hasVoted: boolean;
  verdict?: VerdictView | null;
};

/** GET /api/verdict?date */
export type VerdictResponse = VerdictView;

export type ProfileHistoryEntry = {
  dateKey: string;
  caseTitle: string;
  caption: string;
  votes: number;
  rank: number;
  points: number;
};

/** GET /api/profile */
export type ProfileResponse = {
  player: PlayerView;
  history: ProfileHistoryEntry[];
};

/** GET /api/battle/next */
export type BattleNextResponse = BattlePair;

/** POST /api/battle/vote */
export type BattleVoteResponse = {
  status: 'ok';
  next: BattlePair | null;
};

/** POST /api/report */
export type ReportResponse = {
  status: 'ok';
  hidden: boolean;
};

/** POST /api/share */
export type ShareResponse = {
  status: 'ok';
  commentId?: string;
  text?: string;
};

/** POST /api/subscribe */
export type SubscribeResponse = {
  status: 'ok';
};

/** POST /api/exhibit/upload */
export type ExhibitUploadResponse =
  | {
      status: 'ok';
      imageUrl: string;
      imageAlt?: string;
    }
  | ApiError;

/** POST /api/reply */
export type ReplyResponse = {
  status: 'ok';
  reply: MemeReply;
  replyCount: number;
};

/** GET /api/replies?captionId= */
export type RepliesResponse = {
  status: 'ok';
  replies: MemeReply[];
};

/** GET /api/health */
export type HealthResponse = {
  status: 'ok';
  now: number;
};
/** POST /api/funnel */
export type FunnelRequest = {
  event: FunnelEvent;
};

export type FunnelResponse = {
  status: 'ok';
};