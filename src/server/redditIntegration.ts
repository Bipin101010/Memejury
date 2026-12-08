import { context, reddit } from '@devvit/web/server';
import { getCaseForDate } from '../shared/cases';
import type { CaseDefinition, VerdictView } from '../shared/types';

export type CurrentUserInfo = {
  userId?: string;
  username?: string;
  isModerator: boolean;
};

type DailyPostResult = {
  postId: string;
  url: string;
};

type CommentParentId = Parameters<typeof reddit.submitComment>[0]['id'];
type FlairTextColor = Parameters<typeof reddit.setUserFlair>[0]['textColor'];

// The SDK requires branded t1_/t3_ thing ids; callers store plain strings.
function asCommentParentId(id: string): CommentParentId {
  return id as CommentParentId;
}

// The SDK narrows flair text colors to dark/light; this module accepts strings.
function asFlairTextColor(value: string): FlairTextColor {
  return value as FlairTextColor;
}

export async function getCurrentUserInfo(): Promise<CurrentUserInfo> {
  const userId = context.userId;
  let username = context.username;

  try {
    if (username === undefined) {
      username = await reddit.getCurrentUsername();
    }
  } catch {
    username = undefined;
  }

  let isModerator: boolean;
  try {
    const currentUser = await reddit.getCurrentUser();
    const permissions = currentUser?.modPermissions.get(
      context.subredditName
    );
    isModerator = permissions !== undefined && permissions.length > 0;
  } catch {
    isModerator = false;
  }

  const info: CurrentUserInfo = { isModerator };
  if (userId !== undefined) {
    info.userId = userId;
  }
  if (username !== undefined) {
    info.username = username;
  }
  return info;
}

export async function setUserFlairSafe(
  username: string,
  text: string,
  backgroundColor: string,
  textColor: string
): Promise<boolean> {
  if (!username || !context.subredditName) {
    return false;
  }

  try {
    await reddit.setUserFlair({
      subredditName: context.subredditName,
      username,
      text,
      backgroundColor,
      textColor: asFlairTextColor(textColor),
    });
    return true;
  } catch {
    return false;
  }
}

export async function createDailyPost(
  caseDef: CaseDefinition,
  dateKey: string
): Promise<DailyPostResult | undefined> {
  void dateKey;

  try {
    const post = await reddit.submitCustomPost({
      subredditName: context.subredditName,
      title: `⚖️ MEMEJURY — Every meme deserves a verdict | ${caseDef.title}`,
      entry: 'default',
      textFallback: {
        text: `MEMEJURY — ${caseDef.title}. Read the case, submit a caption, and vote for the funniest response.`,
      },
    });

    return {
      postId: post.id,
      url: post.permalink
        ? 'https://www.reddit.com' + post.permalink
        : 'https://www.reddit.com/r/' + context.subredditName,
    };
  } catch {
    return undefined;
  }
}

export async function createFreshDemoPost(
  caseDef: CaseDefinition,
  dateKey: string
): Promise<DailyPostResult | undefined> {
  void dateKey;

  try {
    const post = await reddit.submitCustomPost({
      subredditName: context.subredditName,
      title: `MEMEJURY — Official Demo | ${caseDef.title}`,
      entry: 'default',
      textFallback: {
        text: `MEMEJURY — Official Demo: ${caseDef.title}. Enter the courtroom to play the expanded game.`,
      },
    });

    return {
      postId: post.id,
      url: post.permalink
        ? 'https://www.reddit.com' + post.permalink
        : 'https://www.reddit.com/r/' + context.subredditName,
    };
  } catch {
    return undefined;
  }
}

export async function postCommentSafe(
  postId: string,
  text: string
): Promise<string | undefined> {
  try {
    const comment = await reddit.submitComment({
      id: asCommentParentId(postId),
      text,
    });
    return comment.id;
  } catch {
    return undefined;
  }
}

export async function stickyCommentSafe(
  postId: string,
  text: string
): Promise<string | undefined> {
  try {
    const comment = await reddit.submitComment({
      id: asCommentParentId(postId),
      text,
    });

    try {
      await comment.distinguish(true);
    } catch {
      // Keep the comment id even if it could not be stickied.
    }

    return comment.id;
  } catch {
    return undefined;
  }
}

export function composeVerdictComment(
  verdict: VerdictView,
  subredditName: string
): string {
  const sanitize = (value: string): string => {
    const collapsed = value
      .replace(/\r\n?/g, '\n')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<[^>]*>/g, '')
      .replace(/^[ \t]*#+[ \t]*/gm, '')
      .replace(/`/g, '')
      .replace(/@[A-Za-z0-9_.-]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return collapsed.slice(0, 300).trimEnd();
  };

  const clerkTag = "(Clerk's Exhibit — house content, not a player)";
  const authorLabel = (
    entry: { authorName: string; isClerk: boolean },
    forceClerk: boolean
  ): string =>
    entry.isClerk || forceClerk
      ? `u/${entry.authorName} ${clerkTag}`
      : `u/${entry.authorName}`;
  const captionText = (entry: { text: string }): string =>
    sanitize(entry.text);

  let caseTitle: string;
  try {
    caseTitle = getCaseForDate(verdict.dateKey).title;
  } catch {
    caseTitle = 'Daily Case';
  }

  const champion = verdict.champion;
  const galleryFavorite = verdict.galleryFavorite;
  const quip = sanitize(verdict.judgeQuip);
  const lines: string[] = [
    `⚖️ MEMEJURY — VERDICT · ${verdict.dateKey}`,
    caseTitle,
    '',
  ];

  if (champion !== undefined) {
    lines.push(
      `Champion: ${authorLabel(champion, verdict.championIsClerk === true)}`
    );
    const championCaption = captionText(champion);
    if (championCaption.length > 0) {
      lines.push(`"${championCaption}"`);
    }
    lines.push(`${champion.votes} votes`);
    if (quip.length > 0) {
      lines.push(`> ${quip}`);
    }

    if (verdict.top.length > 0) {
      lines.push('');
      lines.push('Top 3:');
      verdict.top.slice(0, 3).forEach((entry, index) => {
        const entryCaption = captionText(entry);
        const parts = [`${index + 1}. ${authorLabel(entry, false)}`];
        if (entryCaption.length > 0) {
          parts.push(`"${entryCaption}"`);
        }
        parts.push(`${entry.votes} votes`);
        lines.push(parts.join(' — '));
      });
    }
  } else {
    lines.push(
      'The court heard only from its Clerk today. No player champion was crowned.'
    );
    lines.push("Be the first to submit when tomorrow's case opens.");
  }

  if (
    galleryFavorite !== undefined &&
    (champion === undefined || galleryFavorite.id !== champion.id)
  ) {
    lines.push('');
    lines.push(`Gallery favorite: ${authorLabel(galleryFavorite, false)}`);
    const galleryCaption = captionText(galleryFavorite);
    if (galleryCaption.length > 0) {
      lines.push(`"${galleryCaption}"`);
    }
    lines.push(`${galleryFavorite.votes} votes`);
  }

  const cta = `Tomorrow's case is now open. Submit your caption in the courtroom: r/${subredditName}`;
  const body = lines.join('\n');
  const maxBodyLength = 1400 - cta.length - 2;
  const trimmedBody =
    body.length > maxBodyLength
      ? body.slice(0, Math.max(0, maxBodyLength)).trimEnd()
      : body;
  const comment = `${trimmedBody}\n\n${cta}`;
  return comment.length > 1400 ? comment.slice(0, 1400) : comment;
}

export async function shareAsUser(
  parentId: string,
  text: string
): Promise<string | undefined> {
  try {
    const comment = await reddit.submitComment({
      id: asCommentParentId(parentId),
      text,
      runAs: 'USER',
    });
    return comment.id;
  } catch {
    return undefined;
  }
}

export async function subscribeCurrent(): Promise<boolean> {
  try {
    await reddit.subscribeToCurrentSubreddit();
    return true;
  } catch {
    return false;
  }
}
