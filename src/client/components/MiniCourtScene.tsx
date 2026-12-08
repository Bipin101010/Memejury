import './MiniCourtScene.css';

export type MiniCourtSceneProps = {
  className?: string;
};

type MiniJuror = {
  x: number;
  skin: number;
  hair: 'bob' | 'short' | 'beard' | 'cap' | 'curls';
};

const MINI_JURORS: MiniJuror[] = [
  { x: 30, skin: 1, hair: 'bob' },
  { x: 70, skin: 2, hair: 'short' },
  { x: 110, skin: 3, hair: 'beard' },
  { x: 150, skin: 4, hair: 'cap' },
  { x: 190, skin: 5, hair: 'curls' },
];

export const MiniCourtScene = ({ className }: MiniCourtSceneProps) => {
  return (
    <div
      className={`mc-mini-court${className !== undefined ? ` ${className}` : ''}`}
      aria-hidden="true"
    >
      <svg
        className="mc-mini-court__svg"
        viewBox="0 0 220 120"
        preserveAspectRatio="xMidYMid meet"
        focusable="false"
      >
        <defs>
          <linearGradient id="mcMiniWall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8a5a35" />
            <stop offset="100%" stopColor="#3d2414" />
          </linearGradient>
          <linearGradient id="mcMiniBench" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a86c3c" />
            <stop offset="100%" stopColor="#5a341c" />
          </linearGradient>
          <linearGradient id="mcMiniBenchFront" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7b4a2a" />
            <stop offset="100%" stopColor="#432714" />
          </linearGradient>
          <linearGradient id="mcMiniGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f2c766" />
            <stop offset="55%" stopColor="#c08a2e" />
            <stop offset="100%" stopColor="#8a6520" />
          </linearGradient>
          <linearGradient id="mcMiniRobe" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3a3230" />
            <stop offset="100%" stopColor="#1a1615" />
          </linearGradient>
          <linearGradient id="mcMiniWig" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fffdf6" />
            <stop offset="100%" stopColor="#e3dac6" />
          </linearGradient>
          <radialGradient id="mcMiniSkin" cx="50%" cy="38%" r="68%">
            <stop offset="0%" stopColor="#f8d8b8" />
            <stop offset="100%" stopColor="#e8b98f" />
          </radialGradient>
          <radialGradient id="mcMiniSpot" cx="50%" cy="40%" r="50%">
            <stop offset="0%" stopColor="#ffe29e" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#ffe29e" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="220" height="120" fill="url(#mcMiniWall)" />
        <rect x="0" y="0" width="220" height="5" fill="#2b190f" />
        <ellipse cx="110" cy="10" rx="70" ry="26" fill="url(#mcMiniSpot)" />
        <g
          className="mc-mini__panels"
          stroke="#3f2514"
          strokeWidth="1"
          fill="none"
        >
          <path d="M14 9 V113 M206 9 V113" />
          <path d="M14 24 H206" />
          <path d="M14 108 H206" opacity="0.5" />
        </g>

        <g className="mc-mini__judge">
          <g className="mc-mini__judge-torso">
            <path
              d="M91 58 Q93 44 103 40 H117 Q127 44 129 58 Z"
              fill="url(#mcMiniRobe)"
              stroke="#100c0a"
              strokeWidth="1.2"
            />
            <path
              d="M103 40 L110 48 L117 40 L115 38 L110 43 L105 38 Z"
              fill="#f4ecd9"
            />
          </g>

          <g className="mc-mini__judge-head">
            <ellipse
              cx="97"
              cy="25"
              rx="6.5"
              ry="7"
              fill="url(#mcMiniWig)"
            />
            <ellipse
              cx="123"
              cy="25"
              rx="6.5"
              ry="7"
              fill="url(#mcMiniWig)"
            />
            <path
              d="M96 27 Q91 33 96 40 Q100 41 101 36 L100 27 Z"
              fill="url(#mcMiniWig)"
            />
            <path
              d="M124 27 Q129 33 124 40 Q120 41 119 36 L120 27 Z"
              fill="url(#mcMiniWig)"
            />
            <path
              d="M96 24 Q95 12 110 9 Q125 12 124 24 Q120 18 110 17 Q100 18 96 24 Z"
              fill="url(#mcMiniWig)"
            />
            <ellipse cx="110" cy="25" rx="11" ry="12" fill="url(#mcMiniSkin)" />
            <path
              d="M100 18 Q110 14 120 18 Q115 12 110 12 Q105 12 100 18 Z"
              fill="url(#mcMiniWig)"
            />
            <g className="mc-mini__judge-eyes" fill="#2a1a10">
              <circle cx="106" cy="25" r="1.5" />
              <circle cx="114" cy="25" r="1.5" />
            </g>
            <g className="mc-mini__judge-brows">
              <path
                d="M102 19 Q106 17 109 19"
                fill="none"
                stroke="#2a1a10"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <path
                d="M111 19 Q114 17 118 19"
                fill="none"
                stroke="#2a1a10"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </g>
            <circle
              cx="106"
              cy="25"
              r="4"
              fill="#cfe6ef"
              fillOpacity="0.16"
              stroke="#3a2414"
              strokeWidth="1"
            />
            <circle
              cx="114"
              cy="25"
              r="4"
              fill="#cfe6ef"
              fillOpacity="0.16"
              stroke="#3a2414"
              strokeWidth="1"
            />
            <path d="M110 26 L108 30 H112 Z" fill="#c98f68" />
            <path
              d="M106 33 Q110 35 114 33"
              fill="none"
              stroke="#2a1a10"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </g>

          <path
            d="M125 50 Q136 44 143 40 L147 45 Q139 50 129 56 Z"
            fill="url(#mcMiniRobe)"
            stroke="#100c0a"
            strokeWidth="1.2"
          />
          <g className="mc-mini__gavel">
            <path
              d="M143 42 L158 33"
              stroke="#6b4326"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle cx="143" cy="42" r="4" fill="url(#mcMiniSkin)" />
            <g transform="rotate(-28 162 31)">
              <rect
                x="156"
                y="25"
                width="19"
                height="12"
                rx="3"
                fill="url(#mcMiniBench)"
                stroke="#8a6520"
                strokeWidth="1"
              />
              <rect
                x="159"
                y="27"
                width="2.5"
                height="8"
                rx="1"
                fill="url(#mcMiniGold)"
              />
              <rect
                x="169.5"
                y="27"
                width="2.5"
                height="8"
                rx="1"
                fill="url(#mcMiniGold)"
              />
            </g>
          </g>
        </g>

        <g className="mc-mini__bench">
          <rect x="60" y="56" width="100" height="5" rx="2" fill="url(#mcMiniGold)" />
          <rect
            x="64"
            y="61"
            width="92"
            height="6"
            rx="2"
            fill="url(#mcMiniBench)"
            stroke="#8a6520"
            strokeWidth="0.8"
          />
          <rect
            x="68"
            y="67"
            width="84"
            height="20"
            rx="2"
            fill="url(#mcMiniBenchFront)"
            stroke="#8a6520"
            strokeWidth="0.8"
          />
          <path
            d="M84 68 V86 M110 68 V86 M136 68 V86"
            stroke="rgba(242,199,102,0.4)"
            strokeWidth="1"
          />
          <rect
            x="72"
            y="70"
            width="76"
            height="14"
            rx="1"
            fill="none"
            stroke="rgba(242,199,102,0.35)"
            strokeWidth="0.8"
          />
        </g>

        {MINI_JURORS.map((juror, index) => (
          <g key={juror.x} transform={`translate(${juror.x} 0)`}>
            <g className={`mc-mini__juror mc-mini__juror--${index + 1}`}>
              <path
                className="mc-mini__juror-body"
                d="M-10 104 Q-9 92 0 91 Q9 92 10 104 Z"
              />
              <circle
                className={`mc-mini__juror-skin mc-mini__juror-skin--${juror.skin}`}
                cx="0"
                cy="84"
                r="8.5"
              />
              {juror.hair === 'bob' ? (
                <>
                  <path
                    className="mc-mini__juror-hair"
                    d="M-9 83 Q-9 74 0 74 Q9 74 9 83 Q4 78 0 79 Q-4 78 -9 83 Z"
                  />
                  <circle className="mc-mini__juror-hair" cx="-8" cy="77" r="3.4" />
                </>
              ) : null}
              {juror.hair === 'short' ? (
                <path
                  className="mc-mini__juror-hair"
                  d="M-9 82 Q-8 74 0 74 Q8 74 9 82 Q4 78 0 79 Q-4 78 -9 82 Z"
                />
              ) : null}
              {juror.hair === 'beard' ? (
                <>
                  <path
                    className="mc-mini__juror-hair"
                    d="M-9 82 Q-8 75 0 75 Q8 75 9 82 Q4 79 0 80 Q-4 79 -9 82 Z"
                  />
                  <path
                    className="mc-mini__juror-beard"
                    d="M-7 85 Q-6 94 0 95 Q6 94 7 85 Q3 89 0 89 Q-3 89 -7 85 Z"
                  />
                </>
              ) : null}
              {juror.hair === 'cap' ? (
                <>
                  <path
                    className="mc-mini__juror-cap"
                    d="M-9 82 Q-8 75 0 75 Q8 75 9 82 Z"
                  />
                  <path
                    className="mc-mini__juror-cap"
                    d="M-10 82 Q0 87 12 84 L12 86 Q0 89 -10 85 Z"
                  />
                </>
              ) : null}
              {juror.hair === 'curls' ? (
                <>
                  <circle className="mc-mini__juror-hair" cx="-8" cy="80" r="3.2" />
                  <circle className="mc-mini__juror-hair" cx="-4" cy="76" r="3.4" />
                  <circle className="mc-mini__juror-hair" cx="2" cy="75" r="3.4" />
                  <circle className="mc-mini__juror-hair" cx="7" cy="77" r="3.2" />
                  <circle className="mc-mini__juror-hair" cx="9" cy="82" r="2.8" />
                </>
              ) : null}
              <g className="mc-mini__juror-eyes" fill="#2a1a10">
                <circle cx="-3" cy="85" r="1.1" />
                <circle cx="3" cy="85" r="1.1" />
              </g>
              <path
                d="M-3 89 Q0 91 3 89"
                fill="none"
                stroke="#2a1a10"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
            </g>
          </g>
        ))}

        <g className="mc-mini__jury-box">
          <rect
            x="6"
            y="91"
            width="208"
            height="5"
            rx="2"
            fill="url(#mcMiniGold)"
            stroke="#8a6520"
            strokeWidth="0.8"
          />
          <rect
            x="10"
            y="96"
            width="200"
            height="22"
            rx="2"
            fill="url(#mcMiniBenchFront)"
            stroke="#8a6520"
            strokeWidth="0.8"
          />
          <path
            d="M42 97 V117 M74 97 V117 M110 97 V117 M146 97 V117 M178 97 V117"
            stroke="rgba(242,199,102,0.35)"
            strokeWidth="1"
          />
          <rect
            x="16"
            y="99"
            width="188"
            height="15"
            rx="1"
            fill="none"
            stroke="rgba(242,199,102,0.3)"
            strokeWidth="0.8"
          />
        </g>
      </svg>
    </div>
  );
};