export type LeaderboardBoard = 'daily' | 'weekly' | 'all';

export const keys = {
  caseMeta: (date: string): string => `case:${date}:meta`,
  caseCaptions: (date: string): string => `case:${date}:captions`,
  caseSubmitted: (date: string): string => `case:${date}:submitted`,
  caseVoters: (date: string): string => `case:${date}:voters`,
  caseTally: (date: string): string => `case:${date}:tally`,
  caseLosses: (date: string): string => `case:${date}:losses`,
  caseReactions: (date: string, userId: string): string =>
    `case:${date}:reactions:${userId}`,
  caseReplies: (date: string, captionId: string): string =>
    `case:${date}:replies:${captionId}`,
  caseReplyAuthors: (date: string, captionId: string): string =>
    `case:${date}:replyAuthors:${captionId}`,
  caseReplyCounts: (date: string): string => `case:${date}:replyCounts`,
  caseTotalVotes: (date: string): string => `case:${date}:totalVotes`,
  caseVerdict: (date: string): string => `case:${date}:verdict`,
  caseRunoffVotes: (date: string): string => `case:${date}:runoffVotes`,
  player: (userId: string): string => `user:${userId}:player`,
  achievements: (userId: string): string => `user:${userId}:achievements`,
  certificates: (userId: string): string => `user:${userId}:certificates`,
  played: (userId: string): string => `user:${userId}:played`,
  cases: (userId: string): string => `user:${userId}:cases`,
  awards: (userId: string): string => `user:${userId}:awards`,
  lbAll: (): string => 'lb:all',
  lbWeekly: (week: string): string => `lb:weekly:${week}`,
  lbDaily: (date: string): string => `lb:daily:${date}`,
  reportUsers: (date: string): string => `report:${date}:users`,
  reportCounts: (date: string): string => `report:${date}:counts`,
  rate: (action: string, userId: string, bucket: string): string =>
    `rate:${action}:${userId}:${bucket}`,
  cacheLb: (board: LeaderboardBoard, label: string): string =>
    `cache:lb:${board}:${label}`,
  funnel: (date: string): string => `funnel:${date}`,
  demoPost: (): string => 'demo:postId',
  lock: (name: string): string => `lock:${name}`,
};

export type Keys = typeof keys;
