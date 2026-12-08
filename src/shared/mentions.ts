export const REDDIT_USERNAME_MIN_LENGTH = 3;
export const REDDIT_USERNAME_MAX_LENGTH = 20;
export const REDDIT_USERNAME_PATTERN = /^[A-Za-z0-9_-]{3,20}$/;

const MENTION_SOURCE =
  '(^|[^A-Za-z0-9_/])u\\/([A-Za-z0-9_-]{3,20})(?![A-Za-z0-9_-])';

export type MentionPart =
  | { type: 'text'; value: string }
  | { type: 'mention'; value: string; username: string };

export function isRedditUsername(value: string): boolean {
  return REDDIT_USERNAME_PATTERN.test(value);
}

export function redditUserProfileUrl(username: string): string | undefined {
  if (!isRedditUsername(username)) {
    return undefined;
  }
  return `https://www.reddit.com/user/${username}`;
}

export function splitMentions(text: string): MentionPart[] {
  if (text.length === 0) {
    return [];
  }

  const parts: MentionPart[] = [];
  const pattern = new RegExp(MENTION_SOURCE, 'g');
  let lastIndex = 0;
  let match = pattern.exec(text);
  while (match !== null) {
    const prefix = match[1] ?? '';
    const username = match[2] ?? '';
    const mentionStart = match.index + prefix.length;
    if (mentionStart > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, mentionStart) });
    }
    if (isRedditUsername(username)) {
      parts.push({ type: 'mention', value: `u/${username}`, username });
    } else {
      parts.push({ type: 'text', value: `u/${username}` });
    }
    lastIndex = mentionStart + 2 + username.length;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) });
  }
  if (parts.length === 0) {
    parts.push({ type: 'text', value: text });
  }
  return parts;
}