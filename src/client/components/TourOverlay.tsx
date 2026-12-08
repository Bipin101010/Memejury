import { useEffect, useId, useRef, useState } from 'react';
import { CASES } from '../../shared/cases';
import { CLERK_EXHIBITS } from '../../shared/clerk';
import type { ClerkExhibit } from '../../shared/clerk-types';
import { getExhibitById } from '../../shared/exhibits';
import { JUDGE_NAME, getJudgeQuip } from '../../shared/judge';
import { fnv1a } from '../../shared/scoring';
import type { CaseDefinition } from '../../shared/types';
import { exhibitUrl } from '../api';
import './TourOverlay.css';

export type TourOverlayProps = {
  open: boolean;
  onClose: () => void;
  onGoSubmit: () => void;
  onTrack?: (event: 'tour_started' | 'tour_completed') => void;
};

const CAPTION_LIMIT = 220;
const CAPTION_MIN = 2;

const STEP_LABELS = ['Read', 'Vote', 'Verdict'] as const;
const STEP_TITLES = [
  'Read the practice case',
  'Cast a practice vote',
  'Practice verdict',
] as const;

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const FALLBACK_CASE: CaseDefinition = {
  id: 'practice-docket',
  title: 'The Practice Docket',
  scenario:
    'The court is in session for a dry run. Read the case, write a practice caption, and cast a practice vote. Nothing here is recorded or scored.',
  category: 'School',
  difficulty: 'mild',
  tags: ['practice'],
};

const practiceCase: CaseDefinition = CASES[0] ?? FALLBACK_CASE;

const taggedExhibits = CLERK_EXHIBITS.filter((exhibit) => {
  const tags = exhibit.tags ?? [];
  return tags.includes('all') || tags.includes(practiceCase.category);
});

const practicePair: ClerkExhibit[] =
  taggedExhibits.length >= 2
    ? taggedExhibits.slice(0, 2)
    : CLERK_EXHIBITS.slice(0, 2);

type ExhibitArt = {
  src: string | undefined;
  alt: string;
};

function clerkExhibitArt(exhibit: ClerkExhibit): ExhibitArt {
  const art =
    exhibit.imageAssetId !== undefined
      ? getExhibitById(exhibit.imageAssetId)
      : undefined;
  const src = art !== undefined ? exhibitUrl(art.file) : undefined;
  const alt = exhibit.imageAlt?.trim() ?? art?.alt ?? '';
  return { src, alt };
}

const HouseLabel = () => (
  <span className="mc-tour__exhibit-label">
    Clerk&apos;s Exhibit &mdash; house content
  </span>
);

type TourOverlayDialogProps = {
  open: boolean;
  onClose: () => void;
  onGoSubmit: () => void;
  onTrack?: ((event: 'tour_started' | 'tour_completed') => void) | undefined;
};

const TourOverlayDialog = ({
  open,
  onClose,
  onGoSubmit,
  onTrack,
}: TourOverlayDialogProps) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `${id}-title`;
  const descId = `${id}-desc`;
  const textareaId = `${id}-caption`;
  const captionHelpId = `${id}-caption-help`;
  const pairName = `${id}-exhibit`;

  const [step, setStep] = useState(0);
  const [caption, setCaption] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const stepTitleId = `${id}-step-${step}`;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closedRef = useRef(false);
  const completedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const onTrackRef = useRef(onTrack);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onTrackRef.current = onTrack;
  }, [onTrack]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const body = document.body;
    const previousOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
    return () => {
      body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    headingRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!closedRef.current) {
          closedRef.current = true;
          onCloseRef.current();
        }
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      const root = dialogRef.current;
      if (root === null) {
        return;
      }
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter(
        (element) =>
          !element.hasAttribute('disabled') &&
          element.getAttribute('aria-hidden') !== 'true'
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) {
        event.preventDefault();
        return;
      }
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !root.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !root.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previous?.focus();
    };
  }, []);

  useEffect(() => {
    if (step === 0) {
      return;
    }
    stepHeadingRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (step !== 2 || completedRef.current) {
      return;
    }
    completedRef.current = true;
    onTrackRef.current?.('tour_completed');
  }, [step]);

  const trimmedCaption = caption.trim();
  const canSubmit = trimmedCaption.length >= CAPTION_MIN;
  const selectedExhibit =
    practicePair.find((exhibit) => exhibit.id === selectedId) ?? null;
  const judgeQuip = getJudgeQuip(
    fnv1a(`practice:${selectedExhibit?.id ?? ''}`)
  );

  const requestClose = () => {
    if (closedRef.current) {
      return;
    }
    closedRef.current = true;
    onClose();
  };

  const handleGoSubmit = () => {
    onGoSubmit();
  };

  return (
    <div
      className="mc-tour-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          requestClose();
        }
      }}
    >
      <div
        className="mc-tour"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        ref={dialogRef}
      >
        <div className="mc-tour__head">
          <div className="mc-tour__heading">
            <p className="mc-tour__badge">
              PRACTICE DOCKET &mdash; no score, no leaderboard
            </p>
            <h2
              className="mc-tour__title"
              id={titleId}
              ref={headingRef}
              tabIndex={-1}
            >
              The 60-second practice docket
            </h2>
            <p className="mc-tour__sub" id={descId}>
              A dry run for cold-start judges. Nothing here is scored, saved, or
              sent.
            </p>
          </div>
          <button
            type="button"
            className="mc-tour__close"
            aria-label="Close practice docket"
            onClick={requestClose}
          >
            <span aria-hidden="true">&times;</span>
          </button>
        </div>

        <div className="mc-tour__panel">
          <ol
            className="mc-tour__progress"
            aria-label="Practice docket progress"
          >
            {STEP_LABELS.map((label, index) => {
              const active = index === step;
              const done = index < step;
              return (
                <li
                  key={label}
                  className={[
                    'mc-tour__dot',
                    active ? 'mc-tour__dot--active' : '',
                    done ? 'mc-tour__dot--done' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  aria-current={active ? 'step' : undefined}
                >
                  <span className="mc-tour__dot-mark" aria-hidden="true" />
                  <span className="mc-tour__dot-label">
                    <span className="mc-visually-hidden">
                      Step {index + 1}:{' '}
                    </span>
                    {label}
                  </span>
                </li>
              );
            })}
          </ol>

          {step === 0 ? (
            <section className="mc-tour__step" aria-labelledby={stepTitleId}>
              <p className="mc-tour__hint">
                Step 1 of 3 &mdash; read the practice case.
              </p>
              <h3
                className="mc-tour__step-title"
                id={stepTitleId}
                ref={stepHeadingRef}
                tabIndex={-1}
              >
                {STEP_TITLES[0]}
              </h3>

              <div className="mc-tour__case">
                <p className="mc-tour__case-meta">
                  <span>Practice case</span> &middot; {practiceCase.category}{' '}
                  &middot; {practiceCase.difficulty}
                </p>
                <h4 className="mc-tour__case-title">{practiceCase.title}</h4>
                <p className="mc-tour__case-scenario">
                  {practiceCase.scenario}
                </p>
              </div>

              <div className="mc-tour__field">
                <label className="mc-tour__label" htmlFor={textareaId}>
                  Write a practice caption. Nothing is recorded.
                </label>
                <textarea
                  className="mc-tour__textarea"
                  id={textareaId}
                  value={caption}
                  maxLength={CAPTION_LIMIT}
                  rows={4}
                  aria-describedby={captionHelpId}
                  placeholder="The court will never see this one."
                  onChange={(event) => {
                    setCaption(event.target.value.slice(0, CAPTION_LIMIT));
                  }}
                />
                <p className="mc-tour__help" id={captionHelpId}>
                  <span>
                    {caption.length} / {CAPTION_LIMIT} characters
                  </span>
                  <span>Practice only &mdash; never submitted.</span>
                </p>
              </div>

              <div className="mc-tour__actions">
                <button
                  type="button"
                  className="mc-btn mc-btn--primary"
                  disabled={!canSubmit}
                  onClick={() => {
                    setStep(1);
                  }}
                >
                  Submit practice caption
                </button>
              </div>
            </section>
          ) : null}

          {step === 1 ? (
            <section className="mc-tour__step" aria-labelledby={stepTitleId}>
              <p className="mc-tour__hint">
                Step 2 of 3 &mdash; vote for house content, not a player.
              </p>
              <h3
                className="mc-tour__step-title"
                id={stepTitleId}
                ref={stepHeadingRef}
                tabIndex={-1}
              >
                {STEP_TITLES[1]}
              </h3>

              <div className="mc-tour__practice-caption">
                <p className="mc-tour__caption-label">Your practice caption</p>
                <p className="mc-tour__caption-text">{trimmedCaption}</p>
              </div>

              <p className="mc-tour__hint">
                Choose one Clerk&apos;s Exhibit. Each is labeled house content,
                not a player entry.
              </p>

              <div
                className="mc-tour__pair"
                role="radiogroup"
                aria-label="Choose a Clerk's Exhibit for the practice vote"
              >
                {practicePair.map((exhibit) => {
                  const selected = exhibit.id === selectedId;
                  const art = clerkExhibitArt(exhibit);
                  return (
                    <label
                      key={exhibit.id}
                      className={[
                        'mc-tour__exhibit',
                        selected ? 'mc-tour__exhibit--selected' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <input
                        type="radio"
                        className="mc-visually-hidden"
                        name={pairName}
                        value={exhibit.id}
                        checked={selected}
                        onChange={() => {
                          setSelectedId(exhibit.id);
                        }}
                      />
                      <HouseLabel />
                      {art.src !== undefined ? (
                        <img
                          className="mc-tour__exhibit-img"
                          src={art.src}
                          alt={art.alt}
                          loading="lazy"
                          decoding="async"
                        />
                      ) : null}
                      <span className="mc-tour__exhibit-text">
                        {exhibit.text}
                      </span>
                      {selected ? (
                        <span className="mc-tour__check" aria-hidden="true">
                          &#10003;
                        </span>
                      ) : null}
                    </label>
                  );
                })}
              </div>

              <div className="mc-tour__actions">
                <button
                  type="button"
                  className="mc-btn mc-btn--primary"
                  disabled={selectedExhibit === null}
                  onClick={() => {
                    setStep(2);
                  }}
                >
                  Cast practice vote
                </button>
                <button
                  type="button"
                  className="mc-btn mc-btn--ghost"
                  onClick={() => {
                    setStep(0);
                  }}
                >
                  Back to caption
                </button>
              </div>
            </section>
          ) : null}

          {step === 2 ? (
            <section className="mc-tour__step" aria-labelledby={stepTitleId}>
              <div className="mc-tour__verdict">
                <p className="mc-tour__hint">
                  Step 3 of 3 &mdash; a practice ceremony with no score and no
                  leaderboard.
                </p>
                <h3
                  className="mc-tour__step-title"
                  id={stepTitleId}
                  ref={stepHeadingRef}
                  tabIndex={-1}
                >
                  {STEP_TITLES[2]}
                </h3>

                <div className="mc-tour__favorite">
                  <p className="mc-tour__caption-label">Practice favorite</p>
                  <p className="mc-tour__favorite-text">
                    {selectedExhibit?.text ?? ''}
                  </p>
                  <HouseLabel />
                </div>

                <blockquote className="mc-tour__quip">
                  <p>{judgeQuip}</p>
                  <cite>&mdash; {JUDGE_NAME}, practice session</cite>
                </blockquote>

                <div className="mc-tour__practice-caption">
                  <p className="mc-tour__caption-label">
                    Your practice statement
                  </p>
                  <p className="mc-tour__caption-text">{trimmedCaption}</p>
                </div>

                <p className="mc-tour__hint">
                  In the real court, the gallery&apos;s W/L reactions decide
                  &mdash; and the Judge rules at the session result.
                </p>
              </div>

              <div className="mc-tour__actions">
                <button
                  type="button"
                  className="mc-btn mc-btn--primary"
                  onClick={handleGoSubmit}
                >
                  Enter today&apos;s real case
                </button>
                <button
                  type="button"
                  className="mc-btn mc-btn--secondary"
                  onClick={requestClose}
                >
                  Close practice
                </button>
              </div>
            </section>
          ) : null}

          <p className="mc-tour__note">
            <strong>Privacy and fairness:</strong> practice never affects XP,
            aura, leaderboards, flair, or the session verdict. Nothing you type
            here is recorded or sent anywhere.
          </p>

          <button
            type="button"
            className="mc-tour__skip"
            onClick={requestClose}
          >
            Skip practice
          </button>
        </div>
      </div>
    </div>
  );
};

export const TourOverlay = ({
  open,
  onClose,
  onGoSubmit,
  onTrack,
}: TourOverlayProps) => {
  const startedRef = useRef(false);
  const onTrackRef = useRef(onTrack);

  useEffect(() => {
    onTrackRef.current = onTrack;
  }, [onTrack]);

  useEffect(() => {
    if (!open) {
      startedRef.current = false;
      return;
    }
    if (startedRef.current) {
      return;
    }
    startedRef.current = true;
    onTrackRef.current?.('tour_started');
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <TourOverlayDialog
      open={open}
      onClose={onClose}
      onGoSubmit={onGoSubmit}
      onTrack={onTrack}
    />
  );
};
