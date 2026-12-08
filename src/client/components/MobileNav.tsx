import type { ReactElement } from 'react';
import type { CourtScreen } from './Header';
import './MobileNav.css';

export type MobileNavProps = {
  screen: CourtScreen;
  onScreen: (screen: CourtScreen) => void;
};

type NavTab = {
  id: CourtScreen;
  label: string;
  shortLabel: string;
};

const TABS: ReadonlyArray<NavTab> = [
  { id: 'court', label: 'Feed / Home', shortLabel: 'Feed' },
  { id: 'top10', label: 'Live Top 10', shortLabel: 'Top 10' },
  { id: 'votes', label: 'Your Votes', shortLabel: 'Votes' },
  { id: 'previous', label: 'Previous', shortLabel: 'Previous' },
];

const HomeIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M4 10.5 12 4l8 6.5" />
    <path d="M6.5 9.5V20h11V9.5" />
    <path d="M10 20v-5h4v5" />
  </svg>
);

const TopTenIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M5 19V11" />
    <path d="M10 19V6" />
    <path d="M15 19V9" />
    <path d="M20 19V4" />
    <path d="M3.5 19h17" />
  </svg>
);

const VotesIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="m4 12.5 4.5 4.5L20 6.5" />
  </svg>
);

const PreviousIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="8" />
    <path d="M12 7.5V12l3 2" />
    <path d="M4.5 4.5 7 7" />
  </svg>
);

const ICONS: Record<string, () => ReactElement> = {
  court: HomeIcon,
  top10: TopTenIcon,
  votes: VotesIcon,
  previous: PreviousIcon,
};

export const MobileNav = ({ screen, onScreen }: MobileNavProps) => {
  return (
    <nav className="mc-bottom-nav" aria-label="Mobile court sections" data-testid="bottom-nav">
      {TABS.map((tab) => {
        const active =
          tab.id === 'court'
            ? screen === 'court' || screen === 'gallery'
            : screen === tab.id;
        const Icon = ICONS[tab.id] ?? HomeIcon;
        return (
          <button
            key={tab.id}
            type="button"
            className={`mc-bottom-nav__tab${active ? ' mc-bottom-nav__tab--active' : ''}`}
            aria-current={active ? 'page' : undefined}
            aria-label={tab.label}
            onClick={() => onScreen(tab.id)}
          >
            <span className="mc-bottom-nav__icon" aria-hidden="true">
              <Icon />
            </span>
            <span className="mc-bottom-nav__label">{tab.shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
};