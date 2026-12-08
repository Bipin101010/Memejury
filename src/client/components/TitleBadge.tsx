import { useId } from 'react';
import './TitleBadge.css';

export type TitleIconName =
  | 'crown'
  | 'halo'
  | 'flame'
  | 'scepter'
  | 'scales'
  | 'bolt'
  | 'sprout'
  | 'coin'
  | 'gavel'
  | 'laurel'
  | 'scroll'
  | 'star';

export type TitleSealShape =
  | 'sunburst'
  | 'shield'
  | 'octagon'
  | 'hexagon'
  | 'rosette'
  | 'diamond'
  | 'ring'
  | 'scallop';

export type TitleBadgeLook = {
  accent: string;
  accentDark: string;
  accentLight: string;
  paper: string;
  glyph: string;
  icon: TitleIconName;
  shape: TitleSealShape;
};

export type TitleIconMark = {
  d: string;
  mode: 'fill' | 'stroke';
  strokeWidth?: number;
};

type Point = readonly [number, number];

function pointsPath(points: ReadonlyArray<Point>): string {
  let path = '';
  points.forEach((point, index) => {
    const command = index === 0 ? 'M' : 'L';
    path += `${command}${point[0].toFixed(2)} ${point[1].toFixed(2)} `;
  });
  return `${path.trim()} Z`;
}

function radialPoints(
  count: number,
  radius: number,
  start: number = -Math.PI / 2
): Point[] {
  const points: Point[] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = start + (index * Math.PI * 2) / count;
    points.push([
      50 + Math.cos(angle) * radius,
      50 + Math.sin(angle) * radius,
    ]);
  }
  return points;
}

function starPoints(
  spikes: number,
  outer: number,
  inner: number
): Point[] {
  const points: Point[] = [];
  const count = spikes * 2;
  for (let index = 0; index < count; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI) / spikes;
    const radius = index % 2 === 0 ? outer : inner;
    points.push([
      50 + Math.cos(angle) * radius,
      50 + Math.sin(angle) * radius,
    ]);
  }
  return points;
}

function petalPath(
  lobes: number,
  baseRadius: number,
  amplitude: number
): string {
  const steps = 144;
  const points: Point[] = [];
  for (let index = 0; index < steps; index += 1) {
    const angle = (index / steps) * Math.PI * 2;
    const radius = baseRadius + amplitude * Math.cos(lobes * angle);
    points.push([
      50 + Math.cos(angle) * radius,
      50 + Math.sin(angle) * radius,
    ]);
  }
  return pointsPath(points);
}

const SEAL_PATHS: Record<TitleSealShape, string> = {
  sunburst: pointsPath(starPoints(10, 47, 38)),
  shield: 'M50 5 L86 20 L86 48 C86 70 69 86 50 95 C31 86 14 70 14 48 L14 20 Z',
  octagon: pointsPath(radialPoints(8, 47, Math.PI / 8)),
  hexagon: pointsPath(radialPoints(6, 47, 0)),
  rosette: petalPath(12, 40, 6),
  diamond: pointsPath(radialPoints(4, 47)),
  ring: 'M50 4 A46 46 0 1 1 50 96 A46 46 0 1 1 50 4 Z',
  scallop: petalPath(16, 42, 4),
};

export function getSealPath(shape: TitleSealShape): string {
  return SEAL_PATHS[shape];
}

export const TITLE_ICON_PATHS: Record<
  TitleIconName,
  ReadonlyArray<TitleIconMark>
> = {
  crown: [
    {
      mode: 'fill',
      d: 'M30 64 L34 40 L43 52 L50 31 L57 52 L66 40 L70 64 Z M30 68 H70 V73 H30 Z',
    },
    {
      mode: 'fill',
      d: 'M36 35 m-2.5 0 a2.5 2.5 0 1 0 5 0 a2.5 2.5 0 1 0 -5 0',
    },
    {
      mode: 'fill',
      d: 'M64 35 m-2.5 0 a2.5 2.5 0 1 0 5 0 a2.5 2.5 0 1 0 -5 0',
    },
  ],
  halo: [
    {
      mode: 'stroke',
      strokeWidth: 5.5,
      d: 'M29 44 A21 9 0 1 1 71 44 A21 9 0 1 1 29 44',
    },
    { mode: 'stroke', strokeWidth: 4, d: 'M50 25 V16' },
    { mode: 'stroke', strokeWidth: 3.4, d: 'M34 30 L27 23 M66 30 L73 23' },
    { mode: 'fill', d: 'M50 58 L54 66 L50 74 L46 66 Z' },
  ],
  flame: [
    {
      mode: 'fill',
      d: 'M50 24 C57 35 67 43 64 55 C62 66 55 73 50 76 C45 73 38 66 36 55 C33 43 43 35 50 24 Z',
    },
  ],
  scepter: [
    { mode: 'fill', d: 'M50 10 L58 22 L50 34 L42 22 Z' },
    { mode: 'stroke', strokeWidth: 5, d: 'M50 34 V78' },
    { mode: 'stroke', strokeWidth: 3.4, d: 'M40 62 H60 M44 70 H56' },
    {
      mode: 'fill',
      d: 'M50 42 m-5 0 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0',
    },
  ],
  scales: [
    {
      mode: 'stroke',
      strokeWidth: 4,
      d: 'M50 28 V72 M40 78 H60 M30 42 H70 M30 42 V48 M70 42 V48 M22 54 Q30 64 38 54 M62 54 Q70 64 78 54 M30 48 V54 M70 48 V54',
    },
    {
      mode: 'fill',
      d: 'M50 28 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0',
    },
  ],
  bolt: [
    { mode: 'fill', d: 'M54 22 L34 55 H47 L44 78 L68 43 H54 Z' },
  ],
  sprout: [
    { mode: 'stroke', strokeWidth: 4.5, d: 'M50 78 V44' },
    {
      mode: 'fill',
      d: 'M50 58 C37 59 30 51 28 39 C41 39 48 47 50 58 Z',
    },
    {
      mode: 'fill',
      d: 'M50 50 C62 49 68 41 70 30 C58 31 51 39 50 50 Z',
    },
  ],
  coin: [
    {
      mode: 'stroke',
      strokeWidth: 4,
      d: 'M50 24 A26 26 0 1 1 50 76 A26 26 0 1 1 50 24 Z',
    },
    {
      mode: 'stroke',
      strokeWidth: 2.2,
      d: 'M50 33 A17 17 0 1 1 50 67 A17 17 0 1 1 50 33 Z',
    },
    { mode: 'fill', d: 'M50 40 L57 50 L50 62 L43 50 Z' },
  ],
  gavel: [
    { mode: 'stroke', strokeWidth: 6, d: 'M32 72 L58 46' },
    { mode: 'fill', d: 'M52 30 L70 48 L64 54 L46 36 Z' },
    { mode: 'stroke', strokeWidth: 5, d: 'M24 78 H54' },
  ],
  laurel: [
    {
      mode: 'stroke',
      strokeWidth: 3.5,
      d: 'M36 74 C25 64 24 45 37 28 M64 74 C75 64 76 45 63 28',
    },
    {
      mode: 'fill',
      d: 'M34 60 C25 61 19 56 17 50 C26 49 32 54 34 60 Z M33 50 C24 51 19 45 18 39 C27 39 32 44 33 50 Z M36 40 C28 40 24 34 24 28 C32 29 36 34 36 40 Z M66 60 C75 61 81 56 83 50 C74 49 68 54 66 60 Z M67 50 C76 51 81 45 82 39 C73 39 68 44 67 50 Z M64 40 C72 40 76 34 76 28 C68 29 64 34 64 40 Z',
    },
    {
      mode: 'fill',
      d: 'M50 30 L53 38 L61 41 L53 44 L50 52 L47 44 L39 41 L47 38 Z',
    },
  ],
  scroll: [
    {
      mode: 'stroke',
      strokeWidth: 3.6,
      d: 'M34 30 H66 V70 H34 Z M34 30 C26 30 26 40 34 40 M66 60 C74 60 74 70 66 70 M40 42 H60 M40 50 H56 M40 58 H52',
    },
  ],
  star: [
    {
      mode: 'fill',
      d: 'M50 23 L57.5 43 L78 43 L61.5 55 L67.5 75 L50 63 L32.5 75 L38.5 55 L22 43 L42.5 43 Z',
    },
  ],
};

export const TITLE_BADGE_LOOKS: Record<string, TitleBadgeLook> = {
  'Meme God': {
    accent: '#c08a2e',
    accentDark: '#6d4310',
    accentLight: '#f2c766',
    paper: '#3a2408',
    glyph: '#ffe9b8',
    icon: 'crown',
    shape: 'sunburst',
  },
  'Aura Overlord': {
    accent: '#7a5bc6',
    accentDark: '#34206e',
    accentLight: '#c4b4f5',
    paper: '#241348',
    glyph: '#efe8ff',
    icon: 'halo',
    shape: 'scallop',
  },
  'Aura Demon': {
    accent: '#b53832',
    accentDark: '#5c1015',
    accentLight: '#f18572',
    paper: '#32080b',
    glyph: '#ffe1d6',
    icon: 'flame',
    shape: 'diamond',
  },
  'Aura King': {
    accent: '#2f64a8',
    accentDark: '#12305e',
    accentLight: '#8fbdf2',
    paper: '#0d2244',
    glyph: '#e2efff',
    icon: 'scepter',
    shape: 'shield',
  },
  'Rizz Judge': {
    accent: '#1f7a72',
    accentDark: '#0b3a37',
    accentLight: '#7fd6c9',
    paper: '#082825',
    glyph: '#dcfff9',
    icon: 'scales',
    shape: 'octagon',
  },
  'Savage Supreme': {
    accent: '#c2581f',
    accentDark: '#672708',
    accentLight: '#f7a267',
    paper: '#3a1505',
    glyph: '#ffeadb',
    icon: 'bolt',
    shape: 'hexagon',
  },
  'Aura Farmer': {
    accent: '#4d8b39',
    accentDark: '#224d19',
    accentLight: '#a5d68b',
    paper: '#173511',
    glyph: '#ebffdf',
    icon: 'sprout',
    shape: 'rosette',
  },
  'Aura Merchant': {
    accent: '#a77a25',
    accentDark: '#573c08',
    accentLight: '#e8c27a',
    paper: '#332206',
    glyph: '#fff0c9',
    icon: 'coin',
    shape: 'diamond',
  },
  'Chaos Lawyer': {
    accent: '#4b4f9e',
    accentDark: '#202252',
    accentLight: '#a5a9e8',
    paper: '#17183a',
    glyph: '#ebecff',
    icon: 'gavel',
    shape: 'ring',
  },
  'Courtroom Regular': {
    accent: '#6b7048',
    accentDark: '#343820',
    accentLight: '#c1c69a',
    paper: '#252814',
    glyph: '#f2f5dc',
    icon: 'laurel',
    shape: 'scallop',
  },
  Petitioner: {
    accent: '#8a6247',
    accentDark: '#452c1d',
    accentLight: '#d3ac8f',
    paper: '#2e1b10',
    glyph: '#ffeadb',
    icon: 'scroll',
    shape: 'shield',
  },
};

const FALLBACK_BADGE_LOOK: TitleBadgeLook = {
  accent: '#8a7a5c',
  accentDark: '#433a2b',
  accentLight: '#d6c8a8',
  paper: '#29231a',
  glyph: '#fbf3df',
  icon: 'star',
  shape: 'ring',
};

const NORMALIZED_LOOKS = new Map<string, TitleBadgeLook>();
for (const [name, look] of Object.entries(TITLE_BADGE_LOOKS)) {
  NORMALIZED_LOOKS.set(name.toLowerCase(), look);
}

export function getTitleBadgeLook(title: string): TitleBadgeLook {
  const key = title.trim().toLowerCase();
  return NORMALIZED_LOOKS.get(key) ?? FALLBACK_BADGE_LOOK;
}

export type TitleBadgeProps = {
  title: string;
  size?: number;
  className?: string;
};

export const TitleBadge = ({
  title,
  size = 88,
  className,
}: TitleBadgeProps) => {
  const rawId = useId();
  const gradientId = `mc-title-badge-${rawId.replace(
    /[^a-zA-Z0-9_-]/g,
    ''
  )}`;
  const look = getTitleBadgeLook(title);
  const label = title.trim().length > 0 ? title.trim() : 'MemeJury';
  const dimension =
    Number.isFinite(size) && size > 0 ? Math.round(size) : 88;
  const classes = ['mc-title-badge', className]
    .filter((part) => part !== undefined && part.length > 0)
    .join(' ');

  return (
    <span
      className={classes}
      style={{ width: dimension, height: dimension }}
    >
      <svg
        className="mc-title-badge__svg"
        viewBox="0 0 100 100"
        role="img"
        aria-label={`${label} title seal`}
        focusable="false"
      >
        <defs>
          <radialGradient
            id={gradientId}
            cx="38%"
            cy="28%"
            r="78%"
          >
            <stop offset="0%" stopColor={look.accentLight} />
            <stop offset="55%" stopColor={look.accent} />
            <stop offset="100%" stopColor={look.accentDark} />
          </radialGradient>
        </defs>
        <path
          d={getSealPath(look.shape)}
          fill={`url(#${gradientId})`}
          stroke={look.accentDark}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <circle
          cx={50}
          cy={50}
          r={34}
          fill={look.paper}
          stroke={look.accentLight}
          strokeWidth={2.2}
        />
        <circle
          cx={50}
          cy={50}
          r={40.5}
          fill="none"
          stroke={look.accentLight}
          strokeWidth={1.2}
          strokeDasharray="1.6 2.6"
          opacity={0.82}
        />
        <g transform="translate(50 50) scale(0.62) translate(-50 -50)">
          {TITLE_ICON_PATHS[look.icon].map((mark, index) => (
            <path
              key={`${look.icon}-${index}`}
              d={mark.d}
              fill={mark.mode === 'fill' ? look.glyph : 'none'}
              stroke={mark.mode === 'stroke' ? look.glyph : 'none'}
              strokeWidth={mark.strokeWidth ?? 4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </g>
      </svg>
    </span>
  );
};