import { useId, useState } from 'react';
import {
  SUBMIT_XP,
  VOTE_RECEIVED_POINTS,
  WIN_POINTS,
} from '../../shared/constants';
import {
  RANK_TITLES,
  specialTitleForAchievement,
  titleForRank,
  type RankTitle,
  type SpecialTitle,
} from '../../shared/titles';
import type {
  LeaderboardResponse,
  LeaderboardRow,
  PlayerView,
} from '../../shared/types';
import type { LeaderboardBoard } from '../hooks/useCourt';
import './Leaderboard.css';

export type LeaderboardProps = {
  board: LeaderboardBoard;
  data: LeaderboardResponse | null;
  player?: PlayerView | null;
  isLoggedIn: boolean;
  onChangeBoard: (b: LeaderboardBoard) => void;
  onRefresh: () => void;
  onSignIn: () => void;
};

type LeaderboardRowExtras = {
  title?: string;
  aura?: string | number;
};

type AugmentedLeaderboardRow = LeaderboardRow & LeaderboardRowExtras;

const BOARD_COPY: Record<
  LeaderboardBoard,
  { label: string; explanation: string }
> = {
  daily: {
    label: 'Daily Court',
    explanation:
      'Votes received in the latest completed case. The board unlocks at 00:00 UTC once the verdict is in.',
  },
  weekly: {
    label: 'This Week',
    explanation:
      'Points earned this week from submissions, votes received, and podium placements.',
  },
  all: {
    label: 'Supreme Court',
    explanation:
      'Points earned across every case in the court record, all-time.',
  },
};

const BOARD_TABS: ReadonlyArray<{ id: LeaderboardBoard; label: string }> = [
  { id: 'daily', label: BOARD_COPY.daily.label },
  { id: 'weekly', label: BOARD_COPY.weekly.label },
  { id: 'all', label: BOARD_COPY.all.label },
];

function readRowExtras(row: LeaderboardRow): AugmentedLeaderboardRow {
  return row;
}

function rankRangeLabel(band: RankTitle): string {
  if (band.minRank === band.maxRank) {
    return `#${band.minRank}`;
  }
  if (!Number.isFinite(band.maxRank)) {
    return `#${band.minRank}+`;
  }
  return `#${band.minRank}\u2013${band.maxRank}`;
}

export const Leaderboard = ({
  board,
  data,
  player,
  isLoggedIn,
  onChangeBoard,
  onRefresh,
  onSignIn,
}: LeaderboardProps) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const headingId = `${id}-title`;
  const rulesId = `${id}-rules`;
  const ladderId = `${id}-ladder`;

  const [rulesOpen, setRulesOpen] = useState(false);
  const [ladderOpen, setLadderOpen] = useState(false);

  const [firstPlace, secondPlace, thirdPlace] = WIN_POINTS;
  const boardInfo = BOARD_COPY[board];
  const scoreLabel = board === 'daily' ? 'votes' : 'points';
  const viewerId = player?.userId ?? null;

  const topRows = data === null ? [] : data.rows.slice(0, 20);
  const you = data?.you ?? null;
  const youInTop =
    you !== null && topRows.some((row) => row.userId === you.userId);
  const showPinnedYou =
    isLoggedIn && you !== null && (you.rank > 20 || !youInTop);

  const earnedSpecialTitles: SpecialTitle[] = [];
  for (const achievement of player?.achievements ?? []) {
    if (achievement.unlockedAt === undefined) {
      continue;
    }
    const special = specialTitleForAchievement(achievement.id);
    if (
      special !== undefined &&
      !earnedSpecialTitles.some(
        (entry) => entry.achievementId === special.achievementId
      )
    ) {
      earnedSpecialTitles.push(special);
    }
  }

  const renderRow = (row: LeaderboardRow) => {
    const extras = readRowExtras(row);
    const customTitle =
      typeof extras.title === 'string' ? extras.title.trim() : '';
    const rankTitle = titleForRank(row.rank);
    const titleText =
      customTitle.length > 0 ? customTitle : `The ${rankTitle.title}`;
    const rawAura: unknown = extras.aura;
    const auraText =
      typeof rawAura === 'string'
        ? rawAura.trim()
        : typeof rawAura === 'number' && Number.isFinite(rawAura)
          ? String(rawAura)
          : '';
    const achievementText = row.achievement?.trim() ?? '';
    const isPodium = row.rank >= 1 && row.rank <= 3;
    const userIsYou =
      row.isYou === true || (viewerId !== null && row.userId === viewerId);
    const displayName =
      row.username.trim().length > 0 ? row.username : 'anonymous';
    const winsLabel = `${row.wins} ${row.wins === 1 ? 'win' : 'wins'}`;
    const streakLabel = `${row.streak} day${
      row.streak === 1 ? '' : 's'
    } streak`;

    return (
      <div
        className={`mc-lb__row${isPodium ? ' mc-lb__row--podium' : ''}${
          userIsYou ? ' mc-lb__row--you' : ''
        }`}
      >
        <span
          className={`mc-lb__rank${isPodium ? ' mc-lb__rank--podium' : ''}`}
          data-rank={row.rank}
        >
          <span aria-hidden="true">{row.rank}</span>
          <span className="mc-visually-hidden">Rank {row.rank}</span>
        </span>

        <div className="mc-lb__identity">
          <p className="mc-lb__name">
            <span className="mc-lb__username">{displayName}</span>
            <span className="mc-lb__dash" aria-hidden="true">
              {' \u2014 '}
            </span>
            <span className="mc-lb__title">{titleText}</span>
            {userIsYou ? <span className="mc-lb__you-tag">You</span> : null}
          </p>

          <div className="mc-lb__meta">
            <span className="mc-lb__meta-item">{winsLabel}</span>
            <span className="mc-lb__meta-item">{streakLabel}</span>
            {auraText.length > 0 ? (
              <span className="mc-lb__aura" aria-label={`${auraText} aura`}>
                <span aria-hidden="true">
                  {'\u2726'} {auraText} Aura
                </span>
              </span>
            ) : null}
            {achievementText.length > 0 ? (
              <span className="mc-lb__badge" title={achievementText}>
                {achievementText}
              </span>
            ) : null}
          </div>
        </div>

        <div className="mc-lb__score">
          <span className="mc-lb__score-value">{row.score}</span>
          <span className="mc-lb__score-label">{scoreLabel}</span>
        </div>
      </div>
    );
  };

  return (
    <section className="mc-lb" aria-labelledby={headingId}>
      <header className="mc-lb__head">
        <div className="mc-lb__head-copy">
          <p className="mc-kicker">The record</p>
          <h2 className="mc-lb__heading" id={headingId}>
            The Supreme Court
          </h2>
          <p className="mc-lb__subtitle">
            Daily verdicts, weekly points, and the all-time record, all in one
            docket.
          </p>
        </div>
        <button
          type="button"
          className="mc-btn mc-btn--ghost mc-lb__refresh"
          aria-label="Refresh leaderboard"
          onClick={onRefresh}
        >
          <span aria-hidden="true">{'\u21bb'}</span> Refresh
        </button>
      </header>

      <div className="mc-lb__tabs" role="group" aria-label="Leaderboard period">
        {BOARD_TABS.map((tab) => {
          const active = tab.id === board;
          return (
            <button
              key={tab.id}
              type="button"
              className={`mc-lb__tab${active ? ' mc-lb__tab--active' : ''}`}
              aria-pressed={active}
              onClick={() => onChangeBoard(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="mc-lb__info">
        <p className="mc-lb__info-text">{boardInfo.explanation}</p>
        {data !== null && data.label.trim().length > 0 ? (
          <span className="mc-lb__info-label">{data.label}</span>
        ) : null}
      </div>

      {!isLoggedIn ? (
        <div className="mc-lb__signin">
          <div className="mc-lb__signin-copy">
            <p className="mc-lb__signin-title">Your seat is still open.</p>
            <p className="mc-lb__signin-text">
              Sign in to keep your rank, streak, and titles on the record.
            </p>
          </div>
          <button
            type="button"
            className="mc-btn mc-btn--secondary"
            onClick={onSignIn}
          >
            Sign in to Reddit
          </button>
        </div>
      ) : null}

      <button
        type="button"
        className="mc-lb__toggle"
        aria-expanded={rulesOpen}
        aria-controls={rulesId}
        onClick={() => setRulesOpen((open) => !open)}
      >
        <span>How points work</span>
        <span className="mc-lb__toggle-icon" aria-hidden="true">
          {rulesOpen ? '\u2212' : '+'}
        </span>
      </button>

      {rulesOpen ? (
        <div className="mc-lb__rules" id={rulesId}>
          <ul className="mc-lb__rules-list">
            <li>
              <strong>+{SUBMIT_XP}</strong> for each submission that makes the
              docket.
            </li>
            <li>
              <strong>+{VOTE_RECEIVED_POINTS}</strong> for every vote your
              caption receives.
            </li>
            <li>
              <strong>+{firstPlace}</strong> for 1st,{' '}
              <strong>+{secondPlace}</strong> for 2nd, and{' '}
              <strong>+{thirdPlace}</strong> for 3rd.
            </li>
            <li>
              Tie-break: score, then wins, then earlier participation, then
              username.
            </li>
          </ul>
          <p className="mc-lb__rules-note">
            Daily Court counts votes in the latest completed case. This Week and
            Supreme Court count points.
          </p>
        </div>
      ) : null}

      {data === null ? (
        <div
          className="mc-lb__pending"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <p className="mc-lb__pending-title">{'Reading the record\u2026'}</p>
          <p className="mc-lb__pending-text">
            The clerk is tallying the docket.
          </p>
        </div>
      ) : data.pending === true ? (
        <div className="mc-lb__pending" role="status" aria-live="polite">
          <p className="mc-lb__pending-title">
            {'Verdict pending \u2014 the board unlocks at 00:00 UTC.'}
          </p>
          <p className="mc-lb__pending-text">
            Daily Court counts votes from the latest completed case.
          </p>
        </div>
      ) : topRows.length === 0 ? (
        <div className="mc-lb__empty" role="status" aria-live="polite">
          <p className="mc-lb__empty-title">
            {'No defendants yet. The first caption sets the tone.'}
          </p>
          <p className="mc-lb__empty-text">
            {board === 'daily'
              ? 'The daily board fills after the latest verdict.'
              : 'The record is waiting for its first name.'}
          </p>
        </div>
      ) : (
        <ol className="mc-lb__list" role="list" aria-label="Leaderboard rows">
          {topRows.map((row) => (
            <li key={row.userId}>{renderRow(row)}</li>
          ))}
          {showPinnedYou && you !== null ? (
            <li className="mc-lb__you">
              <p className="mc-lb__you-label">Your standing</p>
              {renderRow(you)}
            </li>
          ) : null}
        </ol>
      )}

      <button
        type="button"
        className="mc-lb__toggle"
        aria-expanded={ladderOpen}
        aria-controls={ladderId}
        onClick={() => setLadderOpen((open) => !open)}
      >
        <span>Title ladder</span>
        <span className="mc-lb__toggle-icon" aria-hidden="true">
          {ladderOpen ? '\u2212' : '+'}
        </span>
      </button>

      {ladderOpen ? (
        <div className="mc-lb__ladder-wrap" id={ladderId}>
          <ol className="mc-lb__ladder" aria-label="Rank title ladder">
            {RANK_TITLES.map((band) => (
              <li
                className="mc-lb__ladder-row"
                key={`${band.minRank}-${band.maxRank}`}
              >
                <span className="mc-lb__ladder-rank">
                  {rankRangeLabel(band)}
                </span>
                <div className="mc-lb__ladder-copy">
                  <span className="mc-lb__ladder-title">
                    {band.title}
                    {band.aura ? (
                      <span className="mc-lb__aura">Aura</span>
                    ) : null}
                  </span>
                  <span className="mc-lb__ladder-desc">{band.description}</span>
                </div>
              </li>
            ))}
          </ol>
          <p className="mc-lb__ladder-note">
            Meme God is the only #1 title. Every other rung starts at #2.
          </p>

          {earnedSpecialTitles.length > 0 ? (
            <div
              className="mc-lb__special"
              aria-label="Special titles you have earned"
            >
              <p className="mc-lb__special-title">Your special titles</p>
              <ul className="mc-lb__special-list">
                {earnedSpecialTitles.map((special) => (
                  <li
                    className="mc-lb__special-item"
                    key={special.achievementId}
                  >
                    <span className="mc-lb__special-name">{special.title}</span>
                    <span className="mc-lb__special-hint">{special.hint}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mc-lb__special mc-lb__special--empty">
              {isLoggedIn
                ? 'Special titles unlock with achievements. Keep showing up.'
                : 'Sign in to see the special titles you have earned.'}
            </p>
          )}
        </div>
      ) : null}
    </section>
  );
};
