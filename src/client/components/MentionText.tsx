import { Fragment } from 'react';
import {
  redditUserProfileUrl,
  splitMentions,
  type MentionPart,
} from '../../shared/mentions';
import './MentionText.css';

export type MentionTextProps = {
  text: string;
  className?: string;
};

function renderPart(part: MentionPart, index: number) {
  if (part.type === 'text') {
    return <Fragment key={index}>{part.value}</Fragment>;
  }
  const href = redditUserProfileUrl(part.username);
  if (href === undefined) {
    return <Fragment key={index}>{part.value}</Fragment>;
  }
  return (
    <a
      key={index}
      className="mc-mention"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {part.value}
    </a>
  );
}

export const MentionText = ({ text, className }: MentionTextProps) => {
  const parts = splitMentions(text);
  const content = parts.map(renderPart);
  if (className === undefined) {
    return <>{content}</>;
  }
  return <span className={className}>{content}</span>;
};