import { useId } from 'react';
import type { PlayerView, VerdictView } from '../../shared/types';
import { MentionText } from './MentionText';
import './LastVerdictCard.css';

export type LastVerdictCardProps = {
  verdict: VerdictView | null;
  caseTitle?: string;
  player?: PlayerView | null;
  isLoggedIn: boolean;
  countdownMs: number;
  countdownLabel: string;
  onOpenCeremony: () => void;
  onShare: () => void;
  onViewCertificate?: () => void;
  onSignIn: () => void;
};

const CAPTION_SNIPPET_MAX = 120;
const TOP_SNIPPET_MAX = 76;

type ScoredRow = {
  votes: number;
  wins?: number;
  losses?: number;
  netScore?: number;
};

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${seconds}s`;
}

function formatNet(net: number): string {
  if (net > 0) {
    return `+${net}`;
  }
  if (net < 0) {
    return `\u2212${Math.abs(net)}`;
  }
  return '0';
}

function snippet(text: string, maxLength = CAPTION_SNIPPET_MAX): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) {
    return clean;
  }
  return `${clean.slice(0, maxLength - 3).trimEnd()}\u2026`;
}

function resultLabel(row: ScoredRow): string {
  const wins = row.wins ?? row.votes;
  const losses = row.losses ?? 0;
  const net = row.netScore ?? wins - losses;
  if (
    row.wins !== undefined ||
    row.losses !== undefined ||
    row.netScore !== undefined
  ) {
    return `W ${wins} \u00b7 L ${losses} \u00b7 net ${formatNet(net)}`;
  }
  return `${row.votes} W`;
}

export const LastVerdictCard = ({
  verdict,
  caseTitle,
  player,
  isLoggedIn,
  countdownMs,
  countdownLabel,
  onOpenCeremony,
  onShare,
  onViewCertificate,
  onSignIn,
}: LastVerdictCardProps) => {
  const rawId = useId();
  const titleId = `mc-last-verdict-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const champion = verdict?.champion;
  const isPending = verdict === null || verdict.status === 'pending';
  const runoff = verdict !== null && verdict.runoffStage !== undefined;
  const topRows = verdict?.top.slice(0, 3) ?? [];
  const playerUsername = player?.username;
  const selfRow =
    verdict !== null && playerUsername !== undefined
      ? verdict.top.find((row) => row.authorName === playerUsername)
      : undefined;
  const caseTitleText = caseTitle?.trim() ?? '';
  const countdownValue = countdownMs > 0 ? formatCountdown(countdownMs) : 'now';

  const countdownLine = (
    <p className="mc-last-verdict__next" aria-live="off">
      <span>{countdownLabel}</span> <strong>{countdownValue}</strong>
    </p>
  );

  return (
    <article
      className="mc-last-verdict"
      aria-labelledby={titleId}
      title={caseTitleText.length > 0 ? caseTitleText : undefined}
    >
      <p className="mc-kicker mc-last-verdict__kicker">
        Previous session
      </p>

      {isPending ? (
        <>
          <h2 className="mc-last-verdict__title" id={titleId}>
            {runoff
              ? 'Runoff in progress.'
              : 'The Judge is still reviewing the record.'}
          </h2>
          {countdownLine}
        </>
      ) : champion !== undefined ? (
        <>
          <h2 className="mc-last-verdict__name" id={titleId}>
            <MentionText text={`u/${champion.authorName}`} />
          </h2>
          <p className="mc-last-verdict__caption">
            <MentionText text={snippet(champion.text)} />
          </p>
          <p className="mc-last-verdict__votes">{resultLabel(champion)}</p>
          {selfRow !== undefined ? (
            <p className="mc-last-verdict__you">
              You placed #{selfRow.rank} &middot; {resultLabel(selfRow)}
            </p>
          ) : isLoggedIn ? (
            <p className="mc-last-verdict__you">
              Your result is in the record
            </p>
          ) : (
            <button
              type="button"
              className="mc-link-btn mc-last-verdict__signin"
              onClick={onSignIn}
            >
              Sign in
            </button>
          )}

          {topRows.length > 0 ? (
            <ol className="mc-last-verdict__top" aria-label="Top three memes">
              {topRows.map((row) => (
                <li key={row.id} className="mc-last-verdict__top-row">
                  <span className="mc-last-verdict__rank" aria-hidden="true">
                    {row.rank}
                  </span>
                  <span className="mc-last-verdict__top-main">
                    <span className="mc-last-verdict__top-author">
                      <MentionText text={`u/${row.authorName}`} />
                    </span>
                    <span className="mc-last-verdict__top-text">
                      <MentionText text={snippet(row.text, TOP_SNIPPET_MAX)} />
                    </span>
                  </span>
                  <span className="mc-last-verdict__top-score">
                    {resultLabel(row)}
                  </span>
                </li>
              ))}
            </ol>
          ) : null}

          <div className="mc-last-verdict__actions">
            <button
              type="button"
              className="mc-btn mc-btn--gold mc-btn--sm mc-last-verdict__primary"
              onClick={onOpenCeremony}
            >
              View verdict
            </button>
            <button
              type="button"
              className="mc-link-btn mc-last-verdict__share"
              onClick={onShare}
            >
              Share
            </button>
            {isLoggedIn && onViewCertificate !== undefined ? (
              <button
                type="button"
                className="mc-link-btn mc-last-verdict__certificate"
                onClick={onViewCertificate}
              >
                View certificate
              </button>
            ) : null}
          </div>
          {countdownLine}
        </>
      ) : (
        <>
          <h2 className="mc-last-verdict__title" id={titleId}>
            The court heard only from its Clerk today.
          </h2>
          {countdownLine}
        </>
      )}
    </article>
  );
};
