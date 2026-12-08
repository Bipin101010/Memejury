import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import type { GalleryResponse } from '../../shared/api';
import type {
  CaseDefinition,
  Phase,
  Reaction,
} from '../../shared/types';
import { exhibitUrl } from '../api';
import { MemeReplies } from './MemeReplies';
import { MentionText } from './MentionText';
import './VotingGallery.css';

export type VotingGalleryProps = {
  caseDef: CaseDefinition;
  phase: Phase;
  gallery: GalleryResponse | null;
  isLoggedIn: boolean;
  onReact?: (captionId: string, reaction: Reaction) => Promise<boolean>;
  onVote?: (captionId: string) => Promise<boolean>;
  onReport: (captionId: string, reason: string) => Promise<boolean>;
  onShareMeme?: (captionId: string, channel: 'reddit' | 'external') => void;
  onSignIn: () => void;
  onGoSubmit?: () => void;
  /** @deprecated Kept only so the existing game shell still type-checks. */
  hasVoted?: boolean;
};

const REPORT_REASONS = [
  { label: 'Spam', value: 'spam' },
  { label: 'Harassment', value: 'harassment' },
  { label: 'Hate', value: 'hate' },
  { label: 'NSFW', value: 'nsfw' },
  { label: 'Personal info', value: 'personal-info' },
  { label: 'Other', value: 'other' },
] as const;

type ReportReason = (typeof REPORT_REASONS)[number]['value'];

function captionSnippet(text: string, maxLength = 64): string {
  const trimmed = text.trim().replace(/\s+/g, ' ');
  if (trimmed.length === 0) {
    return 'Untitled meme';
  }
  if (trimmed.length <= maxLength) {
    return trimmed;
  }
  return `${trimmed.slice(0, maxLength).trimEnd()}\u2026`;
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

function pluralizeReactions(count: number): string {
  return `${count} W/L ${count === 1 ? 'reaction' : 'reactions'}`;
}

function ThumbUpIcon() {
  return (
    <svg
      className="mc-react__icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M7 10v10M7 20h10.2a2 2 0 0 0 1.94-1.52l1.35-5.4A2 2 0 0 0 18.55 10H14l.7-3.5A2.4 2.4 0 0 0 12.36 3.9L7 10v10z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ThumbDownIcon() {
  return (
    <svg
      className="mc-react__icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M17 14V4M17 4H6.8a2 2 0 0 0-1.94 1.52L3.5 10.9A2 2 0 0 0 5.45 13H10l-.7 3.5a2.4 2.4 0 0 0 2.34 2.6L17 14V4z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ReplyIcon() {
  return (
    <svg
      className="mc-reply-toggle__icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H8l-4 3v-3.2A8.5 8.5 0 1 1 21 11.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const VotingGallery = ({
  caseDef,
  phase,
  gallery,
  isLoggedIn,
  onReact,
  onVote,
  onReport,
  onShareMeme,
  onSignIn,
  onGoSubmit,
}: VotingGalleryProps) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `${id}-title`;

  const [busy, setBusy] = useState<Record<string, Reaction>>({});
  const [animating, setAnimating] = useState<{
    id: string;
    reaction: Reaction;
    mode: 'add' | 'remove' | 'switch';
  } | null>(null);
  const [localReplyCounts, setLocalReplyCounts] = useState<
    Record<string, number>
  >({});
  const [openRepliesId, setOpenRepliesId] = useState<string | null>(null);
  const [reportOpenId, setReportOpenId] = useState<string | null>(null);
  const [reportedIds, setReportedIds] = useState<string[]>([]);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [shareOpenId, setShareOpenId] = useState<string | null>(null);

  const animationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (animationTimer.current !== null) {
        clearTimeout(animationTimer.current);
        animationTimer.current = null;
      }
    },
    []
  );

  const isSubmission = phase === 'submission';
  const isFinal = phase === 'final';
  const reactionsOpen = phase === 'voting';

  const handleReact = async (
    captionId: string,
    reaction: Reaction
  ): Promise<void> => {
    if (busy[captionId] !== undefined) {
      return;
    }
    if (reaction === 'L' && onReact === undefined) {
      return;
    }

    const current = gallery?.captions.find(
      (caption) => caption.id === captionId
    )?.viewerReaction;
    const mode =
      current === undefined
        ? 'add'
        : current === reaction
          ? 'remove'
          : 'switch';

    setBusy((state) => ({ ...state, [captionId]: reaction }));
    try {
      const ok =
        onReact !== undefined
          ? await onReact(captionId, reaction)
          : onVote !== undefined
            ? await onVote(captionId)
            : false;
      if (!ok) {
        return;
      }
      setAnimating({ id: captionId, reaction, mode });
      if (animationTimer.current !== null) {
        clearTimeout(animationTimer.current);
      }
      animationTimer.current = setTimeout(() => {
        setAnimating(null);
        animationTimer.current = null;
      }, 450);
    } catch {
      // The parent surfaces a toast for failed reactions.
    } finally {
      setBusy((state) => {
        const next = { ...state };
        delete next[captionId];
        return next;
      });
    }
  };

  const handleReport = async (
    captionId: string,
    value: ReportReason
  ): Promise<void> => {
    setReason(value);
    try {
      const ok = await onReport(captionId, value);
      if (ok) {
        setReportedIds((current) =>
          current.includes(captionId) ? current : [...current, captionId]
        );
      }
    } finally {
      setReason(null);
      setReportOpenId(null);
    }
  };

  const toggleReport = (captionId: string): void => {
    setReportOpenId((current) => (current === captionId ? null : captionId));
  };

  const handleShareMeme = (
    captionId: string,
    channel: 'reddit' | 'external'
  ): void => {
    setShareOpenId(null);
    onShareMeme?.(captionId, channel);
  };

  const toggleShare = (captionId: string): void => {
    setShareOpenId((current) => (current === captionId ? null : captionId));
  };

  const handleReportMenuKeyDown = (
    event: KeyboardEvent<HTMLDivElement>
  ): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      setReportOpenId(null);
    }
  };

  if (gallery === null) {
    return (
      <section
        className="mc-gallery mc-gallery--loading"
        aria-labelledby={titleId}
        aria-busy="true"
      >
        <header className="mc-gallery__head">
          <div className="mc-gallery__head-main">
            <p className="mc-kicker mc-gallery__kicker">
              The Gallery &middot; {caseDef.category}
            </p>
            <h2 className="mc-gallery__title" id={titleId}>
              Today&apos;s memes
            </h2>
          </div>
        </header>
        <div className="mc-gallery__empty" role="status" aria-live="polite">
          <div className="mc-gallery__skeleton" aria-hidden="true">
            <span className="mc-gallery__skeleton-card" />
            <span className="mc-gallery__skeleton-card" />
          </div>
          <p className="mc-gallery__note">Opening the feed&hellip;</p>
        </div>
      </section>
    );
  }

  if (gallery.captions.length === 0) {
    return (
      <section className="mc-gallery" aria-labelledby={titleId}>
        <header className="mc-gallery__head">
          <div className="mc-gallery__head-main">
            <p className="mc-kicker mc-gallery__kicker">
              The Gallery &middot; {caseDef.category}
            </p>
            <h2 className="mc-gallery__title" id={titleId}>
              Today&apos;s memes
            </h2>
            <p
              className={`mc-gallery__live${
                isFinal ? ' mc-gallery__live--closed' : ''
              }`}
            >
              {isSubmission ? (
                'Posting is open'
              ) : isFinal ? (
                'Voting closed'
              ) : (
                <>
                  <span className="mc-live-dot" aria-hidden="true" />
                  The jury is reacting
                </>
              )}
            </p>
          </div>
          <p className="mc-gallery__total">
            {pluralizeReactions(gallery.totalVotes)} total
          </p>
        </header>

        <p className="mc-gallery__official">
          UNOFFICIAL &mdash; the result lands at the session deadline
        </p>

        {isSubmission ? (
          <p className="mc-gallery__banner" role="status">
            <strong>W/L opens with the session.</strong> Posting is open now &mdash;
            Reactions and replies unlock when the court is open.
          </p>
        ) : null}

        {isFinal ? (
          <p className="mc-gallery__closed" role="status">
            Voting closed &mdash; the verdict is in.
          </p>
        ) : null}

        <div className="mc-gallery__empty">
          <p className="mc-gallery__closed-title">
            No memes on the docket yet. Post the first meme.
          </p>
          {onGoSubmit !== undefined ? (
            <button
              type="button"
              className="mc-btn mc-btn--gold"
              onClick={onGoSubmit}
            >
              Post the first meme
            </button>
          ) : null}
        </div>
      </section>
    );
  }

  const labels = new Map<string, string>();
  let playerNumber = 0;
  for (const caption of gallery.captions) {
    if (caption.isClerk) {
      labels.set(caption.id, 'Clerk\u2019s Exhibit');
    } else {
      playerNumber += 1;
      labels.set(caption.id, `Meme #${playerNumber}`);
    }
  }

  const leader = gallery.captions.reduce<{ id: string; net: number } | null>(
    (best, caption) => {
      if (caption.isClerk) {
        return best;
      }
      const wins =
        caption.wins ?? caption.votes ?? gallery.tallies?.[caption.id] ?? 0;
      const losses = caption.losses ?? gallery.losses?.[caption.id] ?? 0;
      const net = caption.netScore ?? wins - losses;
      if (net <= 0) {
        return best;
      }
      if (best === null || net > best.net) {
        return { id: caption.id, net };
      }
      return best;
    },
    null
  );

  return (
    <section className="mc-gallery mc-gallery--live" aria-labelledby={titleId}>
      <header className="mc-gallery__head">
        <div className="mc-gallery__head-main">
          <p className="mc-kicker mc-gallery__kicker">
            The Gallery &middot; {caseDef.category}
          </p>
          <h2 className="mc-gallery__title" id={titleId}>
            Today&apos;s memes
          </h2>
          <p
            className={`mc-gallery__live${
              isFinal ? ' mc-gallery__live--closed' : ''
            }`}
          >
            {isSubmission ? (
              'Posting is open'
            ) : isFinal ? (
              'Voting closed'
            ) : (
              <>
                <span className="mc-live-dot" aria-hidden="true" />
                The jury is reacting
              </>
            )}
          </p>
        </div>
        <p className="mc-gallery__total">
          {pluralizeReactions(gallery.totalVotes)} total
        </p>
      </header>

      <p className="mc-gallery__official">
        UNOFFICIAL &mdash; the result lands at the session deadline
      </p>
      <p className="mc-gallery__toggle-hint">
        Click again to remove. Switch W/L anytime before the session seals.
      </p>

      {isSubmission ? (
        <p className="mc-gallery__banner" role="status">
          <strong>W/L opens with the session.</strong> Posting is open now &mdash;
          Reactions and replies unlock when the court is open.
        </p>
      ) : null}

      {isFinal ? (
        <p className="mc-gallery__closed" role="status">
          Voting closed &mdash; the verdict is in.
        </p>
      ) : null}

      {!isLoggedIn && reactionsOpen ? (
        <div className="mc-gallery__signin">
          <span className="mc-gallery__note">
            Sign in to give a meme a W or L and to join the reply thread.
          </span>
          <button
            type="button"
            className="mc-btn mc-btn--secondary"
            onClick={onSignIn}
          >
            Sign in
          </button>
        </div>
      ) : null}

      <ul className="mc-gallery__list" role="list">
        {gallery.captions.map((caption, index) => {
          const label = labels.get(caption.id) ?? `Meme #${index + 1}`;
          const snippet = captionSnippet(caption.text);
          const imageSrc = exhibitUrl(caption.imageUrl);
          const customAlt = caption.imageAlt?.trim();
          const imageAlt =
            customAlt !== undefined && customAlt.length > 0
              ? customAlt
              : `Exhibit for ${label}`;
          const isOwn = caption.isOwn === true;
          const isLeader = leader !== null && leader.id === caption.id;
          const isReportOpen = reportOpenId === caption.id;
          const isReported = reportedIds.includes(caption.id);
          const menuId = `${id}-report-${index}`;
          const repliesId = `${id}-replies-${index}`;
          const shareId = `${id}-share-${index}`;

          const wins =
            caption.wins ?? caption.votes ?? gallery.tallies?.[caption.id] ?? 0;
          const losses = caption.losses ?? gallery.losses?.[caption.id] ?? 0;
          const net = caption.netScore ?? wins - losses;
          const totalReactions = wins + losses;
          const winShare =
            totalReactions > 0 ? Math.round((wins / totalReactions) * 100) : 0;

          const viewerReaction = caption.viewerReaction;
          const replyCount = localReplyCounts[caption.id] ?? caption.replyCount ?? 0;
          const isRepliesOpen = openRepliesId === caption.id;
          const captionBusy = busy[caption.id] !== undefined;
          const busyReaction = busy[caption.id];

          const disabledReason = isOwn
            ? 'You cannot react to your own meme.'
            : !isLoggedIn
              ? 'Sign in to react.'
              : isSubmission
                ? 'W/L opens with the session.'
                : isFinal
                  ? 'Voting is closed.'
                  : captionBusy
                    ? 'Please wait a moment and try again.'
                    : '';
          const reactDisabled =
            isOwn || !isLoggedIn || !reactionsOpen || captionBusy;
          const downDisabled = reactDisabled || onReact === undefined;
          const downReason =
            onReact === undefined && onVote !== undefined
              ? 'L reactions are unavailable right now.'
              : disabledReason;
          const replyDisabled = isSubmission || captionBusy;
          const wLabel =
            viewerReaction === 'W'
              ? 'Remove your W'
              : viewerReaction === 'L'
                ? 'Switch to W'
                : 'Give this meme a W';
          const lLabel =
            viewerReaction === 'L'
              ? 'Remove your L'
              : viewerReaction === 'W'
                ? 'Switch to L'
                : 'Give this meme an L';
          const animationClass =
            animating !== null && animating.id === caption.id
              ? animating.mode === 'add'
                ? 'mc-react--pop'
                : animating.mode === 'remove'
                  ? 'mc-react--drop'
                  : 'mc-react--switch'
              : '';

          const upClass = [
            'mc-react',
            'mc-react--w',
            viewerReaction === 'W' ? 'mc-react--active' : '',
            animating !== null &&
            animating.id === caption.id &&
            animating.reaction === 'W'
              ? animationClass
              : '',
            busyReaction === 'W' ? 'mc-react--busy' : '',
          ]
            .filter((part) => part.length > 0)
            .join(' ');
          const downClass = [
            'mc-react',
            'mc-react--l',
            viewerReaction === 'L' ? 'mc-react--active' : '',
            animating !== null &&
            animating.id === caption.id &&
            animating.reaction === 'L'
              ? animationClass
              : '',
            busyReaction === 'L' ? 'mc-react--busy' : '',
          ]
            .filter((part) => part.length > 0)
            .join(' ');

          return (
            <li key={caption.id}>
              <article
                className={`mc-vote-card${
                  isOwn ? ' mc-vote-card--own' : ''
                }${isLeader ? ' mc-vote-card--leader' : ''}${
                  caption.isClerk ? ' mc-vote-card--clerk' : ''
                }`}
                aria-label={`${label}: ${snippet}`}
              >
                {imageSrc !== undefined ? (
                  <img
                    className="mc-vote-card__image"
                    src={imageSrc}
                    alt={imageAlt}
                    width={640}
                    height={480}
                    loading="lazy"
                    decoding="async"
                  />
                ) : null}

                <p className="mc-vote-card__text">
                  <MentionText text={caption.text} />
                </p>

                <div className="mc-vote-card__meta">
                  <span className="mc-kicker">{label}</span>
                  <div className="mc-vote-card__badges">
                    {caption.isClerk ? (
                      <span className="mc-badge mc-badge--clerk">
                        House content
                      </span>
                    ) : null}
                    {isOwn ? (
                      <span className="mc-badge mc-badge--own">Your meme</span>
                    ) : null}
                    {isLeader ? (
                      <span
                        className="mc-vote-card__crown"
                        role="img"
                        aria-label="Highest net score on the docket"
                      >
                        &#9819;
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mc-tally" aria-hidden="true">
                  <div className="mc-tally__bar">
                    <span
                      className="mc-tally__fill"
                      style={{ width: `${winShare}%` }}
                    />
                  </div>
                </div>

                <div className="mc-vote-card__actions">
                  <div
                    className="mc-react-group"
                    role="group"
                    aria-label={`React to ${label}`}
                  >
                    <button
                      type="button"
                      className={upClass}
                      disabled={reactDisabled}
                      aria-pressed={viewerReaction === 'W'}
                      aria-busy={busyReaction === 'W'}
                      aria-label={wLabel}
                      title={reactDisabled ? disabledReason : wLabel}
                      onClick={() => {
                        void handleReact(caption.id, 'W');
                      }}
                    >
                      <ThumbUpIcon />
                      <span className="mc-react__label">W</span>
                      <span className="mc-react__count">{wins}</span>
                    </button>
                    <button
                      type="button"
                      className={downClass}
                      disabled={downDisabled}
                      aria-pressed={viewerReaction === 'L'}
                      aria-busy={busyReaction === 'L'}
                      aria-label={lLabel}
                      title={downDisabled ? downReason : lLabel}
                      onClick={() => {
                        void handleReact(caption.id, 'L');
                      }}
                    >
                      <ThumbDownIcon />
                      <span className="mc-react__label">L</span>
                      <span className="mc-react__count">{losses}</span>
                    </button>
                  </div>

                  <span
                    className={`mc-net${
                      net > 0
                        ? ' mc-net--up'
                        : net < 0
                          ? ' mc-net--down'
                          : ' mc-net--flat'
                    }`}
                    aria-label={`Net score ${net}`}
                  >
                    {formatNet(net)}
                  </span>

                  {caption.isClerk ? null : (
                    <button
                      type="button"
                      className={`mc-reply-toggle${
                        isRepliesOpen ? ' mc-reply-toggle--open' : ''
                      }`}
                      aria-expanded={isRepliesOpen}
                      aria-controls={repliesId}
                      disabled={replyDisabled}
                      title={
                        replyDisabled ? 'Replies open with the session.' : undefined
                      }
                      onClick={() => {
                        setOpenRepliesId((current) =>
                          current === caption.id ? null : caption.id
                        );
                      }}
                    >
                      <ReplyIcon />
                      <span>Reply</span>
                      <span className="mc-reply-toggle__count">
                        {replyCount}
                      </span>
                    </button>
                  )}

                  {isOwn && onShareMeme !== undefined ? (
                    <div className="mc-share">
                      <button
                        type="button"
                        className="mc-vote-card__share"
                        aria-expanded={shareOpenId === caption.id}
                        aria-controls={shareId}
                        aria-label={`Share my meme and title: ${snippet}`}
                        onClick={() => toggleShare(caption.id)}
                      >
                        Share my meme + title
                      </button>
                      {shareOpenId === caption.id ? (
                        <div
                          className="mc-share-menu"
                          id={shareId}
                          role="group"
                          aria-label="Share my meme and title"
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                              event.stopPropagation();
                              setShareOpenId(null);
                            }
                          }}
                        >
                          <button
                            type="button"
                            className="mc-share-menu__btn"
                            onClick={() =>
                              handleShareMeme(caption.id, 'external')
                            }
                          >
                            Share to other apps
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {isOwn ? null : isReported ? (
                    <p
                      className="mc-vote-card__report-note"
                      role="status"
                      aria-live="polite"
                    >
                      Report filed.
                    </p>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="mc-vote-card__report"
                        aria-expanded={isReportOpen}
                        aria-controls={menuId}
                        aria-label={`Report ${label}`}
                        onClick={() => toggleReport(caption.id)}
                      >
                        Report
                      </button>
                      {isReportOpen ? (
                        <div
                          className="mc-report-menu"
                          id={menuId}
                          role="group"
                          aria-label={`Report ${label}`}
                          onKeyDown={handleReportMenuKeyDown}
                        >
                          <p className="mc-report-menu__label">
                            Why are you reporting this meme?
                          </p>
                          <div className="mc-report-menu__options">
                            {REPORT_REASONS.map((option) => (
                              <button
                                key={option.value}
                                type="button"
                                className="mc-report-menu__btn"
                                disabled={reason !== null}
                                onClick={() => {
                                  void handleReport(caption.id, option.value);
                                }}
                              >
                                {option.label}
                              </button>
                            ))}
                          </div>
                          {reason !== null ? (
                            <p
                              className="mc-report-menu__status"
                              role="status"
                              aria-live="polite"
                            >
                              Filing report&hellip;
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </>
                  )}
                </div>

                {isRepliesOpen && !caption.isClerk ? (
                  <div className="mc-vote-card__thread" id={repliesId}>
                    <MemeReplies
                      captionId={caption.id}
                      replyCount={replyCount}
                      isLoggedIn={isLoggedIn}
                      onSignIn={onSignIn}
                      onCountChange={(next) => {
                        setLocalReplyCounts((current) => ({
                          ...current,
                          [caption.id]: next,
                        }));
                      }}
                    />
                  </div>
                ) : null}
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
};