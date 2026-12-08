import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { VerdictView } from '../../shared/types';
import { titleForRank } from '../../shared/titles';
import { exhibitUrl } from '../api';
import { Confetti } from './Confetti';
import { MentionText } from './MentionText';
import { TitleBadge } from './TitleBadge';
import './HallOfFameModal.css';

export type HallOfFameModalProps = {
  open: boolean;
  verdict: VerdictView | null;
  caseTitle?: string;
  username?: string;
  onClose: () => void;
  onEnterCourt: () => void;
};

type PodiumRow = {
  id: string;
  rank: number;
  authorName: string;
  text: string;
  votes: number;
  isClerk: boolean;
  wins?: number;
  losses?: number;
  netScore?: number;
  imageUrl?: string;
  imageAlt?: string;
};

type FireworkBurstStyle = CSSProperties & {
  '--mc-hall-burst-delay': string;
  '--mc-hall-burst-color': string;
};

type FireworkSparkStyle = CSSProperties & {
  '--mc-hall-spark-angle': string;
};

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const PODIUM_ORDER = [2, 1, 3] as const;
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const FIREWORK_BURSTS = [
  { left: '16%', top: '18%', delay: '0s', color: '#f2c766' },
  { left: '82%', top: '12%', delay: '0.45s', color: '#45b3a8' },
  { left: '50%', top: '7%', delay: '0.9s', color: '#e8b64c' },
] as const;

const FIREWORK_SPARKS = Array.from({ length: 12 }, (_, index) => index);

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

function formatNet(net: number): string {
  if (net > 0) {
    return `+${net}`;
  }
  if (net < 0) {
    return `\u2212${Math.abs(net)}`;
  }
  return '0';
}

function scoreLabel(row: {
  votes: number;
  wins?: number;
  losses?: number;
  netScore?: number;
}): string {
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
  return `${row.votes} ${row.votes === 1 ? 'vote' : 'votes'}`;
}

function toPodiumRow(row: VerdictView['top'][number]): PodiumRow {
  const mapped: PodiumRow = {
    id: row.id,
    rank: row.rank,
    authorName: row.authorName,
    text: row.text,
    votes: row.votes,
    isClerk: row.isClerk,
  };
  if (row.wins !== undefined) {
    mapped.wins = row.wins;
  }
  if (row.losses !== undefined) {
    mapped.losses = row.losses;
  }
  if (row.netScore !== undefined) {
    mapped.netScore = row.netScore;
  }
  if (row.imageUrl !== undefined) {
    mapped.imageUrl = row.imageUrl;
  }
  if (row.imageAlt !== undefined) {
    mapped.imageAlt = row.imageAlt;
  }
  return mapped;
}

function championToRow(
  champion: NonNullable<VerdictView['champion']>
): PodiumRow {
  const mapped: PodiumRow = {
    id: champion.id,
    rank: 1,
    authorName: champion.authorName,
    text: champion.text,
    votes: champion.votes,
    isClerk: champion.isClerk,
  };
  if (champion.wins !== undefined) {
    mapped.wins = champion.wins;
  }
  if (champion.losses !== undefined) {
    mapped.losses = champion.losses;
  }
  if (champion.netScore !== undefined) {
    mapped.netScore = champion.netScore;
  }
  if (champion.imageUrl !== undefined) {
    mapped.imageUrl = champion.imageUrl;
  }
  if (champion.imageAlt !== undefined) {
    mapped.imageAlt = champion.imageAlt;
  }
  return mapped;
}

function buildPodiumRows(verdict: VerdictView): PodiumRow[] {
  const rows = verdict.top
    .slice(0, 3)
    .map(toPodiumRow)
    .sort((a, b) => a.rank - b.rank);
  const champion = verdict.champion;
  if (champion === undefined || rows.some((row) => row.id === champion.id)) {
    return rows.slice(0, 3);
  }
  const withChampion = [
    championToRow(champion),
    ...rows.filter((row) => row.rank !== 1),
  ];
  return withChampion.sort((a, b) => a.rank - b.rank).slice(0, 3);
}

function podiumDelay(place: number): string {
  if (place === 1) {
    return '0.12s';
  }
  if (place === 2) {
    return '0.04s';
  }
  return '0.2s';
}

const Fireworks = () => (
  <div
    className="mc-hall__fireworks"
    data-testid="hall-of-fame-fireworks"
    aria-hidden="true"
  >
    {FIREWORK_BURSTS.map((burst) => {
      const burstStyle: FireworkBurstStyle = {
        left: burst.left,
        top: burst.top,
        '--mc-hall-burst-delay': burst.delay,
        '--mc-hall-burst-color': burst.color,
      };
      return (
        <span className="mc-hall__burst" style={burstStyle} key={burst.left}>
          {FIREWORK_SPARKS.map((spark) => {
            const sparkStyle: FireworkSparkStyle = {
              '--mc-hall-spark-angle': `${spark * 30}deg`,
            };
            return (
              <span className="mc-hall__spark" style={sparkStyle} key={spark} />
            );
          })}
        </span>
      );
    })}
  </div>
);

const HallOfFameDialog = ({
  open,
  verdict,
  caseTitle,
  username,
  onClose,
  onEnterCourt,
}: HallOfFameModalProps & { verdict: VerdictView }) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `mc-hall-${id}-title`;
  const summaryId = `mc-hall-${id}-summary`;

  const prefersReducedMotion = usePrefersReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      const panel = panelRef.current;
      if (panel === null) {
        return;
      }
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) {
        event.preventDefault();
        panel.focus();
        return;
      }
      if (event.shiftKey) {
        if (document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
        return;
      }
      if (document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previous?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const body = document.body;
    const previousOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
    return () => {
      body.style.overflow = previousOverflow;
    };
  }, [open]);

  const champion = verdict.champion;
  const championImage =
    champion === undefined ? undefined : exhibitUrl(champion.imageUrl);
  const championImageAltText = champion?.imageAlt?.trim() ?? '';
  const championImageAlt =
    championImageAltText.length > 0
      ? championImageAltText
      : champion !== undefined
        ? `Winning meme by u/${champion.authorName}`
        : 'Winning meme';
  const judgeQuip = verdict.judgeQuip.trim();
  const caseLabel =
    caseTitle !== undefined && caseTitle.trim().length > 0
      ? caseTitle.trim()
      : 'The previous docket';
  const normalizedUsername = (username ?? '').trim().toLowerCase();
  const isWinner =
    champion !== undefined &&
    normalizedUsername.length > 0 &&
    normalizedUsername === champion.authorName.trim().toLowerCase();
  const championTitle = titleForRank(1).title;
  const podiumRows = buildPodiumRows(verdict);
  const clerkOnly = verdict.status === 'empty' || verdict.submissionCount === 0;
  const noChampionMessage = clerkOnly
    ? "Only the Clerk's exhibit was on the record this session. No player champion was crowned."
    : 'No player champion was crowned for this session.';

  return (
    <div
      className="mc-hall"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="mc-hall__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={summaryId}
        tabIndex={-1}
        ref={panelRef}
      >
        <div className="mc-hall__spotlight" aria-hidden="true" />

        <button
          type="button"
          className="mc-hall__close"
          ref={closeRef}
          aria-label="Dismiss Hall of Fame reveal"
          onClick={onClose}
        >
          <span aria-hidden="true">&times;</span>
        </button>

        <div className="mc-hall__body">
          {isWinner ? (
            <div className="mc-hall__winner" role="status">
              <span className="mc-hall__winner-crown" aria-hidden="true">
                <svg viewBox="0 0 64 44" focusable="false">
                  <path
                    d="M6 36 L10 12 L24 24 L32 6 L40 24 L54 12 L58 36 Z"
                    fill="currentColor"
                  />
                  <rect
                    x="6"
                    y="39"
                    width="52"
                    height="4"
                    rx="2"
                    fill="currentColor"
                  />
                </svg>
              </span>
              <div>
                <p className="mc-hall__winner-line">
                  You are the MEMEJURY champion
                </p>
                <p className="mc-hall__winner-sub">
                  Your meme tops the previous docket.
                </p>
              </div>
            </div>
          ) : null}

          <header className="mc-hall__head">
            <p className="mc-hall__kicker">Hall of Fame &middot; Olympiad</p>
            <h2 className="mc-hall__title" id={titleId}>
              The verdict is in
            </h2>
            <p className="mc-hall__case" id={summaryId}>
              {caseLabel}
            </p>
          </header>

          {champion !== undefined ? (
            <>
              <section className="mc-hall__champion" aria-label="Champion">
                <div className="mc-hall__champion-head">
                  <TitleBadge title={championTitle} size={76} />
                  <div className="mc-hall__champion-copy">
                    <p className="mc-hall__label">Champion</p>
                    <p className="mc-hall__name">
                      <MentionText text={`u/${champion.authorName}`} />
                    </p>
                    <p className="mc-hall__score">{scoreLabel(champion)}</p>
                  </div>
                  {isWinner ? (
                    <span className="mc-chip mc-chip--gold">Your meme</span>
                  ) : null}
                </div>
                <p className="mc-hall__caption">
                  <MentionText text={champion.text} />
                </p>
                {championImage !== undefined ? (
                  <img
                    className="mc-hall__image"
                    src={championImage}
                    alt={championImageAlt}
                    width={640}
                    height={420}
                    loading="lazy"
                    decoding="async"
                  />
                ) : null}
              </section>

              {podiumRows.length > 0 ? (
                <section
                  className="mc-hall__podium"
                  aria-label="Top three memes"
                >
                  <h3 className="mc-hall__kicker">Top three</h3>
                  <div className="mc-hall__podium-grid">
                    {PODIUM_ORDER.map((place) => {
                      const row = podiumRows.find(
                        (entry) => entry.rank === place
                      );
                      if (row === undefined) {
                        return (
                          <div
                            className="mc-hall__podium-gap"
                            aria-hidden="true"
                            key={`gap-${place}`}
                          />
                        );
                      }
                      const badgeSize = place === 1 ? 46 : 38;
                      return (
                        <article
                          className={`mc-hall__podium-card mc-hall__podium-card--place-${place}`}
                          style={{ animationDelay: podiumDelay(place) }}
                          key={row.id}
                        >
                          <TitleBadge
                            title={titleForRank(row.rank).title}
                            size={badgeSize}
                          />
                          <span className="mc-hall__place">#{row.rank}</span>
                          <p className="mc-hall__podium-name">
                            <MentionText text={`u/${row.authorName}`} />
                          </p>
                          <p className="mc-hall__podium-text">
                            <MentionText text={row.text} />
                          </p>
                          <p className="mc-hall__podium-score">
                            {scoreLabel(row)}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ) : null}
            </>
          ) : (
            <section
              className="mc-hall__empty"
              aria-label="No champion crowned"
            >
              <p className="mc-hall__kicker">No champion crowned</p>
              <p className="mc-hall__empty-copy">{noChampionMessage}</p>
              {clerkOnly ? (
                <span className="mc-chip mc-chip--teal">
                  Clerk&apos;s exhibit only
                </span>
              ) : null}
            </section>
          )}

          {judgeQuip.length > 0 ? (
            <blockquote className="mc-hall__quip">
              <p>&ldquo;{judgeQuip}&rdquo;</p>
              <footer>&mdash; The Judge</footer>
            </blockquote>
          ) : null}
        </div>

        <footer className="mc-hall__foot">
          <button
            type="button"
            className="mc-btn mc-btn--gold mc-hall__enter"
            onClick={onEnterCourt}
          >
            Enter Court
          </button>
        </footer>

        <Confetti active={champion !== undefined && !prefersReducedMotion} />
        {isWinner && !prefersReducedMotion ? <Fireworks /> : null}
      </div>
    </div>
  );
};

export const HallOfFameModal = (props: HallOfFameModalProps) => {
  if (!props.open || props.verdict === null) {
    return null;
  }

  return <HallOfFameDialog {...props} verdict={props.verdict} />;
};
