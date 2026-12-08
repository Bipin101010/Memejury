import { useId } from 'react';
import './ui.css';

export type CourtScreen =
  | 'court'
  | 'gallery'
  | 'leaders'
  | 'you'
  | 'top10'
  | 'votes'
  | 'previous';

export type HeaderProps = {
  screen: CourtScreen;
  session: 'day' | 'night';
  subredditName?: string;
  username?: string;
  isLoggedIn: boolean;
  onScreen: (screen: CourtScreen) => void;
  onComfort: () => void;
  onHow: () => void;
  onSignIn: () => void;
};

const TABS: ReadonlyArray<{ id: CourtScreen; label: string }> = [
  { id: 'court', label: 'Today' },
  { id: 'leaders', label: 'Leaders' },
  { id: 'you', label: 'You' },
];

export const Header = ({
  screen,
  session,
  subredditName,
  username,
  isLoggedIn,
  onScreen,
  onComfort,
  onHow,
  onSignIn,
}: HeaderProps) => {
  const rawId = useId();
  const sealId = `mc-seal-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const community =
    subredditName !== undefined && subredditName.length > 0
      ? `r/${subredditName}`
      : 'this community';
  const hasUsername = username !== undefined && username.length > 0;

  return (
    <header className={`mc-header mc-header--${session}`}>
      <div className="mc-header__brand">
        <svg
          className="mc-seal"
          viewBox="0 0 64 64"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <radialGradient id={`${sealId}-brass`} cx="34%" cy="26%" r="82%">
              <stop offset="0%" stopColor="#f6d98a" />
              <stop offset="48%" stopColor="var(--mc-gold, #c08a2e)" />
              <stop offset="100%" stopColor="var(--mc-gold-dim, #8a6520)" />
            </radialGradient>
            <linearGradient
              id={`${sealId}-ink`}
              x1="0"
              y1="0"
              x2="1"
              y2="1"
            >
              <stop offset="0%" stopColor="#4b2c09" />
              <stop offset="100%" stopColor="#2b1a0b" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${sealId}-brass)`} />
          <circle
            cx="32"
            cy="32"
            r="29"
            fill="none"
            stroke="rgba(255, 255, 255, 0.55)"
            strokeWidth="1.5"
          />
          <circle
            cx="32"
            cy="32"
            r="25.5"
            fill="none"
            stroke="rgba(43, 26, 11, 0.45)"
            strokeWidth="1"
            strokeDasharray="1.2 2.2"
          />
          <g
            fill="none"
            stroke={`url(#${sealId}-ink)`}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M32 17v25" />
            <path d="M20 23h24" />
            <path d="M14 20v7M50 20v7" />
            <path
              d="M14 27h10l-5 7z"
              fill="rgba(43, 26, 11, 0.16)"
            />
            <path
              d="M40 27h10l-5 7z"
              fill="rgba(43, 26, 11, 0.16)"
            />
            <path d="M28 42h8" />
            <path d="M25 46h14" />
          </g>
        </svg>

        <div className="mc-header__names">
          <span className="mc-header__name">MEMEJURY</span>
          <span className="mc-header__tagline">Every meme deserves a verdict.</span>
          <span className="mc-header__sub">
            The Honorable Court of {community}
          </span>
        </div>
      </div>

      <div className="mc-header__actions">
        <button
          type="button"
          className="mc-icon-btn"
          aria-label="Comfort and settings"
          title="Comfort and settings"
          onClick={onComfort}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M5 7h14M5 12h14M5 17h14" />
            <circle cx="9" cy="7" r="2" fill="var(--mc-paper-2, #efe0c4)" />
            <circle cx="15" cy="12" r="2" fill="var(--mc-paper-2, #efe0c4)" />
            <circle cx="10" cy="17" r="2" fill="var(--mc-paper-2, #efe0c4)" />
          </svg>
        </button>

        <button
          type="button"
          className="mc-icon-btn"
          aria-label="How it works"
          title="How it works"
          onClick={onHow}
        >
          <span className="mc-icon-btn__glyph" aria-hidden="true">
            ?
          </span>
        </button>

        {isLoggedIn ? (
          <button
            type="button"
            className="mc-user-chip"
            aria-label={
              hasUsername
                ? `Open your profile, u/${username}`
                : 'Open your profile'
            }
            onClick={() => onScreen('you')}
          >
            <span className="mc-user-chip__name">
              {hasUsername ? `u/${username}` : 'Your profile'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            className="mc-user-chip mc-user-chip--signin"
            aria-label="Sign in to Reddit"
            onClick={onSignIn}
          >
            Sign in
          </button>
        )}
      </div>

      <nav className="mc-tabs" aria-label="Court sections">
        {TABS.map((tab) => {
          const active = screen === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`mc-tab${active ? ' mc-tab--active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => onScreen(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};