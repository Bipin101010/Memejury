import type { CSSProperties } from 'react';
import './verdict.css';

type ConfettiStyle = CSSProperties & {
  '--mc-confetti-left': string;
  '--mc-confetti-delay': string;
  '--mc-confetti-duration': string;
  '--mc-confetti-rotate': string;
  '--mc-confetti-drift': string;
  '--mc-confetti-size': string;
  '--mc-confetti-color': string;
};

type ConfettiPiece = {
  key: number;
  style: ConfettiStyle;
};

const PIECE_COUNT = 40;

const COLORS = [
  '#d9a441',
  '#2a8f86',
  '#7f2530',
  '#f3e6cc',
  '#f2c766',
] as const;

function seededUnit(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function buildPiece(index: number): ConfettiPiece {
  const drift = -54 + seededUnit(index, 1) * 108;
  const size = 6 + seededUnit(index, 2) * 7;
  const left = 2 + seededUnit(index, 3) * 96;
  const delay = seededUnit(index, 4) * 1.1;
  const duration = 2.8 + seededUnit(index, 5) * 2.2;
  const rotate = -220 + seededUnit(index, 6) * 440;
  const color = COLORS[index % COLORS.length] ?? '#d9a441';

  return {
    key: index,
    style: {
      '--mc-confetti-left': `${left.toFixed(2)}%`,
      '--mc-confetti-delay': `${delay.toFixed(2)}s`,
      '--mc-confetti-duration': `${duration.toFixed(2)}s`,
      '--mc-confetti-rotate': `${rotate.toFixed(0)}deg`,
      '--mc-confetti-drift': `${drift.toFixed(1)}px`,
      '--mc-confetti-size': `${size.toFixed(1)}px`,
      '--mc-confetti-color': color,
    },
  };
}

const PIECES = Array.from({ length: PIECE_COUNT }, (_, index) =>
  buildPiece(index)
);

export function Confetti({ active }: { active: boolean }) {
  if (!active) {
    return null;
  }

  return (
    <div className="mc-confetti" aria-hidden="true">
      {PIECES.map((piece) => (
        <span
          key={piece.key}
          className="mc-confetti__piece"
          style={piece.style}
        />
      ))}
    </div>
  );
}
