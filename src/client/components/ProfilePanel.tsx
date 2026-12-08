import { useId } from 'react';
import { ACHIEVEMENT_CATALOG } from '../../shared/constants';
import {
  specialTitleForAchievement,
  titleForRank,
  type SpecialTitle,
} from '../../shared/titles';
import type {
  AchievementView,
  CertificateRecord,
  PlayerView,
} from '../../shared/types';
import type { ProfileHistoryEntry } from '../../shared/api';
import './ProfilePanel.css';

export type ProfilePanelProps = {
  player: PlayerView | null;
  history: ProfileHistoryEntry[];
  certificates: CertificateRecord[];
  isLoggedIn: boolean;
  rank?: number | null;
  aura?: number;
  onSignIn: () => void;
  onRefresh: () => void;
  onViewCertificate: (certificate: CertificateRecord) => void;
  onShareMeme: (captionId: string, channel: 'reddit' | 'external') => void;
};

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const HISTORY_CAPTION_LIMIT = 120;
const LOCK_ICON = '\uD83D\uDD12';
const FIRE_ICON = '\uD83D\uDD25';
const SPARKLE_ICON = '\u2726';
const REFRESH_ICON = '\u21bb';

const DATE_KEY_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const TIMESTAMP_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

function formatDateKey(dateKey: string): string {
  const match = DATE_KEY_PATTERN.exec(dateKey);
  if (match === null) {
    return dateKey;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return dateKey;
  }
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (Number.isNaN(date.getTime())) {
    return dateKey;
  }
  return DATE_KEY_FORMATTER.format(date);
}

function formatUnlock(
  timestamp: number
): { label: string; dateTime: string } | null {
  if (!Number.isFinite(timestamp)) {
    return null;
  }
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return {
    label: TIMESTAMP_FORMATTER.format(date),
    dateTime: date.toISOString(),
  };
}

function certificateSessionLabel(sessionId: string): string {
  if (sessionId.endsWith(':day')) {
    return 'Day session';
  }
  if (sessionId.endsWith(':night')) {
    return 'Night session';
  }
  return 'Session';
}

function formatNet(net: number): string {
  if (!Number.isFinite(net)) {
    return '0';
  }
  const rounded = Math.round(net);
  if (rounded > 0) {
    return `+${rounded}`;
  }
  if (rounded < 0) {
    return `\u2212${Math.abs(rounded)}`;
  }
  return '0';
}

function captionSnippet(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length === 0) {
    return '\u2014';
  }
  if (normalized.length <= HISTORY_CAPTION_LIMIT) {
    return normalized;
  }
  return `${normalized.slice(0, HISTORY_CAPTION_LIMIT).trimEnd()}\u2026`;
}

function sealInitial(username: string): string {
  const trimmed = username.trim();
  const first = trimmed[0];
  return first === undefined ? '?' : first.toUpperCase();
}

export const ProfilePanel = ({
  player,
  history,
  certificates,
  isLoggedIn,
  rank,
  aura,
  onSignIn,
  onRefresh,
  onViewCertificate,
  onShareMeme,
}: ProfilePanelProps) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const headingId = `${id}-profile`;
  const titlesHeadingId = `${id}-titles`;
  const certificatesHeadingId = `${id}-certificates`;

  if (!isLoggedIn) {
    return (
      <section className="mc-profile" aria-labelledby={`${id}-signin`}>
        <div className="mc-profile__signin">
          <p className="mc-kicker">The record</p>
          <h2 className="mc-profile__signin-title" id={`${id}-signin`}>
            The record needs a name
          </h2>
          <p className="mc-profile__signin-text">
            Sign in to open your case file, keep your streak, and earn titles
            the court remembers.
          </p>
          <button
            type="button"
            className="mc-btn mc-btn--gold"
            onClick={onSignIn}
          >
            Sign in to Reddit
          </button>
        </div>
      </section>
    );
  }

  if (player === null) {
    return (
      <section className="mc-profile" aria-labelledby={headingId}>
        <div className="mc-profile__empty" role="status" aria-live="polite">
          <h2 className="mc-profile__empty-title" id={headingId}>
            {'Opening your case file\u2026'}
          </h2>
          <p className="mc-profile__empty-text">
            The clerk is pulling your record from the archive.
          </p>
          <button
            type="button"
            className="mc-btn mc-btn--ghost mc-profile__refresh"
            aria-label="Refresh profile"
            title="Refresh profile"
            onClick={onRefresh}
          >
            <span aria-hidden="true">{REFRESH_ICON}</span>
          </button>
        </div>
      </section>
    );
  }

  const displayName =
    player.username.trim().length > 0 ? player.username.trim() : 'anonymous';
  const resolvedRank =
    rank !== undefined &&
    rank !== null &&
    Number.isFinite(rank) &&
    rank > 0
      ? titleForRank(rank)
      : null;
  const headerTitle =
    resolvedRank !== null ? resolvedRank.title : player.levelTitle;
  const initial = sealInitial(displayName);

  const hasNextLevel = player.xpForNext > 0;
  const progressRatio = hasNextLevel
    ? Math.min(1, Math.max(0, player.xpIntoLevel / player.xpForNext))
    : 1;
  const progressPercent = Math.round(progressRatio * 100);
  const xpLabel = hasNextLevel
    ? `${player.xpIntoLevel} / ${player.xpForNext} XP`
    : `${player.xp} XP \u00b7 Max level`;
  const xpText = hasNextLevel
    ? `${player.xpIntoLevel} of ${player.xpForNext} XP toward level ${
        player.level + 1
      }`
    : `Level ${player.level}, maximum level reached`;

  const stats: ReadonlyArray<{ label: string; value: string }> = [
    { label: 'XP', value: String(player.xp) },
    { label: 'Level', value: String(player.level) },
    { label: 'Wins', value: String(player.wins) },
    { label: 'Submissions', value: String(player.submissions) },
    { label: 'Votes received', value: String(player.votesReceived) },
    { label: 'Days played', value: String(player.daysPlayed) },
    { label: 'Streak', value: String(player.streak) },
    {
      label: 'Best rank',
      value: player.bestRank !== undefined ? `#${player.bestRank}` : '\u2014',
    },
  ];

  const achievementsById = new Map<string, AchievementView>();
  for (const achievement of player.achievements) {
    achievementsById.set(achievement.id, achievement);
  }

  const unlockedAchievementCount = ACHIEVEMENT_CATALOG.reduce(
    (count, definition) => {
      const entry = achievementsById.get(definition.id);
      return entry?.unlockedAt !== undefined ? count + 1 : count;
    },
    0
  );

  const earnedSpecialTitles: SpecialTitle[] = [];
  for (const achievement of player.achievements) {
    if (achievement.unlockedAt === undefined) {
      continue;
    }
    const special = specialTitleForAchievement(achievement.id);
    if (special === undefined) {
      continue;
    }
    if (
      !earnedSpecialTitles.some(
        (entry) => entry.achievementId === special.achievementId
      )
    ) {
      earnedSpecialTitles.push(special);
    }
  }

  const lockedTitleTeasers: SpecialTitle[] = [];
  for (const definition of ACHIEVEMENT_CATALOG) {
    const unlocked = achievementsById.get(definition.id);
    if (unlocked?.unlockedAt !== undefined) {
      continue;
    }
    const special = specialTitleForAchievement(definition.id);
    if (special === undefined) {
      continue;
    }
    lockedTitleTeasers.push(special);
    if (lockedTitleTeasers.length === 2) {
      break;
    }
  }

  const showAura = aura !== undefined && Number.isFinite(aura);

  return (
    <section className="mc-profile" aria-labelledby={headingId}>
      <header className="mc-profile__head">
        <div className="mc-profile__seal" aria-hidden="true">
          <span className="mc-profile__seal-letter">{initial}</span>
        </div>

        <div className="mc-profile__identity">
          <p className="mc-kicker">The record</p>
          <h2 className="mc-profile__name" id={headingId}>
            u/{displayName}
          </h2>
          <p className="mc-profile__title">{headerTitle}</p>
          <p className="mc-profile__level">
            Level {player.level} {'\u00b7'} {player.levelTitle}
          </p>
        </div>

        <button
          type="button"
          className="mc-btn mc-btn--ghost mc-btn--icon mc-profile__refresh"
          aria-label="Refresh profile"
          title="Refresh profile"
          onClick={onRefresh}
        >
          <span aria-hidden="true">{REFRESH_ICON}</span>
        </button>

        <div className="mc-profile__xp">
          <div className="mc-profile__xp-meta">
            <span>Level progress</span>
            <span>{xpLabel}</span>
          </div>
          <div
            className="mc-profile__xp-bar"
            role="progressbar"
            aria-label="Level progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
            aria-valuetext={xpText}
          >
            <span
              className="mc-profile__xp-fill"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="mc-profile__chips">
          <span className="mc-chip mc-chip--gold">
            <span aria-hidden="true">{FIRE_ICON}</span>
            <span>
              {player.streak} day{player.streak === 1 ? '' : 's'} streak
            </span>
          </span>
          {showAura ? (
            <span className="mc-chip mc-chip--teal" aria-label={`${aura} aura`}>
              <span aria-hidden="true">{SPARKLE_ICON}</span>
              <span>{aura} Aura</span>
            </span>
          ) : null}
        </div>
      </header>

      <section className="mc-profile__section" aria-labelledby={`${id}-stats`}>
        <h3 className="mc-profile__section-title" id={`${id}-stats`}>
          Your numbers
        </h3>
        <dl className="mc-profile__stats">
          {stats.map((stat) => (
            <div className="mc-profile__stat" key={stat.label}>
              <dt className="mc-profile__stat-label">{stat.label}</dt>
              <dd className="mc-profile__stat-value">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        className="mc-profile__section"
        aria-labelledby={titlesHeadingId}
      >
        <h3 className="mc-profile__section-title" id={titlesHeadingId}>
          Your titles
        </h3>
        <div className="mc-profile__titles">
          {resolvedRank !== null ? (
            <article className="mc-profile__title-card">
              <p className="mc-profile__title-kicker">Rank title</p>
              <p className="mc-profile__title-name">{resolvedRank.title}</p>
              <p className="mc-profile__title-hint">
                {resolvedRank.description}
              </p>
            </article>
          ) : null}

          {earnedSpecialTitles.map((special) => (
            <article
              className="mc-profile__title-card"
              key={special.achievementId}
            >
              <p className="mc-profile__title-kicker">Unlocked</p>
              <p className="mc-profile__title-name">{special.title}</p>
              <p className="mc-profile__title-hint">{special.hint}</p>
            </article>
          ))}

          {lockedTitleTeasers.map((special) => (
            <article
              className="mc-profile__title-card mc-profile__title-card--locked"
              key={`locked-${special.achievementId}`}
            >
              <p className="mc-profile__title-kicker">
                <span aria-hidden="true">{LOCK_ICON}</span> Locked title
              </p>
              <p className="mc-profile__title-name">{special.title}</p>
              <p className="mc-profile__title-hint">{special.hint}</p>
            </article>
          ))}
        </div>
      </section>

      <section
        className="mc-profile__section"
        aria-labelledby={certificatesHeadingId}
      >
        <h3 className="mc-profile__section-title" id={certificatesHeadingId}>
          My certificates
        </h3>
        {certificates.length === 0 ? (
          <div className="mc-profile__empty" role="status">
            <p className="mc-profile__empty-text">
              No certificates yet — one is created when a session result is
              published.
            </p>
          </div>
        ) : (
          <ul
            className="mc-profile__certificates"
            role="list"
            aria-label="Your certificates"
          >
            {certificates.map((certificate) => (
              <li
                className="mc-cert-row"
                key={certificate.sessionId}
                data-certificate-session={certificate.sessionId}
              >
                <div className="mc-cert-row__head">
                  <span className="mc-cert-row__date">
                    {formatDateKey(certificate.dateKey)} &middot;{' '}
                    {certificateSessionLabel(certificate.sessionId)}
                  </span>
                  <span className="mc-cert-row__rank">
                    {certificate.rank > 0
                      ? `Rank #${certificate.rank}`
                      : 'Rank \u2014'}
                  </span>
                </div>
                <p className="mc-cert-row__title">
                  {certificate.title}
                  {certificate.isChampion ? (
                    <span className="mc-cert-row__champion">Champion</span>
                  ) : null}
                </p>
                <p className="mc-cert-row__case">{certificate.caseTitle}</p>
                <p className="mc-cert-row__stats">
                  W {certificate.wins} &middot; L {certificate.losses} &middot;
                  net {formatNet(certificate.netScore)}
                </p>
                <div className="mc-cert-row__actions">
                  <button
                    type="button"
                    className="mc-btn mc-btn--secondary mc-btn--sm"
                    onClick={() => {
                      onViewCertificate(certificate);
                    }}
                  >
                    View certificate
                  </button>
                  <button
                    type="button"
                    className="mc-btn mc-btn--ghost mc-btn--sm"
                    onClick={() => {
                      onShareMeme(certificate.captionId, 'external');
                    }}
                  >
                    Share to other apps
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="mc-profile__section mc-profile__disclosure">
        <summary className="mc-profile__summary">
          Achievements ({unlockedAchievementCount}/{ACHIEVEMENT_CATALOG.length}{' '}
          unlocked)
        </summary>
        <ul className="mc-profile__achievements" role="list">
          {ACHIEVEMENT_CATALOG.map((definition) => {
            const unlocked = achievementsById.get(definition.id);
            const unlockedAt = unlocked?.unlockedAt;
            const isUnlocked = unlockedAt !== undefined;
            const unlock =
              unlockedAt !== undefined ? formatUnlock(unlockedAt) : null;

            return (
              <li
                className={`mc-achievement${
                  isUnlocked ? '' : ' mc-achievement--locked'
                }`}
                key={definition.id}
              >
                <span className="mc-achievement__icon" aria-hidden="true">
                  {definition.icon}
                </span>
                <div className="mc-achievement__body">
                  <p className="mc-achievement__name">
                    {isUnlocked ? null : (
                      <span className="mc-visually-hidden">Locked: </span>
                    )}
                    {definition.name}
                  </p>
                  <p className="mc-achievement__desc">
                    {definition.description}
                  </p>
                  {unlock !== null ? (
                    <time
                      className="mc-achievement__unlock"
                      dateTime={unlock.dateTime}
                    >
                      Unlocked {unlock.label}
                    </time>
                  ) : null}
                </div>
                {isUnlocked ? null : (
                  <span className="mc-achievement__lock" aria-hidden="true">
                    {LOCK_ICON}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </details>

      <details className="mc-profile__section mc-profile__disclosure">
        <summary className="mc-profile__summary">
          Case history ({history.length})
        </summary>
        {history.length === 0 ? (
          <div className="mc-profile__empty" role="status">
            <p className="mc-profile__empty-text">
              No cases on your record yet. The next docket is yours.
            </p>
          </div>
        ) : (
          <ol
            className="mc-profile__history"
            role="list"
            aria-label="Your case history"
            tabIndex={0}
          >
            {history.map((entry, index) => (
              <li
                className="mc-history-row"
                key={`${entry.dateKey}-${index}`}
              >
                <div className="mc-history-row__head">
                  <span className="mc-history-row__case">
                    {entry.caseTitle}
                  </span>
                  <time
                    className="mc-history-row__date"
                    dateTime={entry.dateKey}
                  >
                    {formatDateKey(entry.dateKey)}
                  </time>
                </div>
                <p className="mc-history-row__caption">
                  {captionSnippet(entry.caption)}
                </p>
                <div className="mc-history-row__stats">
                  <span>
                    {entry.votes} {entry.votes === 1 ? 'vote' : 'votes'}
                  </span>
                  <span>Rank #{entry.rank}</span>
                  <span>{entry.points} pts</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </details>
    </section>
  );
};