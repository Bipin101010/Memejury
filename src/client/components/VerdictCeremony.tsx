import { useEffect, useId, useRef, useState } from 'react';
import type { PlayerView, VerdictView } from '../../shared/types';
import { exhibitUrl } from '../api';
import { Confetti } from './Confetti';
import { CourtScene } from './CourtScene';
import { MentionText } from './MentionText';
import { ShareBadge } from './ShareBadge';
import './verdict.css';

export type VerdictCeremonyProps = {
  open: boolean;
  verdict: VerdictView | null;
  caseTitle?: string;
  isLoggedIn: boolean;
  player?: PlayerView | null;
  countdownMs: number;
  countdownLabel: string;
  onClose: () => void;
  onShare: () => void;
  onShareBadge: () => void;
  onViewCertificate?: () => void;
  onSignIn: () => void;
  onSubscribe: () => void;
  onGavel?: () => void;
};

type VerdictStage = 'sealed' | 'gavel' | 'reveal';

const SEALED_MS = 500;
const GAVEL_MS = 900;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return false;
    }
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  });

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }

    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      setReduced(event.matches);
    };

    query.addEventListener('change', handleChange);
    return () => {
      query.removeEventListener('change', handleChange);
    };
  }, []);

  return reduced;
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(
      seconds
    ).padStart(2, '0')}s`;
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

type ScoredRow = {
  votes: number;
  wins?: number;
  losses?: number;
  netScore?: number;
};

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
  return `${row.votes} votes`;
}

const GavelArt = () => (
  <svg viewBox="0 0 220 180" aria-hidden="true" focusable="false">
    <ellipse cx="110" cy="158" rx="64" ry="11" fill="rgba(0, 0, 0, 0.35)" />
    <g transform="rotate(-18 110 90)">
      <rect
        x="96"
        y="78"
        width="112"
        height="15"
        rx="7"
        fill="#6b4326"
        stroke="#2a1508"
        strokeWidth="2"
      />
      <rect
        x="34"
        y="42"
        width="72"
        height="82"
        rx="12"
        fill="#c08a2e"
        stroke="#7a5316"
        strokeWidth="2"
      />
      <rect
        x="47"
        y="54"
        width="8"
        height="58"
        rx="4"
        fill="#f2c766"
        opacity="0.72"
      />
      <rect
        x="85"
        y="54"
        width="8"
        height="58"
        rx="4"
        fill="#f2c766"
        opacity="0.72"
      />
      <path
        d="M40 52 Q70 38 100 52"
        fill="none"
        stroke="#f2c766"
        strokeWidth="2"
        opacity="0.55"
      />
    </g>
  </svg>
);

const VerdictCeremonyDialog = ({
  open,
  verdict,
  caseTitle,
  isLoggedIn,
  player,
  countdownMs,
  countdownLabel,
  onClose,
  onShare,
  onShareBadge,
  onViewCertificate,
  onSignIn,
  onSubscribe,
  onGavel,
}: VerdictCeremonyProps) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `${id}-title`;
  const championId = `${id}-champion`;

  const prefersReducedMotion = usePrefersReducedMotion();
  const [stage, setStage] = useState<VerdictStage>('sealed');
  const [strikeKey, setStrikeKey] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);

  const effectiveStage: VerdictStage = prefersReducedMotion ? 'reveal' : stage;

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previous?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    if (typeof document === 'undefined' || !open) {
      return;
    }

    const body = document.body;
    const previousOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
    return () => {
      body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (prefersReducedMotion) {
      return;
    }

    if (stage === 'sealed') {
      const timer = window.setTimeout(() => {
        setStage('gavel');
        setStrikeKey((key) => key + 1);
        onGavel?.();
      }, SEALED_MS);
      return () => {
        window.clearTimeout(timer);
      };
    }

    if (stage === 'gavel') {
      const timer = window.setTimeout(() => {
        setStage('reveal');
      }, GAVEL_MS);
      return () => {
        window.clearTimeout(timer);
      };
    }

    return;
  }, [onGavel, prefersReducedMotion, stage]);

  const champion = verdict?.champion;
  const galleryFavorite = verdict?.galleryFavorite;
  const galleryFavoriteDistinct =
    galleryFavorite !== undefined &&
    (champion === undefined || galleryFavorite.id !== champion.id);
  const topRows = verdict !== null ? verdict.top.slice(0, 3) : [];
  const championImage = champion ? exhibitUrl(champion.imageUrl) : undefined;
  const championImageAltText = champion?.imageAlt?.trim() ?? '';
  const championImageAlt =
    championImageAltText.length > 0
      ? championImageAltText
      : champion !== undefined
        ? `Winning exhibit by u/${champion.authorName}`
        : 'Winning exhibit';
  const judgeQuip = verdict?.judgeQuip.trim() ?? '';
  const tieBreakNote = verdict?.tieBreakNote?.trim() ?? '';
  const isChampionSelf =
    champion !== undefined &&
    player !== undefined &&
    player !== null &&
    player.username === champion.authorName;
  const showConfetti =
    effectiveStage === 'reveal' &&
    champion !== undefined &&
    !prefersReducedMotion;

  const handleSkip = () => {
    setStage('reveal');
  };

  return (
    <div
      className="mc-verdict-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="mc-verdict"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 className="mc-visually-hidden" id={titleId}>
          {caseTitle !== undefined && caseTitle.trim().length > 0
            ? `${caseTitle} verdict`
            : 'Verdict ceremony'}
        </h2>

        <button
          type="button"
          className="mc-verdict__close"
          ref={closeRef}
          aria-label="Close verdict ceremony"
          onClick={onClose}
        >
          <span aria-hidden="true">&times;</span>
        </button>

        <div className="mc-verdict__panel">
          <div className="mc-verdict__stage">
            <CourtScene
              session="night"
              phase="final"
              {...(verdict !== null ? { judgeLine: verdict.judgeQuip } : {})}
              strikeKey={strikeKey}
              compact
            />

            {effectiveStage === 'sealed' ? (
              <div className="mc-verdict__sealed" aria-live="polite">
                <div className="mc-verdict__spotlight" aria-hidden="true" />
                <div className="mc-verdict__seal">
                  <span className="mc-verdict__seal-mark" aria-hidden="true">
                    MC
                  </span>
                  <span className="mc-verdict__seal-text">
                    The court is ready to rule
                  </span>
                </div>
                <p className="mc-verdict__sealed-line">All rise.</p>
                <button
                  type="button"
                  className="mc-verdict__skip"
                  onClick={handleSkip}
                >
                  Skip to verdict
                </button>
              </div>
            ) : null}

            {effectiveStage === 'gavel' ? (
              <div className="mc-verdict__gavel" aria-live="polite">
                <div className="mc-verdict__spotlight" aria-hidden="true" />
                <div className="mc-verdict__shock" aria-hidden="true" />
                <div className="mc-verdict__gavel-art" aria-hidden="true">
                  <GavelArt />
                </div>
                <p className="mc-verdict__sealed-line">Order in the court.</p>
                <button
                  type="button"
                  className="mc-verdict__skip"
                  onClick={handleSkip}
                >
                  Skip to verdict
                </button>
              </div>
            ) : null}
          </div>

          {effectiveStage === 'reveal' ? (
            <div className="mc-verdict__reveal">
              <div className="mc-verdict__reveal-head">
                <p className="mc-verdict__kicker">The verdict</p>
                <h2 className="mc-verdict__case-title">
                  {caseTitle !== undefined && caseTitle.trim().length > 0
                    ? caseTitle
                    : 'The court has ruled'}
                </h2>
              </div>

              {champion !== undefined ? (
                <section
                  className={`mc-verdict__champion${
                    championImage !== undefined
                      ? ' mc-verdict__champion--with-image'
                      : ''
                  }`}
                  aria-labelledby={championId}
                >
                  <div className="mc-verdict__champion-copy">
                    <p className="mc-verdict__kicker">Champion</p>
                    <h3 className="mc-verdict__name" id={championId}>
                      <MentionText text={`u/${champion.authorName}`} />
                    </h3>
                    {isChampionSelf ? (
                      <span className="mc-chip mc-chip--gold">Your meme</span>
                    ) : null}
                    {champion.isClerk || verdict?.championIsClerk === true ? (
                      <span className="mc-chip mc-chip--teal">
                        Clerk&apos;s Exhibit &mdash; house content
                      </span>
                    ) : null}
                    <p className="mc-verdict__caption">
                      <MentionText text={champion.text} />
                    </p>
                    <p className="mc-verdict__votes">
                      <span aria-hidden="true">#1</span>
                      <span>{resultLabel(champion)}</span>
                    </p>
                  </div>

                  {championImage !== undefined ? (
                    <img
                      className="mc-verdict__image"
                      src={championImage}
                      alt={championImageAlt}
                      width={640}
                      height={480}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : null}
                </section>
              ) : (
                <div className="mc-verdict__empty">
                  <p className="mc-verdict__kicker">No champion crowned</p>
                  <p>
                    The court heard only from its Clerk today. No player
                    champion was crowned.
                  </p>
                  <button
                    type="button"
                    className="mc-btn mc-btn--gold"
                    onClick={onSubscribe}
                  >
                    Play tomorrow
                  </button>
                </div>
              )}

              {champion !== undefined ? (
                <ShareBadge
                  onExternal={onShareBadge}
                  isLoggedIn={isLoggedIn}
                  onSignIn={onSignIn}
                />
              ) : null}

              {judgeQuip.length > 0 ? (
                <blockquote className="mc-verdict__quip">
                  <p>&ldquo;{judgeQuip}&rdquo;</p>
                  <footer>&mdash; The Judge</footer>
                </blockquote>
              ) : null}

              {topRows.length > 0 ? (
                <section
                  className="mc-verdict__top"
                  aria-label="Top three memes"
                >
                  <h3 className="mc-verdict__kicker">Top three memes</h3>
                  <ol className="mc-verdict__top-list">
                    {topRows.map((row) => {
                      const isChampionRow =
                        champion !== undefined && row.id === champion.id;

                      return (
                        <li
                          key={row.id}
                          className={`mc-verdict__row${
                            isChampionRow ? ' mc-verdict__row--champion' : ''
                          }`}
                        >
                          <span className="mc-verdict__rank">#{row.rank}</span>
                          <span className="mc-verdict__row-copy">
                            <span className="mc-verdict__row-name">
                              <MentionText text={`u/${row.authorName}`} />
                              {row.isClerk ? ' (house content)' : ''}
                            </span>
                            <span className="mc-verdict__row-text">
                              <MentionText text={row.text} />
                            </span>
                          </span>
                          <span className="mc-verdict__row-votes">
                            {resultLabel(row)}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ) : null}

              {galleryFavorite !== undefined && galleryFavoriteDistinct ? (
                <aside
                  className="mc-verdict__gallery-fav"
                  aria-label="Gallery favorite"
                >
                  <p className="mc-verdict__kicker">
                    {galleryFavorite.isClerk
                      ? "Clerk's Exhibit"
                      : 'Gallery favorite'}
                  </p>
                  <p className="mc-verdict__row-name">
                    <MentionText text={`u/${galleryFavorite.authorName}`} />
                  </p>
                  <p className="mc-verdict__caption">
                    <MentionText text={galleryFavorite.text} />
                  </p>
                  <p className="mc-verdict__votes">
                    <span>{resultLabel(galleryFavorite)}</span>
                  </p>
                  {galleryFavorite.isClerk ? (
                    <span className="mc-chip mc-chip--teal">House content</span>
                  ) : null}
                </aside>
              ) : null}

              {tieBreakNote.length > 0 ? (
                <p className="mc-verdict__tiebreak">{tieBreakNote}</p>
              ) : null}

              <div className="mc-verdict__actions">
                <button
                  type="button"
                  className="mc-btn mc-btn--primary"
                  onClick={onShare}
                >
                  Share my result
                </button>
                {isLoggedIn &&
                champion !== undefined &&
                onViewCertificate !== undefined ? (
                  <button
                    type="button"
                    className="mc-btn mc-btn--secondary"
                    onClick={onViewCertificate}
                  >
                    View certificate
                  </button>
                ) : null}
                <button
                  type="button"
                  className="mc-btn mc-btn--secondary"
                  onClick={onSubscribe}
                >
                  Join the court
                </button>
                <button
                  type="button"
                  className="mc-btn mc-btn--ghost"
                  onClick={onClose}
                >
                  Close
                </button>
              </div>

              {!isLoggedIn ? (
                <p className="mc-verdict__signin-note">
                  Sign in to Reddit when you share to keep your result on the
                  record.
                </p>
              ) : null}

              <div className="mc-verdict__countdown">
                <span className="mc-verdict__countdown-label">
                  {countdownLabel}
                </span>
                <span className="mc-verdict__countdown-line">
                  {countdownMs > 0 ? (
                    <>
                      The next case opens in{' '}
                      <strong>{formatCountdown(countdownMs)}</strong>.
                    </>
                  ) : (
                    'The next case is opening now.'
                  )}
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <Confetti active={showConfetti} />
      </div>
    </div>
  );
};

export const VerdictCeremony = (props: VerdictCeremonyProps) => {
  if (!props.open) {
    return null;
  }

  return <VerdictCeremonyDialog {...props} />;
};
