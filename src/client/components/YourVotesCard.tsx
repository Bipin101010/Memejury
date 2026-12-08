import { useId } from 'react';
import type { GalleryResponse } from '../../shared/api';
import type { PublicCaption } from '../../shared/types';
import { MentionText } from './MentionText';
import './YourVotesCard.css';

export type YourVotesCardProps = {
  gallery: GalleryResponse | null;
  isLoggedIn: boolean;
};

const SNIPPET_MAX = 68;

type RankedCaption = {
  caption: PublicCaption;
  index: number;
  rank: number | null;
  wins: number;
  losses: number;
  net: number;
  isClerk: boolean;
};

function snippet(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length === 0) {
    return 'Untitled meme';
  }
  if (clean.length <= SNIPPET_MAX) {
    return clean;
  }
  return `${clean.slice(0, SNIPPET_MAX).trimEnd()}\u2026`;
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

function winsFor(caption: PublicCaption, gallery: GalleryResponse): number {
  return Math.max(
    0,
    caption.wins ?? caption.votes ?? gallery.tallies?.[caption.id] ?? 0
  );
}

function lossesFor(caption: PublicCaption, gallery: GalleryResponse): number {
  return Math.max(0, caption.losses ?? gallery.losses?.[caption.id] ?? 0);
}

function isRemovedCaption(caption: PublicCaption): boolean {
  const candidate: unknown = caption;
  return (
    typeof candidate === 'object' &&
    candidate !== null &&
    'removed' in candidate &&
    candidate.removed === true
  );
}

function rankPlayerCaptions(gallery: GalleryResponse): RankedCaption[] {
  return gallery.captions
    .map((caption, index) => ({ caption, index }))
    .filter(
      ({ caption }) => !caption.isClerk && !isRemovedCaption(caption)
    )
    .map(({ caption, index }) => {
      const wins = winsFor(caption, gallery);
      const losses = lossesFor(caption, gallery);
      return {
        caption,
        index,
        rank: 0,
        wins,
        losses,
        net: caption.netScore ?? wins - losses,
        isClerk: false,
      };
    })
    .sort(
      (left, right) =>
        right.net - left.net ||
        right.wins - left.wins ||
        left.index - right.index
    )
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

function reactedCaptionRows(gallery: GalleryResponse): RankedCaption[] {
  const rankById = new Map(
    rankPlayerCaptions(gallery).map((row) => [row.caption.id, row.rank])
  );

  return gallery.captions
    .map((caption, index) => ({ caption, index }))
    .filter(
      ({ caption }) =>
        (caption.viewerReaction === 'W' ||
          caption.viewerReaction === 'L') &&
        !isRemovedCaption(caption)
    )
    .map(({ caption, index }) => {
      const wins = winsFor(caption, gallery);
      const losses = lossesFor(caption, gallery);
      return {
        caption,
        index,
        rank: rankById.get(caption.id) ?? null,
        wins,
        losses,
        net: caption.netScore ?? wins - losses,
        isClerk: caption.isClerk,
      };
    })
    .sort((left, right) => {
      if (left.isClerk !== right.isClerk) {
        return left.isClerk ? 1 : -1;
      }
      if (!left.isClerk && !right.isClerk) {
        return (left.rank ?? 0) - (right.rank ?? 0);
      }
      return (
        right.net - left.net ||
        right.wins - left.wins ||
        left.index - right.index
      );
    });
}

export const YourVotesCard = ({
  gallery,
  isLoggedIn,
}: YourVotesCardProps) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `${id}-your-votes`;
  const subtitleId = `${id}-your-votes-subtitle`;

  if (gallery === null) {
    return (
      <section
        className="mc-your-votes mc-your-votes--loading"
        aria-labelledby={titleId}
        aria-busy="true"
      >
        <header className="mc-your-votes__head">
          <div className="mc-your-votes__head-main">
            <p className="mc-kicker mc-your-votes__kicker">The docket</p>
            <h2 className="mc-your-votes__title" id={titleId}>
              Your votes
            </h2>
          </div>
        </header>
        <p className="mc-your-votes__subtitle" id={subtitleId}>
          Live rank of the memes you reacted to.
        </p>
        <p className="mc-your-votes__state-text" role="status">
          Loading your votes&hellip;
        </p>
      </section>
    );
  }

  const reacted = reactedCaptionRows(gallery);

  return (
    <section
      className="mc-your-votes"
      aria-labelledby={titleId}
      aria-describedby={subtitleId}
    >
      <header className="mc-your-votes__head">
        <div className="mc-your-votes__head-main">
          <p className="mc-kicker mc-your-votes__kicker">The docket</p>
          <h2 className="mc-your-votes__title" id={titleId}>
            Your votes
          </h2>
        </div>
        {isLoggedIn && reacted.length > 0 ? (
          <span className="mc-your-votes__count" aria-label={`${reacted.length} reactions`}>
            {reacted.length}
          </span>
        ) : null}
      </header>

      <p className="mc-your-votes__subtitle" id={subtitleId}>
        Live rank of the memes you reacted to.
      </p>

      {!isLoggedIn ? (
        <div className="mc-your-votes__state">
          <p className="mc-your-votes__state-text">
            Sign in to see the memes you&apos;ve reacted to and their live rank.
          </p>
        </div>
      ) : reacted.length === 0 ? (
        <p className="mc-your-votes__state-text" role="status">
          You haven&apos;t given a W or L yet.
        </p>
      ) : (
        <>
          <ol
            className="mc-your-votes__list"
            aria-label="Memes you reacted to"
          >
            {reacted.map((row) => {
              const reaction = row.caption.viewerReaction;
              if (reaction === undefined) {
                return null;
              }
              const netClass =
                row.net > 0
                  ? 'mc-your-votes__net--up'
                  : row.net < 0
                    ? 'mc-your-votes__net--down'
                    : 'mc-your-votes__net--flat';
              const reactionClass =
                reaction === 'W'
                  ? 'mc-your-votes__reaction--w'
                  : 'mc-your-votes__reaction--l';

              return (
                <li className="mc-your-votes__item" key={row.caption.id}>
                  {row.isClerk ? (
                    <span
                      className="mc-your-votes__rank mc-your-votes__rank--house"
                      aria-label="Clerk's Exhibit, unranked house content"
                    >
                      HC
                    </span>
                  ) : (
                    <span
                      className="mc-your-votes__rank"
                      aria-label={`Live rank ${row.rank ?? 'unknown'}`}
                    >
                      #{row.rank ?? '\u2014'}
                    </span>
                  )}
                  <div className="mc-your-votes__row-main">
                    <p className="mc-your-votes__snippet">
                      <MentionText text={snippet(row.caption.text)} />
                    </p>
                    <div className="mc-your-votes__meta">
                      <span
                        className={`mc-your-votes__reaction ${reactionClass}`}
                      >
                        Your {reaction}
                      </span>
                      {row.isClerk ? (
                        <span className="mc-your-votes__house">
                          Clerk&apos;s Exhibit &middot; house content
                        </span>
                      ) : null}
                      <span className="mc-your-votes__stat">W {row.wins}</span>
                      <span className="mc-your-votes__stat">L {row.losses}</span>
                      <span
                        className={`mc-your-votes__net ${netClass}`}
                      >
                        net {formatNet(row.net)}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="mc-your-votes__footnote">
            Player memes are ranked; Clerk&apos;s Exhibits are house content and
            unranked.
          </p>
        </>
      )}
    </section>
  );
};