import { useCallback, useEffect, useRef, useState } from 'react';
import type { Phase } from '../../shared/types';

export type CourtSceneProps = {
  session: 'day' | 'night';
  phase: Phase;
  judgeLine?: string;
  strikeKey?: number;
  onGavel?: () => void;
  onJudge?: () => void;
  compact?: boolean;
};

const JUDGE_QUIPS = [
  'I have reviewed the memes. The docket stands.',
  'Counsel, your argument needs more seasoning.',
  'Sustained. Also, please keep the puns brief.',
  'Court is adjourned until the next plot twist.',
] as const;

const FALLBACK_LINES = {
  day: 'Order in the court. The docket is open.',
  night: 'The jury is listening. Choose carefully.',
  final: 'The court has reached a verdict.',
} as const;

const STRIKE_MS = 760;

export const CourtScene = ({
  session,
  phase,
  judgeLine,
  strikeKey,
  onGavel,
  onJudge,
  compact = false,
}: CourtSceneProps) => {
  const [quipIndex, setQuipIndex] = useState(-1);
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const strikeTimer = useRef<number | null>(null);
  const lastStrikeKey = useRef<number | undefined>(strikeKey);

  const fireStrike = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) {
      return;
    }

    if (strikeTimer.current !== null) {
      window.clearTimeout(strikeTimer.current);
    }

    scene.classList.remove('mc-scene--strike');
    scene.getBoundingClientRect();
    scene.classList.add('mc-scene--strike');

    strikeTimer.current = window.setTimeout(() => {
      scene.classList.remove('mc-scene--strike');
      strikeTimer.current = null;
    }, STRIKE_MS);
  }, []);

  useEffect(() => {
    if (strikeKey === undefined || strikeKey === lastStrikeKey.current) {
      lastStrikeKey.current = strikeKey;
      return;
    }

    lastStrikeKey.current = strikeKey;
    fireStrike();
  }, [fireStrike, strikeKey]);

  useEffect(() => {
    const scene = sceneRef.current;
    return () => {
      if (strikeTimer.current !== null) {
        window.clearTimeout(strikeTimer.current);
        strikeTimer.current = null;
      }
      scene?.classList.remove('mc-scene--strike');
    };
  }, []);

  const localQuip = quipIndex >= 0 ? JUDGE_QUIPS[quipIndex] : undefined;
  const fallbackLine =
    phase === 'final'
      ? FALLBACK_LINES.final
      : session === 'night'
        ? FALLBACK_LINES.night
        : FALLBACK_LINES.day;
  const bubbleLine = localQuip ?? judgeLine ?? fallbackLine;

  const handleJudge = () => {
    setQuipIndex((current) => (current + 1) % JUDGE_QUIPS.length);
    onJudge?.();
  };

  const handleGavel = () => {
    fireStrike();
    onGavel?.();
  };

  return (
    <div
      ref={sceneRef}
      className={`mc-scene mc-scene--${session}${compact ? ' mc-scene--compact' : ''}`}
    >
      <div className="mc-scene__stage">
        <p className="mc-visually-hidden">
          A cartoon courtroom with a robed judge in a white wig, five jurors in
          a wooden jury box, and a hand holding a gavel. A warm light falls on
          the bench.
        </p>

        <button
          type="button"
          className="mc-scene__judge-btn"
          aria-label="Ask the judge for a line"
          onClick={handleJudge}
        />
        <button
          type="button"
          className="mc-scene__gavel-btn"
          aria-label="Strike the gavel"
          onClick={handleGavel}
        />

        <svg
          className="mc-scene__svg"
          viewBox="0 0 900 380"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id="mcSceneWall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9a6337" />
              <stop offset="100%" stopColor="#4a2b18" />
            </linearGradient>
            <linearGradient id="mcScenePanel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7b4a2a" />
              <stop offset="100%" stopColor="#693d21" />
            </linearGradient>
            <linearGradient id="mcSceneBench" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a86c3c" />
              <stop offset="100%" stopColor="#4a2b18" />
            </linearGradient>
            <linearGradient id="mcSceneBenchFront" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a86c3c" />
              <stop offset="55%" stopColor="#7b4a2a" />
              <stop offset="100%" stopColor="#4a2b18" />
            </linearGradient>
            <linearGradient id="mcSceneGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e8b64c" />
              <stop offset="50%" stopColor="#c08a2e" />
              <stop offset="100%" stopColor="#8a6520" />
            </linearGradient>
            <linearGradient id="mcSceneRobe" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3a3230" />
              <stop offset="100%" stopColor="#1f1b1a" />
            </linearGradient>
            <linearGradient id="mcSceneWig" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fffdf6" />
              <stop offset="100%" stopColor="#e7dfcd" />
            </linearGradient>
            <radialGradient id="mcSceneSkin" cx="50%" cy="38%" r="68%">
              <stop offset="0%" stopColor="#f8d8b8" />
              <stop offset="100%" stopColor="#e8b98f" />
            </radialGradient>
            <linearGradient id="mcSceneBeam" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="#ffe29e"
                stopOpacity="0.95"
              />
              <stop
                offset="58%"
                stopColor="#ffe29e"
                stopOpacity="0.32"
              />
              <stop
                offset="100%"
                stopColor="#ffe29e"
                stopOpacity="0"
              />
            </linearGradient>
            <radialGradient id="mcSceneSpot" cx="50%" cy="40%" r="50%">
              <stop
                offset="0%"
                stopColor="#ffe29e"
                stopOpacity="0.9"
              />
              <stop
                offset="100%"
                stopColor="#ffe29e"
                stopOpacity="0"
              />
            </radialGradient>
            <radialGradient id="mcSceneLampGlow" cx="50%" cy="50%" r="50%">
              <stop
                offset="0%"
                stopColor="#ffd98a"
                stopOpacity="0.86"
              />
              <stop
                offset="45%"
                stopColor="#ffd98a"
                stopOpacity="0.28"
              />
              <stop
                offset="100%"
                stopColor="#ffd98a"
                stopOpacity="0"
              />
            </radialGradient>
            <linearGradient id="mcSceneFrameGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e8b64c" />
              <stop offset="60%" stopColor="#8a6520" />
              <stop offset="100%" stopColor="#c08a2e" />
            </linearGradient>
            <linearGradient id="mcSceneJuryBack" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6b3f22" />
              <stop offset="100%" stopColor="#4a2b18" />
            </linearGradient>
          </defs>
          <rect width="900" height="380" fill="url(#mcSceneWall)" />
          <rect
            className="mc-scene__molding"
            x="0"
            y="0"
            width="900"
            height="16"
          />
          <rect
            className="mc-scene__rail"
            x="0"
            y="112"
            width="900"
            height="12"
          />

          <g className="mc-scene__panels">
            <rect x="30" y="26" width="150" height="78" rx="3" />
            <rect x="198" y="26" width="150" height="78" rx="3" />
            <rect x="366" y="26" width="150" height="78" rx="3" />
            <rect x="534" y="26" width="150" height="78" rx="3" />
            <rect x="702" y="26" width="150" height="78" rx="3" />
            <rect x="20" y="138" width="164" height="232" rx="4" />
            <rect x="202" y="138" width="164" height="232" rx="4" />
            <rect x="384" y="138" width="164" height="232" rx="4" />
            <rect x="566" y="138" width="164" height="232" rx="4" />
            <rect x="748" y="138" width="132" height="232" rx="4" />
          </g>

          <g className="mc-scene__grain" fill="none">
            <path d="M0 46 Q 140 40 280 46 T 560 44 T 900 49" />
            <path d="M0 76 Q 160 70 320 77 T 640 74 T 900 79" />
            <path d="M0 174 Q 180 168 360 175 T 720 171 T 900 177" />
            <path d="M0 238 Q 200 232 400 239 T 800 235" />
            <path d="M0 312 Q 180 306 360 313 T 720 309 T 900 315" />
          </g>

          <ellipse
            className="mc-scene__spot"
            cx="450"
            cy="14"
            rx="196"
            ry="58"
            fill="url(#mcSceneSpot)"
          />
          <path
            className="mc-scene__beam"
            d="M 315 -18 L 585 -18 L 684 292 L 216 292 Z"
            fill="url(#mcSceneBeam)"
          />

          {!compact && (
            <g className="mc-frame">
              <g className="mc-frame--left">
                <rect
                  x="52"
                  y="56"
                  width="92"
                  height="78"
                  rx="4"
                  fill="url(#mcSceneFrameGold)"
                  stroke="#8a6520"
                  strokeWidth="2"
                />
                <rect
                  x="59"
                  y="63"
                  width="78"
                  height="64"
                  fill="#1f6b66"
                />
                <circle
                  cx="98"
                  cy="88"
                  r="12"
                  fill="rgba(20,14,10,0.85)"
                />
                <path
                  d="M76 128 Q82 101 98 100 Q114 101 120 128 Z"
                  fill="rgba(20,14,10,0.85)"
                />
              </g>
              <g className="mc-frame--right">
                <rect
                  x="756"
                  y="56"
                  width="92"
                  height="78"
                  rx="4"
                  fill="url(#mcSceneFrameGold)"
                  stroke="#8a6520"
                  strokeWidth="2"
                />
                <rect
                  x="763"
                  y="63"
                  width="78"
                  height="64"
                  fill="#6e1d24"
                />
                <circle
                  cx="802"
                  cy="88"
                  r="12"
                  fill="rgba(20,14,10,0.85)"
                />
                <path
                  d="M780 128 Q786 101 802 100 Q818 101 824 128 Z"
                  fill="rgba(20,14,10,0.85)"
                />
              </g>
            </g>
          )}
          <g className="mc-judge">
            <g className="mc-judge__torso">
              <path
                d="M350 268 Q364 201 407 183 L469 183 Q512 201 526 268 Z"
                fill="url(#mcSceneRobe)"
                stroke="#0f0d0c"
                strokeWidth="2"
              />
              <path
                d="M407 183 L438 224 L469 183 L455 180 L438 201 L421 180 Z"
                fill="#f7f1e2"
              />
              <path
                d="M438 224 V268"
                stroke="#0f0d0c"
                strokeWidth="2"
              />
            </g>
            <rect
              x="426"
              y="174"
              width="24"
              height="24"
              rx="7"
              fill="url(#mcSceneSkin)"
            />
            <g className="mc-judge__head">
              <ellipse
                cx="394"
                cy="142"
                rx="19"
                ry="18"
                fill="url(#mcSceneWig)"
              />
              <ellipse
                cx="482"
                cy="142"
                rx="19"
                ry="18"
                fill="url(#mcSceneWig)"
              />
              <path
                d="M388 151 Q376 166 387 183 Q397 186 400 174 L397 151 Z"
                fill="url(#mcSceneWig)"
              />
              <path
                d="M488 151 Q500 166 489 183 Q479 186 476 174 L479 151 Z"
                fill="url(#mcSceneWig)"
              />
              <path
                d="M390 146 Q384 101 416 85 Q438 75 460 85 Q492 101 486 146 Q477 116 438 111 Q399 116 390 146 Z"
                fill="url(#mcSceneWig)"
              />
              <ellipse
                cx="438"
                cy="145"
                rx="41"
                ry="46"
                fill="url(#mcSceneSkin)"
              />
              <circle
                cx="399"
                cy="148"
                r="8"
                fill="#c98f68"
              />
              <circle
                cx="477"
                cy="148"
                r="8"
                fill="#c98f68"
              />
              <path
                d="M398 119 Q418 109 438 112 Q458 109 478 119 Q460 99 438 101 Q416 99 398 119 Z"
                fill="url(#mcSceneWig)"
              />
              <g className="mc-judge__eyes">
                <circle
                  cx="422"
                  cy="143"
                  r="4.2"
                  fill="#2a1a10"
                />
                <circle
                  cx="454"
                  cy="143"
                  r="4.2"
                  fill="#2a1a10"
                />
              </g>
              <g className="mc-judge__brows">
                <path
                  d="M410 124 Q422 118 434 124"
                  fill="none"
                  stroke="#2a1a10"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <path
                  d="M442 124 Q454 118 466 124"
                  fill="none"
                  stroke="#2a1a10"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </g>
              <circle
                cx="422"
                cy="143"
                r="12"
                fill="#cfe6ef"
                fillOpacity="0.25"
                stroke="#3a2414"
                strokeWidth="2.5"
              />
              <circle
                cx="454"
                cy="143"
                r="12"
                fill="#cfe6ef"
                fillOpacity="0.25"
                stroke="#3a2414"
                strokeWidth="2.5"
              />
              <path
                d="M434 143 H442"
                stroke="#3a2414"
                strokeWidth="2.5"
              />
              <path
                d="M410 141 L399 146 M466 141 L477 146"
                stroke="#3a2414"
                strokeWidth="2"
              />
              <path
                d="M438 144 L433 159 Q438 162 443 159 Z"
                fill="#c98f68"
              />
              <path
                d="M424 171 Q438 180 452 171"
                fill="none"
                stroke="#2a1a10"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </g>

            <path
              d="M506 253 Q548 239 584 213 L601 234 Q559 261 516 276 Z"
              fill="url(#mcSceneRobe)"
              stroke="#0f0d0c"
              strokeWidth="2"
            />
            <g className="mc-gavel">
              <path
                d="M600 205 L671 164"
                stroke="#6b4326"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <path
                d="M604 202 L669 166"
                stroke="rgba(255,230,180,0.5)"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <g transform="rotate(-31 676 165)">
                <rect
                  x="651"
                  y="150"
                  width="48"
                  height="28"
                  rx="7"
                  fill="url(#mcSceneBench)"
                  stroke="#8a6520"
                  strokeWidth="2"
                />
                <rect
                  x="658"
                  y="154"
                  width="6"
                  height="20"
                  rx="3"
                  fill="url(#mcSceneGold)"
                />
                <rect
                  x="685"
                  y="154"
                  width="6"
                  height="20"
                  rx="3"
                  fill="url(#mcSceneGold)"
                />
              </g>
            </g>
            <g className="mc-gavel-hand">
              <ellipse
                cx="600"
                cy="207"
                rx="16"
                ry="12"
                fill="url(#mcSceneSkin)"
              />
              <path
                d="M589 200 Q599 194 608 200"
                fill="none"
                stroke="#c98f68"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M594 214 Q602 219 610 212"
                fill="none"
                stroke="#c98f68"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          </g>
          {!compact && (
            <g className="mc-jury">
              <rect
                x="46"
                y="220"
                width="242"
                height="116"
                rx="7"
                fill="url(#mcSceneJuryBack)"
                stroke="#8a6520"
                strokeWidth="2"
              />
              <rect
                x="43"
                y="216"
                width="248"
                height="14"
                rx="5"
                fill="url(#mcSceneBench)"
                stroke="#8a6520"
                strokeWidth="2"
              />
              <rect
                x="54"
                y="232"
                width="226"
                height="44"
                rx="3"
                fill="#5a341c"
              />

              <g transform="translate(74 0)">
                <g className="mc-juror mc-juror--1">
                  <path
                    className="mc-juror__body"
                    d="M-23 288 Q-19 264 0 264 Q19 264 23 288 Z"
                  />
                  <circle
                    className="mc-juror__skin mc-juror__skin--1"
                    cx="0"
                    cy="252"
                    r="18"
                  />
                  <path
                    className="mc-juror__hair"
                    d="M-18 248 Q-17 231 0 230 Q17 231 18 248 Q8 238 0 240 Q-8 238 -18 248 Z"
                  />
                  <circle className="mc-juror__hair" cx="-16" cy="234" r="7" />
                  <g className="mc-juror__eyes">
                    <circle
                      cx="-6"
                      cy="253"
                      r="2.4"
                      fill="#2a1a10"
                    />
                    <circle
                      cx="6"
                      cy="253"
                      r="2.4"
                      fill="#2a1a10"
                    />
                  </g>
                  <path
                    d="M-5 264 Q0 267 5 264"
                    fill="none"
                    stroke="#2a1a10"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </g>
              </g>

              <g transform="translate(120 0)">
                <g className="mc-juror mc-juror--2">
                  <path
                    className="mc-juror__body"
                    d="M-23 288 Q-19 264 0 264 Q19 264 23 288 Z"
                  />
                  <circle
                    className="mc-juror__skin mc-juror__skin--2"
                    cx="0"
                    cy="252"
                    r="18"
                  />
                  <path
                    className="mc-juror__hair"
                    d="M-18 247 Q-16 230 0 229 Q16 230 18 247 Q8 239 0 241 Q-8 239 -18 247 Z"
                  />
                  <g className="mc-juror__eyes">
                    <circle
                      cx="-7"
                      cy="253"
                      r="2.2"
                      fill="#2a1a10"
                    />
                    <circle
                      cx="7"
                      cy="253"
                      r="2.2"
                      fill="#2a1a10"
                    />
                  </g>
                  <rect
                    x="-12"
                    y="248"
                    width="10"
                    height="8"
                    rx="2"
                    fill="none"
                    stroke="#3a2414"
                    strokeWidth="1.6"
                  />
                  <rect
                    x="2"
                    y="248"
                    width="10"
                    height="8"
                    rx="2"
                    fill="none"
                    stroke="#3a2414"
                    strokeWidth="1.6"
                  />
                  <path
                    d="M-2 252 H2"
                    stroke="#3a2414"
                    strokeWidth="1.4"
                  />
                  <path
                    d="M-5 264 Q0 268 6 264"
                    fill="none"
                    stroke="#2a1a10"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </g>
              </g>

              <g transform="translate(166 0)">
                <g className="mc-juror mc-juror--3">
                  <path
                    className="mc-juror__body"
                    d="M-23 288 Q-19 264 0 264 Q19 264 23 288 Z"
                  />
                  <circle
                    className="mc-juror__skin mc-juror__skin--3"
                    cx="0"
                    cy="252"
                    r="18"
                  />
                  <path
                    className="mc-juror__hair"
                    d="M-18 248 Q-17 233 0 232 Q17 233 18 248 Q10 242 0 243 Q-10 242 -18 248 Z"
                  />
                  <g className="mc-juror__eyes">
                    <circle
                      cx="-6"
                      cy="252"
                      r="2.3"
                      fill="#2a1a10"
                    />
                    <circle
                      cx="6"
                      cy="252"
                      r="2.3"
                      fill="#2a1a10"
                    />
                  </g>
                  <path
                    className="mc-juror__beard"
                    d="M-15 258 Q-13 279 0 281 Q13 279 15 258 Q8 266 0 267 Q-8 266 -15 258 Z"
                  />
                  <path
                    d="M-7 264 Q0 260 7 264"
                    fill="none"
                    stroke="#4a3020"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </g>
              </g>

              <g transform="translate(212 0)">
                <g className="mc-juror mc-juror--4">
                  <path
                    className="mc-juror__body"
                    d="M-23 288 Q-19 264 0 264 Q19 264 23 288 Z"
                  />
                  <circle
                    className="mc-juror__skin mc-juror__skin--4"
                    cx="0"
                    cy="252"
                    r="18"
                  />
                  <path
                    className="mc-juror__cap"
                    d="M-19 242 Q-18 227 0 226 Q18 227 19 242 Z"
                  />
                  <path
                    className="mc-juror__cap"
                    d="M-20 242 Q0 251 25 244 L25 249 Q0 257 -20 248 Z"
                  />
                  <g className="mc-juror__eyes">
                    <circle
                      cx="-6"
                      cy="253"
                      r="2.3"
                      fill="#2a1a10"
                    />
                    <circle
                      cx="6"
                      cy="253"
                      r="2.3"
                      fill="#2a1a10"
                    />
                  </g>
                  <path
                    d="M-6 264 Q0 269 7 263"
                    fill="none"
                    stroke="#2a1a10"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </g>
              </g>

              <g transform="translate(258 0)">
                <g className="mc-juror mc-juror--5 mc-juror--brow">
                  <path
                    className="mc-juror__body"
                    d="M-23 288 Q-19 264 0 264 Q19 264 23 288 Z"
                  />
                  <circle
                    className="mc-juror__skin mc-juror__skin--5"
                    cx="0"
                    cy="252"
                    r="18"
                  />
                  <circle className="mc-juror__hair" cx="-16" cy="239" r="7" />
                  <circle className="mc-juror__hair" cx="-8" cy="233" r="8" />
                  <circle className="mc-juror__hair" cx="2" cy="231" r="8" />
                  <circle className="mc-juror__hair" cx="12" cy="234" r="7" />
                  <circle className="mc-juror__hair" cx="18" cy="242" r="6" />
                  <g className="mc-juror__eyes">
                    <circle
                      cx="-6"
                      cy="253"
                      r="2.3"
                      fill="#2a1a10"
                    />
                    <circle
                      cx="6"
                      cy="253"
                      r="2.3"
                      fill="#2a1a10"
                    />
                  </g>
                  <path
                    className="mc-juror__brow"
                    d="M-12 244 Q-6 237 0 243"
                    fill="none"
                    stroke="#2a1a10"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M3 245 Q8 242 12 246"
                    fill="none"
                    stroke="#2a1a10"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M-4 265 Q1 262 6 266"
                    fill="none"
                    stroke="#2a1a10"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </g>
              </g>

              <rect
                x="43"
                y="278"
                width="248"
                height="58"
                rx="7"
                fill="url(#mcSceneBenchFront)"
                stroke="#8a6520"
                strokeWidth="2"
              />
              <rect
                x="54"
                y="287"
                width="226"
                height="38"
                rx="3"
                fill="none"
                stroke="rgba(232,182,76,0.55)"
                strokeWidth="2"
              />
              <path
                d="M114 287 V325 M175 287 V325 M236 287 V325"
                stroke="rgba(232,182,76,0.55)"
                strokeWidth="1.5"
                opacity="0.5"
              />
            </g>
          )}

          <g className="mc-bench">
            <rect
              x="270"
              y="226"
              width="360"
              height="22"
              rx="5"
              fill="url(#mcSceneBench)"
              stroke="#8a6520"
              strokeWidth="2"
            />
            <rect
              x="277"
              y="230"
              width="346"
              height="5"
              rx="2.5"
              fill="url(#mcSceneGold)"
            />
            <rect
              x="288"
              y="246"
              width="324"
              height="102"
              rx="5"
              fill="url(#mcSceneBenchFront)"
              stroke="#8a6520"
              strokeWidth="2"
            />
            <rect
              x="302"
              y="260"
              width="296"
              height="74"
              rx="3"
              fill="none"
              stroke="rgba(232,182,76,0.55)"
              strokeWidth="2"
            />
            <path
              d="M342 260 V334 M438 260 V334 M534 260 V334"
              stroke="rgba(232,182,76,0.55)"
              strokeWidth="1.5"
              opacity="0.45"
            />
          </g>

          <g className="mc-lamp">
            <ellipse
              className="mc-lamp__glow"
              cx="312"
              cy="204"
              rx="72"
              ry="54"
              fill="url(#mcSceneLampGlow)"
            />
            <ellipse
              cx="312"
              cy="231"
              rx="18"
              ry="4.5"
              fill="#4a2b18"
            />
            <path
              d="M312 229 V210"
              stroke="#8a6520"
              strokeWidth="3"
            />
            <path
              className="mc-lamp__shade"
              d="M296 210 L328 210 L321 194 L303 194 Z"
              fill="url(#mcSceneGold)"
              stroke="#8a6520"
              strokeWidth="2"
            />
            <path
              d="M303 194 Q312 188 321 194"
              fill="none"
              stroke="#e8b64c"
              strokeWidth="2"
            />
          </g>

          <g className="mc-shockwave">
            <circle className="mc-shockwave__ring" cx="644" cy="224" r="30" />
            <circle className="mc-shockwave__ring" cx="644" cy="224" r="30" />
            <circle className="mc-shockwave__ring" cx="644" cy="224" r="30" />
          </g>
        </svg>

        <div className="mc-scene__bubble" aria-live="polite" aria-atomic="true">
          <p className="mc-scene__bubble-text">{bubbleLine}</p>
        </div>

        <span className="mc-scene__plaque">MEMEJURY</span>

        {!compact && (
          <span className="mc-scene__hint">Tap the gavel / Tap the Judge</span>
        )}
      </div>
    </div>
  );
};
