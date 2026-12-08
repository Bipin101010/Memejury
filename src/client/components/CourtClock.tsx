import { useEffect, useId, useState } from 'react';
import type { Phase } from '../../shared/types';
import './CourtClock.css';

export type CourtClockProps = {
  session: 'day' | 'night';
  phase: Phase;
  now: number;
  countdownMs: number;
  countdownLabel: string;
  compact?: boolean;
};

const DAY_MS = 86_400_000;

const PHASE_TEXT: Record<Phase, string> = {
  submission: 'COURT OPEN',
  voting: 'COURT OPEN',
  final: 'VERDICT SEALED',
};

const PHASE_ARIA: Record<Phase, string> = {
  submission: 'court open',
  voting: 'court open',
  final: 'verdict sealed',
};

const INFO_TEXT = `Two sessions a day. Each session is open for posting and W/L, then seals for two minutes before the result. The next session opens immediately.`;

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const MAJOR_HOURS = new Set([0, 6, 12, 18]);

type Point = {
  x: number;
  y: number;
};

function polar(radius: number, hour: number): Point {
  const angle = (hour / 24) * Math.PI * 2;
  return {
    x: 120 + Math.sin(angle) * radius,
    y: 120 - Math.cos(angle) * radius,
  };
}

const TICKS = HOURS.map((hour) => {
  const major = MAJOR_HOURS.has(hour);
  const outer = polar(101, hour);
  const inner = polar(major ? 88 : 95, hour);
  return {
    hour,
    major,
    day: hour < 12,
    x1: inner.x,
    y1: inner.y,
    x2: outer.x,
    y2: outer.y,
  };
});

const HOUR_LABELS = [
  { hour: 0, label: '00' },
  { hour: 6, label: '06' },
  { hour: 12, label: '12' },
  { hour: 18, label: '18' },
].map((item) => ({ ...item, ...polar(77, item.hour) }));

const SUN_RAYS = Array.from({ length: 8 }, (_, index) => {
  const angle = (index / 8) * Math.PI * 2;
  return {
    x1: 166 + Math.sin(angle) * 16,
    y1: 86 - Math.cos(angle) * 16,
    x2: 166 + Math.sin(angle) * 21,
    y2: 86 - Math.cos(angle) * 21,
  };
});

const STARS = [
  { x: 57, y: 62, r: 1.7 },
  { x: 91, y: 53, r: 1.1 },
  { x: 86, y: 151, r: 1.4 },
  { x: 49, y: 145, r: 1.2 },
  { x: 64, y: 179, r: 1.5 },
];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
}

export const CourtClock = ({
  session,
  phase,
  now,
  countdownMs,
  countdownLabel,
  compact = false,
}: CourtClockProps) => {
  const [infoOpen, setInfoOpen] = useState(false);
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const sessionLabel = session === 'day' ? 'DAY SESSION' : 'NIGHT SESSION';
  const resultClock = session === 'day' ? '12:00' : '00:00';
  const closeClock = session === 'day' ? '11:58' : '23:58';
  const countdownText = formatCountdown(countdownMs);
  const footnote =
    countdownLabel === 'Next session opens in'
      ? `Next session opens at ${resultClock} UTC`
      : phase === 'final'
        ? `Verdict at ${resultClock} UTC`
        : `Posting + W/L close at ${closeClock} UTC`;
  const summaryId = `${id}-summary`;
  const sheetId = `${id}-sheet`;
  const timerLabel = `${sessionLabel}, ${PHASE_ARIA[phase]}. ${countdownLabel} ${countdownText}.`;
  const timerSummary = `${timerLabel} ${footnote}. ${INFO_TEXT}`;

  const dayFraction = Number.isFinite(now)
    ? (((now % DAY_MS) + DAY_MS) % DAY_MS) / DAY_MS
    : 0;
  const handAngle = dayFraction * 360;

  useEffect(() => {
    if (!infoOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setInfoOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [infoOpen]);

  return (
    <section
      className={`mc-clock mc-clock--${session} mc-clock--phase-${phase}${compact ? ' mc-clock--compact' : ''}`}
      aria-labelledby={`${id}-session`}
    >
      <div className="mc-clock__main">
        <div className="mc-clock__dial">
          <svg
            className="mc-clock__face"
            viewBox="0 0 240 240"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id={`${id}-day`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f8ecc9" />
                <stop offset="52%" stopColor="#ebd29b" />
                <stop offset="100%" stopColor="#d8af6d" />
              </linearGradient>
              <linearGradient id={`${id}-night`} x1="1" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0e3036" />
                <stop offset="58%" stopColor="#1b3c42" />
                <stop offset="100%" stopColor="#46202a" />
              </linearGradient>
              <linearGradient id={`${id}-brass`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f2d07d" />
                <stop offset="46%" stopColor="#c08a2e" />
                <stop offset="100%" stopColor="#795217" />
              </linearGradient>
              <radialGradient id={`${id}-hub`} cx="34%" cy="28%" r="78%">
                <stop offset="0%" stopColor="#f9e2a4" />
                <stop offset="46%" stopColor="#d6a544" />
                <stop offset="100%" stopColor="#805915" />
              </radialGradient>
              <radialGradient id={`${id}-sun`} cx="35%" cy="30%" r="80%">
                <stop offset="0%" stopColor="#fff6cf" />
                <stop offset="55%" stopColor="#f2c766" />
                <stop offset="100%" stopColor="#c08a2e" />
              </radialGradient>
              <linearGradient id={`${id}-moon`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fff6d8" />
                <stop offset="100%" stopColor="#e0c27c" />
              </linearGradient>
              <radialGradient id={`${id}-vignette`} cx="50%" cy="45%" r="56%">
                <stop offset="66%" stopColor="#000000" stopOpacity="0" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.32" />
              </radialGradient>
              <mask
                id={`${id}-moon-mask`}
                maskUnits="userSpaceOnUse"
                x="48"
                y="58"
                width="52"
                height="54"
              >
                <rect x="48" y="58" width="52" height="54" fill="#ffffff" />
                <circle cx="81" cy="79" r="10.5" fill="#000000" />
              </mask>
            </defs>

            <circle cx="120" cy="120" r="110" fill={`url(#${id}-brass)`} />
            <circle cx="120" cy="120" r="105" fill="#2b1a0d" />
            <path
              d="M120 15 A105 105 0 0 1 120 225 Z"
              fill={`url(#${id}-day)`}
            />
            <path
              d="M120 15 A105 105 0 0 0 120 225 Z"
              fill={`url(#${id}-night)`}
            />

            <g className="mc-clock__sun">
              {SUN_RAYS.map((ray, index) => (
                <line
                  key={`sun-ray-${index}`}
                  className="mc-clock__sun-ray"
                  x1={ray.x1}
                  y1={ray.y1}
                  x2={ray.x2}
                  y2={ray.y2}
                />
              ))}
              <circle
                className="mc-clock__sun-disc"
                cx="166"
                cy="86"
                r="11.5"
                fill={`url(#${id}-sun)`}
              />
            </g>

            <g className="mc-clock__moon">
              <circle
                className="mc-clock__moon-disc"
                cx="74"
                cy="84"
                r="13"
                fill={`url(#${id}-moon)`}
                mask={`url(#${id}-moon-mask)`}
              />
            </g>

            <g className="mc-clock__stars">
              {STARS.map((star, index) => (
                <circle
                  key={`star-${index}`}
                  className="mc-clock__star"
                  cx={star.x}
                  cy={star.y}
                  r={star.r}
                />
              ))}
            </g>

            <g className="mc-clock__ticks">
              {TICKS.map((tick) => (
                <line
                  key={tick.hour}
                  className={`mc-clock__tick${tick.major ? ' mc-clock__tick--major' : ''} ${tick.day ? 'mc-clock__tick--day' : 'mc-clock__tick--night'}`}
                  x1={tick.x1}
                  y1={tick.y1}
                  x2={tick.x2}
                  y2={tick.y2}
                />
              ))}
            </g>

            <g className="mc-clock__hour-labels">
              {HOUR_LABELS.map((item) => (
                <text
                  key={item.hour}
                  className="mc-clock__hour-label"
                  x={item.x}
                  y={item.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                >
                  {item.label}
                </text>
              ))}
            </g>

            <circle
              className="mc-clock__vignette"
              cx="120"
              cy="120"
              r="105"
              fill={`url(#${id}-vignette)`}
            />

            <g
              className="mc-clock__hand"
              style={{ transform: `rotate(${handAngle}deg)` }}
            >
              <line
                className="mc-clock__hand-counterweight"
                x1="120"
                y1="127"
                x2="120"
                y2="147"
              />
              <circle
                className="mc-clock__hand-weight"
                cx="120"
                cy="150"
                r="4.2"
              />
              <line
                className="mc-clock__hand-line"
                x1="120"
                y1="125"
                x2="120"
                y2="42"
              />
              <path
                className="mc-clock__hand-tip"
                d="M120 29 L124.4 43 L115.6 43 Z"
              />
            </g>

            <circle
              className="mc-clock__hub"
              cx="120"
              cy="120"
              r="12.5"
              fill={`url(#${id}-hub)`}
            />
            <circle
              className="mc-clock__hub-ring"
              cx="120"
              cy="120"
              r="8.5"
            />
            <circle
              className="mc-clock__ring-inner"
              cx="120"
              cy="120"
              r="104"
            />
            <circle
              className="mc-clock__ring"
              cx="120"
              cy="120"
              r="110"
              fill="none"
              stroke={`url(#${id}-brass)`}
            />
          </svg>
        </div>

        <button
          type="button"
          className="mc-clock__info"
          aria-expanded={infoOpen}
          aria-controls={sheetId}
          aria-label={
            infoOpen
              ? 'Hide the court clock guide'
              : 'Show the court clock guide'
          }
          onClick={() => setInfoOpen((open) => !open)}
        >
          <span aria-hidden="true">i</span>
        </button>

        <div className="mc-clock__readout">
          <div className="mc-clock__headline">
            <p className="mc-clock__session" id={`${id}-session`}>
              {sessionLabel}
            </p>
            <p className="mc-clock__phase">{PHASE_TEXT[phase]}</p>
          </div>
          <p className="mc-clock__label">{countdownLabel}</p>
          <p
            className="mc-clock__countdown"
            role="timer"
            aria-live="off"
            aria-label={timerLabel}
            aria-describedby={summaryId}
          >
            {countdownText}
          </p>
          <p className="mc-clock__foot">{footnote}</p>
        </div>
      </div>

      <div
        className="mc-clock__sheet"
        id={sheetId}
        role="note"
        hidden={!infoOpen}
      >
        <p className="mc-clock__sheet-title">How the court clock works</p>
        <p className="mc-clock__sheet-text">{INFO_TEXT}</p>
      </div>

      <span className="mc-visually-hidden" id={summaryId} aria-live="off">
        {timerSummary}
      </span>
    </section>
  );
};
