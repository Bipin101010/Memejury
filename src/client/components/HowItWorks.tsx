import { useEffect, useId, useRef } from 'react';
import './comfort.css';

type HowItWorksProps = {
  open: boolean;
  onClose: () => void;
  onStartTour: () => void;
  isLoggedIn: boolean;
  onSignIn: () => void;
};

const STEPS = [
  {
    title: 'Read the case',
    text: 'Open the current post and see what the courtroom is judging.',
  },
  {
    title: 'Post one meme',
    text: 'Each session is open for posting and W/L. Post one text meme per session. Make it count.',
  },
  {
    title: 'Give W or L',
    text: 'React to as many memes as you like. Click again to remove, or switch W/L anytime before the seal. You cannot react to your own meme.',
  },
] as const;

const TIMELINE = [
  {
    time: '00:00\u201311:58 UTC',
    name: 'Day Session',
    detail: 'Post + W/L open',
  },
  {
    time: '11:58\u201312:00 UTC',
    name: 'Day seal',
    detail: 'Result at 12:00',
  },
  {
    time: '12:00\u201323:58 UTC',
    name: 'Night Session',
    detail: 'Post + W/L open',
  },
  {
    time: '23:58\u201300:00 UTC',
    name: 'Night seal',
    detail: 'Result at 00:00',
  },
] as const;

const RULES = [
  'Anonymous until the result — author names stay hidden from the jury.',
  'One meme per player per session.',
  'Give W or L to as many memes as you like; one current reaction per meme. Click again to remove or switch before the seal; no self-reactions.',
  'Each session closes for a 2-minute seal before the result; the next session opens immediately.',
  'Every W and L is counted in the result. Ties go to a 30m → 15m → 1m runoff, then fewer L.',
  'Clerk\u2019s Exhibits are clearly labeled house content, not player entries.',
] as const;

const REWARDS = ['XP', 'Titles and aura', 'Achievements', 'Subreddit flair'] as const;

export const HowItWorks = ({
  open,
  onClose,
  onStartTour,
  isLoggedIn,
  onSignIn,
}: HowItWorksProps) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `${id}-title`;
  const subId = `${id}-sub`;
  const fairnessId = `${id}-fairness`;
  const rewardsId = `${id}-rewards`;
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    headingRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previous?.focus();
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="mc-sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="mc-sheet mc-sheet--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subId}
      >
        <div className="mc-sheet__head">
          <div className="mc-sheet__heading">
            <p className="mc-kicker">The docket in brief</p>
            <h2
              className="mc-sheet__title"
              id={titleId}
              ref={headingRef}
              tabIndex={-1}
            >
              How the court works
            </h2>
            <p className="mc-sheet__sub" id={subId}>
              Three quick steps, one fair day, and a few small rewards.
            </p>
          </div>
          <button
            type="button"
            className="mc-sheet__close"
            aria-label="Close how the court works"
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className="mc-sheet__body">
          <ol className="mc-steps">
            {STEPS.map((step, index) => (
              <li className="mc-step" key={step.title}>
                <span className="mc-step__num" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="mc-step__copy">
                  <h3 className="mc-step__title">{step.title}</h3>
                  <p className="mc-step__text">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>

          <p className="mc-sheet__sub">
            One meme per player per session; image uploads are limited per user
            per day.
          </p>

          <div
            className="mc-timeline"
            role="list"
            aria-label="A day in court, UTC"
          >
            {TIMELINE.map((segment) => (
              <div className="mc-timeline__seg" role="listitem" key={segment.name}>
                <span className="mc-timeline__dot" aria-hidden="true" />
                <p className="mc-timeline__time">{segment.time}</p>
                <p className="mc-timeline__name">{segment.name}</p>
                <p className="mc-timeline__detail">{segment.detail}</p>
              </div>
            ))}
          </div>

          <section className="mc-rules" aria-labelledby={fairnessId}>
            <h3 className="mc-rules__title" id={fairnessId}>
              Fairness, built in
            </h3>
            <ul className="mc-rules__list">
              {RULES.map((rule) => (
                <li className="mc-rule" key={rule}>
                  {rule}
                </li>
              ))}
            </ul>
          </section>

          <section className="mc-practice-card" aria-labelledby={rewardsId}>
            <div className="mc-practice-card__copy">
              <p className="mc-kicker">Rewards</p>
              <h3 className="mc-practice-card__title" id={rewardsId}>
                More than bragging rights
              </h3>
              <p className="mc-practice-card__text">
                Play, vote, and show up to earn XP, titles, and aura.
              </p>
              {!isLoggedIn ? (
                <p className="mc-practice-card__signin">
                  <button
                    type="button"
                    className="mc-sheet-link"
                    onClick={onSignIn}
                  >
                    Sign in to Reddit
                  </button>{' '}
                  to keep your record.
                </p>
              ) : null}
            </div>
            <ul className="mc-practice-card__rewards">
              {REWARDS.map((reward) => (
                <li className="mc-practice-card__reward" key={reward}>
                  {reward}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="mc-sheet__foot">
          <button
            type="button"
            className="mc-sheet-btn mc-sheet-btn--primary"
            onClick={onStartTour}
          >
            Try the 60-second practice docket
          </button>
          <button
            type="button"
            className="mc-sheet-btn mc-sheet-btn--quiet"
            onClick={onClose}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
