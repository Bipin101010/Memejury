import { useId } from 'react';
import type { GalleryResponse } from '../../shared/api';
import type { Phase, PublicCaption } from '../../shared/types';
import { MentionText } from './MentionText';
import './LiveTopTen.css';

export type LiveTopTenProps = {
  gallery: GalleryResponse | null;
  phase: Phase;
  isLoggedIn: boolean;
};

const SNIPPET_MAX = 60;

type RankedRow = {
  caption: PublicCaption;
  rank: number;
  wins: number;
  losses: number;
  net: number;
};

function snippet(text: string, maxLength = SNIPPET_MAX): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length === 0) {
    return 'Untitled meme';
  }
  if (clean.length <= maxLength) {
    return clean;
  }
  return `${clean.slice(0, maxLength).trimEnd()}\u2026`;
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

function winsFor(caption: PublicCaption, gallery: GalleryResponse): number {
  return caption.wins ?? caption.votes ?? gallery.tallies?.[caption.id] ?? 0;
}

function lossesFor(caption: PublicCaption, gallery: GalleryResponse): number {
  return caption.losses ?? gallery.losses?.[caption.id] ?? 0;
}

export const LiveTopTen = ({
  gallery,
  phase,
  isLoggedIn,
}: LiveTopTenProps) => {
  const rawId = useId();
  const titleId = `mc-top10-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const isSubmission = phase === 'submission';

  if (gallery === null) {
    return (
      <section
        className="mc-top10 mc-top10--loading"
        aria-labelledby={titleId}
        aria-busy="true"
      >
        <header className="mc-top10__head">
          <div className="mc-top10__head-main">
            <p className="mc-kicker mc-top10__kicker">The docket</p>
            <h2 className="mc-top10__title" id={titleId}>
              Live top 10
            </h2>
          </div>
          <span className="mc-top10__badge">UNOFFICIAL</span>
        </header>
        <div className="mc-top10__skeleton" aria-hidden="true">
          <span className="mc-top10__skeleton-row" />
          <span className="mc-top10__skeleton-row" />
          <span className="mc-top10__skeleton-row" />
        </div>
        <p className="mc-top10__status" role="status">
          Loading live votes&hellip;
        </p>
      </section>
    );
  }

  const ranked: RankedRow[] = gallery.captions
    .filter((caption) => !caption.isClerk)
    .map((caption, index) => {
      const wins = winsFor(caption, gallery);
      const losses = lossesFor(caption, gallery);
      return {
        caption,
        rank: index,
        wins,
        losses,
        net: caption.netScore ?? wins - losses,
      };
    })
    .sort((a, b) => b.net - a.net || b.wins - a.wins || a.rank - b.rank)
    .slice(0, 10)
    .map((row, index) => ({ ...row, rank: index + 1 }));

  const maxNet = ranked.reduce((max, row) => Math.max(max, row.net), 0);
  const openSlots = 10 - ranked.length;

  return (
    <section className="mc-top10" aria-labelledby={titleId}>
      <header className="mc-top10__head">
        <div className="mc-top10__head-main">
          <p className="mc-kicker mc-top10__kicker">The docket</p>
          <h2 className="mc-top10__title" id={titleId}>
            Live top 10
          </h2>
        </div>
        <span className="mc-top10__badge">UNOFFICIAL</span>
      </header>

      <p className="mc-top10__subtitle">
        Today&apos;s trending memes by W &minus; L
      </p>

      {isSubmission ? (
        <p className="mc-top10__message" role="status">
          <strong>W/L is open.</strong> The top 10 appears when the jury starts
          reacting.
        </p>
      ) : ranked.length === 0 ? (
        <p className="mc-top10__message" role="status">
          No live votes yet.
        </p>
      ) : (
        <>
          <ol className="mc-top10__list" role="list" aria-label="Live top memes">
            {ranked.map((row) => {
              const isPodium = row.rank <= 3;
              const barPercent =
                maxNet > 0
                  ? Math.max(0, Math.round((row.net / maxNet) * 100))
                  : 0;
              const netClass =
                row.net > 0
                  ? ' mc-top10__net--up'
                  : row.net < 0
                    ? ' mc-top10__net--down'
                    : ' mc-top10__net--flat';
              return (
                <li
                  key={row.caption.id}
                  className={`mc-top10__row mc-top10__row--rank-${row.rank}${
                    isPodium ? ' mc-top10__row--podium' : ''
                  }`}
                >
                  <span className="mc-top10__rank" aria-hidden="true">
                    {row.rank}
                  </span>
                  <div className="mc-top10__main">
                    <div className="mc-top10__line">
                      <span className="mc-top10__text">
                        <MentionText text={snippet(row.caption.text)} />
                      </span>
                      <span className={`mc-top10__net${netClass}`}>
                        {formatNet(row.net)}
                      </span>
                    </div>
                    <div className="mc-top10__meta">
                      <span className="mc-top10__votes">
                        W {row.wins} &middot; L {row.losses}
                      </span>
                      {isPodium ? (
                        <span className="mc-top10__podium">Podium</span>
                      ) : null}
                    </div>
                    <div className="mc-top10__bar" aria-hidden="true">
                      <span
                        className="mc-top10__bar-fill"
                        style={{ width: `${barPercent}%` }}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          {openSlots > 0 ? (
            <ol
              className="mc-top10__slots"
              start={ranked.length + 1}
              aria-label="Open slots"
            >
              {Array.from({ length: openSlots }, (_, offset) => (
                <li key={offset} className="mc-top10__slot">
                  <span className="mc-top10__slot-rank" aria-hidden="true">
                    {ranked.length + offset + 1}
                  </span>
                  <span className="mc-top10__slot-text">
                    Open slot &mdash; no meme yet
                  </span>
                </li>
              ))}
            </ol>
          ) : null}
        </>
      )}

      {!isLoggedIn && phase === 'voting' ? (
        <p className="mc-top10__note">
          Sign in to add your own W or L to the tally.
        </p>
      ) : null}
    </section>
  );
};