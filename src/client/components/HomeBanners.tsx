import type { CaseDefinition, SessionPhase } from '../../shared/types';
import { MiniCourtScene } from './MiniCourtScene';
import './HomeBanners.css';

export type HomeBannersProps = {
  caseDef: CaseDefinition;
  sessionPhase: SessionPhase;
  submissionCount: number;
  totalVotes: number;
};

const PHASE_LABEL: Record<SessionPhase, string> = {
  open: 'Court open',
  sealed: 'Sealed',
  final: 'Verdict sealed',
};

export const HomeBanners = ({
  caseDef,
  sessionPhase,
  submissionCount,
  totalVotes,
}: HomeBannersProps) => {
  return (
    <section
      className="mc-home-banners"
      aria-label="MemeJury and today's case"
      data-testid="home-banners"
    >
      <article className="mc-home-banner mc-home-banner--brand">
        <p className="mc-home-banner__kicker">MEMEJURY</p>
        <h2 className="mc-home-banner__headline">
          Every meme deserves a verdict.
        </h2>
        <p className="mc-home-banner__highlight">
          Post any meme &mdash; today&apos;s case or{' '}
          <strong className="mc-home-banner__any">any topic</strong>.
        </p>
      </article>

      <article
        className="mc-home-scene"
        data-testid="mini-court-banner"
        aria-hidden="true"
      >
        <MiniCourtScene />
      </article>

      <article className="mc-home-banner mc-home-banner--case">
        <p className="mc-home-banner__kicker">Today&apos;s case</p>
        <h2 className="mc-home-banner__case-title">{caseDef.title}</h2>
        <p className="mc-home-banner__chips">
          <span className="mc-home-banner__chip">{caseDef.category}</span>
          <span className="mc-home-banner__chip">{caseDef.difficulty}</span>
        </p>
        <p className="mc-home-banner__scenario">{caseDef.scenario}</p>
        <p className="mc-home-banner__meta">
          <span>{submissionCount} posted</span>
          <span>{totalVotes} W/L</span>
          <span
            className={`mc-home-banner__phase mc-home-banner__phase--${sessionPhase}`}
          >
            {PHASE_LABEL[sessionPhase]}
          </span>
        </p>
      </article>
    </section>
  );
};