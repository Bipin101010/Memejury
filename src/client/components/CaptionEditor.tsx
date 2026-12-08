import {
  useEffect,
  useId,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  ApiError,
  resolveRedditPost,
  uploadExhibit,
  uploadExhibitData,
} from '../api';
import { CAPTION_MAX_LENGTH, CAPTION_MIN_LENGTH } from '../../shared/constants';
import type {
  CaptionEntry,
  CaseDefinition,
  Phase,
  SubmitImageInput,
} from '../../shared/types';
import { MentionText } from './MentionText';
import './CaptionEditor.css';

export type CaptionEditorProps = {
  caseDef: CaseDefinition;
  dateKey: string;
  phase: Phase;
  submission?: CaptionEntry | null;
  isLoggedIn: boolean;
  submitting?: boolean;
  onSubmit: (
    text: string,
    image?: SubmitImageInput,
    imageAlt?: string
  ) => Promise<boolean>;
  onDelete: () => Promise<void>;
  onSignIn: () => void;
  onOpenGallery?: () => void;
};

const CAPTION_WARN_LENGTH = 190;

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function formatDateKey(dateKey: string): string {
  const parts = dateKey.split('-');
  const yearText = parts[0];
  const monthText = parts[1];
  const dayText = parts[2];
  if (
    yearText === undefined ||
    monthText === undefined ||
    dayText === undefined
  ) {
    return dateKey;
  }

  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return dateKey;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(date.getTime())) {
    return dateKey;
  }

  return `${MONTHS[date.getUTCMonth()] ?? ''} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

function formatUtcTime(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return '--:-- UTC';
  }
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(
    date.getUTCMinutes()
  ).padStart(2, '0')} UTC`;
}

type EditorState = {
  text: string;
  editing: boolean;
  confirmWithdraw: boolean;
  busy: boolean;
  error: string | null;
  confirmation: string | null;
};

type EditorAction =
  | { type: 'syncSubmission'; text: string }
  | { type: 'syncEmpty' }
  | { type: 'changeText'; text: string }
  | { type: 'startEdit' }
  | { type: 'openWithdraw' }
  | { type: 'cancelWithdraw' }
  | { type: 'startSubmit' }
  | { type: 'submitSuccess' }
  | { type: 'submitFailure'; error: string }
  | { type: 'startWithdraw' }
  | { type: 'withdrawSuccess' }
  | { type: 'withdrawFailure'; error: string }
  | { type: 'fail'; error: string };

function createEditorState(submission: CaptionEntry | null): EditorState {
  return {
    text: submission?.text ?? '',
    editing: submission === null,
    confirmWithdraw: false,
    busy: false,
    error: null,
    confirmation: null,
  };
}

function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'syncSubmission':
      return {
        ...state,
        text: action.text,
        editing: false,
        confirmWithdraw: false,
        error: null,
      };
    case 'syncEmpty':
      return {
        ...state,
        text: '',
        editing: true,
        confirmWithdraw: false,
        error: null,
      };
    case 'changeText':
      return {
        ...state,
        text: action.text.slice(0, CAPTION_MAX_LENGTH),
        error: null,
        confirmation: null,
      };
    case 'startEdit':
      return {
        ...state,
        editing: true,
        confirmWithdraw: false,
        error: null,
        confirmation: null,
      };
    case 'openWithdraw':
      return { ...state, confirmWithdraw: true };
    case 'cancelWithdraw':
      return { ...state, confirmWithdraw: false };
    case 'startSubmit':
      return {
        ...state,
        busy: true,
        error: null,
        confirmation: null,
      };
    case 'submitSuccess':
      return {
        ...state,
        busy: false,
        editing: false,
        confirmation: 'Your meme is on the record.',
      };
    case 'submitFailure':
      return {
        ...state,
        busy: false,
        error: action.error,
      };
    case 'startWithdraw':
      return {
        ...state,
        busy: true,
        error: null,
        confirmation: null,
      };
    case 'withdrawSuccess':
      return {
        ...state,
        text: '',
        editing: true,
        confirmWithdraw: false,
        busy: false,
        confirmation:
          'Your meme was withdrawn. You can post a new one before the session seals.',
      };
    case 'withdrawFailure':
      return {
        ...state,
        busy: false,
        error: action.error,
      };
    case 'fail':
      return { ...state, error: action.error };
    default:
      return state;
  }
}

type AttachedImage = {
  url: string;
  alt?: string;
};

type CaptionRecordProps = {
  text: string;
  imageSrc: string | undefined;
  imageAlt: string;
};

const CaptionRecord = ({ text, imageSrc, imageAlt }: CaptionRecordProps) => {
  return (
    <div className="mc-editor__record">
      {imageSrc !== undefined ? (
        <img
          className="mc-editor__record-img"
          src={imageSrc}
          alt={imageAlt}
          loading="lazy"
          decoding="async"
        />
      ) : null}
      <p className="mc-editor__record-text">
        <MentionText text={text} />
      </p>
    </div>
  );
};

export const CaptionEditor = ({
  caseDef,
  dateKey,
  phase,
  submission = null,
  isLoggedIn,
  submitting = false,
  onSubmit,
  onDelete,
  onSignIn,
  onOpenGallery,
}: CaptionEditorProps) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `${id}-title`;
  const textareaId = `${id}-caption`;
  const hintId = `${id}-hint`;
  const counterId = `${id}-counter`;
  const imageUrlId = `${id}-image-url`;
  const imageAltId = `${id}-image-alt`;
  const imageHelpId = `${id}-image-help`;

  const hasSubmission = submission !== null;

  const [state, dispatch] = useReducer(
    editorReducer,
    submission,
    createEditorState
  );
  const {
    text,
    editing,
    confirmWithdraw,
    busy,
    error,
    confirmation,
  } = state;

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wasEditingRef = useRef<boolean>(editing);

  const [imageOverride, setImageOverride] = useState<{
    value: AttachedImage | null;
  } | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [postUrlInput, setPostUrlInput] = useState('');
  const [imageAltInput, setImageAltInput] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageRightsAccepted, setImageRightsAccepted] = useState(false);
  const deviceInputRef = useRef<HTMLInputElement>(null);

  const submissionImage: AttachedImage | null = (() => {
    const imageUrl = submission?.imageUrl;
    if (imageUrl === undefined || imageUrl.length === 0) {
      return null;
    }
    const alt = submission?.imageAlt?.trim();
    return alt !== undefined && alt.length > 0
      ? { url: imageUrl, alt }
      : { url: imageUrl };
  })();
  const attachedImage =
    imageOverride !== null ? imageOverride.value : submissionImage;

  useEffect(() => {
    if (hasSubmission) {
      dispatch({
        type: 'syncSubmission',
        text: submission?.text ?? '',
      });
    } else {
      dispatch({ type: 'syncEmpty' });
    }
  }, [hasSubmission, submission?.text]);

  useEffect(() => {
    if (editing && !wasEditingRef.current) {
      const node = textareaRef.current;
      if (node !== null) {
        node.focus();
        const end = node.value.length;
        node.setSelectionRange(end, end);
      }
    }
    wasEditingRef.current = editing;
  }, [editing]);

  const attachImage = async (): Promise<void> => {
    const url = imageUrlInput.trim();
    if (url.length === 0) {
      setImageError('Paste a Reddit-hosted image link.');
      return;
    }
    setImageBusy(true);
    setImageError(null);
    try {
      const alt = imageAltInput.trim();
      const response = await uploadExhibit(
        url,
        alt.length > 0 ? alt : undefined
      );
      if (response.status !== 'ok') {
        setImageError('Reddit-hosted image links only.');
        return;
      }
      const resolvedAlt = response.imageAlt?.trim() ?? (alt.length > 0 ? alt : undefined);
      setImageOverride({
        value:
          resolvedAlt !== undefined && resolvedAlt.length > 0
            ? { url: response.imageUrl, alt: resolvedAlt }
            : { url: response.imageUrl },
      });
      setImageRightsAccepted(false);
      setImageUrlInput('');
      setImageError(null);
    } catch (caught) {
      setImageError(
        caught instanceof ApiError
          ? caught.message
          : 'Reddit-hosted image links only.'
      );
    } finally {
      setImageBusy(false);
    }
  };

  const handleDeviceFile = async (
    event: ChangeEvent<HTMLInputElement>
  ): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file === undefined) {
      return;
    }
    if (
      file.type !== 'image/png' &&
      file.type !== 'image/jpeg' &&
      file.type !== 'image/webp' &&
      file.type !== 'image/gif'
    ) {
      setImageError('Use a PNG, JPEG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setImageError('That image is larger than 20 MB. Please choose a smaller image.');
      return;
    }

    setImageBusy(true);
    setImageError(null);
    try {
      const dataUrl = await new Promise<string>((resolveData, rejectData) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            resolveData(reader.result);
          } else {
            rejectData(new Error('Image could not be read.'));
          }
        };
        reader.onerror = () => {
          rejectData(reader.error ?? new Error('Image could not be read.'));
        };
        reader.readAsDataURL(file);
      });

      const alt = imageAltInput.trim();
      setImageOverride({
        value: alt.length > 0 ? { url: dataUrl, alt } : { url: dataUrl },
      });

      const response = await uploadExhibitData(
        dataUrl,
        alt.length > 0 ? alt : undefined
      );
      if (response.status !== 'ok') {
        setImageOverride(null);
        setImageError(
          'That image could not be uploaded. Try a smaller PNG/JPEG/WEBP/GIF, or use a direct Reddit image URL.'
        );
        return;
      }
      const resolvedAlt =
        response.imageAlt?.trim() ??
        (alt.length > 0 ? alt : undefined);
      setImageOverride({
        value:
          resolvedAlt !== undefined && resolvedAlt.length > 0
            ? { url: response.imageUrl, alt: resolvedAlt }
            : { url: response.imageUrl },
      });
      setImageRightsAccepted(false);
      setImageError(null);
    } catch (caught) {
      setImageOverride(null);
      setImageError(
        caught instanceof ApiError
          ? caught.message
          : 'That image could not be uploaded. Try a smaller PNG/JPEG/WEBP/GIF, or use a direct Reddit image URL.'
      );
    } finally {
      setImageBusy(false);
    }
  };

  const importPostImage = async (): Promise<void> => {
    const url = postUrlInput.trim();
    if (url.length === 0) {
      setImageError('Paste a full Reddit post link with /comments/<postId>/.');
      return;
    }
    setImageBusy(true);
    setImageError(null);
    try {
      const response = await resolveRedditPost(url);
      if (response.status !== 'ok') {
        setImageError(
          'Use a full public Reddit post URL with /comments/<postId>/. The /s/ share link is not supported.'
        );
        return;
      }
      const alt =
        response.imageAlt?.trim() ??
        (imageAltInput.trim().length > 0 ? imageAltInput.trim() : undefined);
      setImageOverride({
        value: alt !== undefined ? { url: response.imageUrl, alt } : { url: response.imageUrl },
      });
      setImageRightsAccepted(false);
      setPostUrlInput('');
      setImageError(null);
    } catch (caught) {
      setImageError(
        caught instanceof ApiError
          ? caught.message
          : 'That post could not be read. Use a public image post with /comments/<postId>/; /s/ links are not supported.'
      );
    } finally {
      setImageBusy(false);
    }
  };

  const removeAttachedImage = (): void => {
    setImageOverride({ value: null });
    setImageRightsAccepted(false);
    setImageUrlInput('');
    setPostUrlInput('');
    setImageError(null);
  };

  const dateLabel = formatDateKey(dateKey);
  const busyNow = busy || submitting;
  const trimmedLength = text.trim().length;
  const existingImageAccepted =
    imageOverride === null && submissionImage !== null;
  const effectiveImageRights = imageRightsAccepted || existingImageAccepted;
  const textTooShort = trimmedLength < CAPTION_MIN_LENGTH;
  const captionWarning = textTooShort
    ? attachedImage !== null
      ? 'Add a caption \u2014 an image alone cannot be posted.'
      : `Write at least ${CAPTION_MIN_LENGTH} characters to post.`
    : null;
  const canSubmit =
    !textTooShort &&
    !busyNow &&
    (attachedImage === null || effectiveImageRights);

  const submissionImageSrc = submission?.imageUrl;
  const customSubmissionAlt = submission?.imageAlt?.trim();
  const submissionImageAltText =
    customSubmissionAlt !== undefined && customSubmissionAlt.length > 0
      ? customSubmissionAlt
      : 'The defendant\u2019s exhibit';

  const counterClass =
    text.length >= CAPTION_MAX_LENGTH
      ? 'mc-editor__counter mc-editor__counter--over'
      : text.length >= CAPTION_WARN_LENGTH
        ? 'mc-editor__counter mc-editor__counter--warn'
        : 'mc-editor__counter';

  const handleTextChange = (value: string) => {
    dispatch({ type: 'changeText', text: value });
  };

  const handleEdit = () => {
    dispatch({ type: 'startEdit' });
  };

  const handleOpenWithdraw = () => {
    dispatch({ type: 'openWithdraw' });
  };

  const handleCancelWithdraw = () => {
    dispatch({ type: 'cancelWithdraw' });
  };

  const submitCaption = async (): Promise<void> => {
    const trimmed = text.trim();
    if (trimmed.length < CAPTION_MIN_LENGTH) {
      dispatch({
        type: 'fail',
        error: `Memes need at least ${CAPTION_MIN_LENGTH} characters to post.`,
      });
      return;
    }
    dispatch({ type: 'startSubmit' });

    const image: SubmitImageInput | undefined =
      attachedImage !== null
        ? { kind: 'url', url: attachedImage.url }
        : undefined;

    try {
      const ok = await onSubmit(trimmed, image, attachedImage?.alt);
      if (ok) {
        dispatch({ type: 'submitSuccess' });
        setImageOverride(null);
        setImageUrlInput('');
        setImageError(null);
      } else {
        dispatch({
          type: 'submitFailure',
          error: "The court couldn't post that meme. Try again.",
        });
      }
    } catch {
      dispatch({
        type: 'submitFailure',
        error: "The court couldn't post that meme. Try again.",
      });
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void submitCaption();
  };

  const withdrawCaption = async (): Promise<void> => {
    dispatch({ type: 'startWithdraw' });

    try {
      await onDelete();
      dispatch({ type: 'withdrawSuccess' });
      setImageOverride(null);
      setImageUrlInput('');
      setImageAltInput('');
      setImageError(null);
    } catch {
      dispatch({
        type: 'withdrawFailure',
        error: "The court couldn't withdraw that meme. Try again.",
      });
    }
  };

  const handleWithdraw = (): void => {
    void withdrawCaption();
  };

  if (phase !== 'submission') {
    return (
      <section
        className="mc-editor mc-editor--closed"
        aria-labelledby={titleId}
      >
        <header className="mc-editor__head">
          <p className="mc-editor__kicker">
            {phase === 'voting' ? 'Jury in session' : 'Verdict delivered'}
          </p>
          <h2 className="mc-editor__title" id={titleId}>
            {hasSubmission
              ? 'Your meme is with the jury'
              : 'Submissions are closed'}
          </h2>
          <p className="mc-editor__deadline">
            Case file: {caseDef.title}. Submissions closed at the session seal on{' '}
            <time dateTime={dateKey}>{dateLabel}</time>.
          </p>
        </header>

        {hasSubmission ? (
          <>
            <div className="mc-editor__closed">
              <p className="mc-editor__on-record-time">
                Filed at {formatUtcTime(submission.createdAt)}
              </p>
              <p>
                The jury is reviewing every meme once. W/L stays sealed until
                the verdict.
              </p>
            </div>
            <CaptionRecord
              text={submission.text}
              imageSrc={submissionImageSrc}
              imageAlt={submissionImageAltText}
            />
          </>
        ) : (
          <div className="mc-editor__closed">
            <p>
              You didn&apos;t post a meme today. Give W or L in the feed.
            </p>
            {onOpenGallery !== undefined ? (
              <button
                type="button"
                className="mc-btn mc-btn--secondary"
                onClick={onOpenGallery}
              >
                Open the feed
              </button>
            ) : null}
          </div>
        )}
      </section>
    );
  }

  if (!isLoggedIn) {
    return (
      <section className="mc-editor" aria-labelledby={titleId}>
        <header className="mc-editor__head">
          <p className="mc-editor__kicker">One meme. No appeals.</p>
          <h2 className="mc-editor__title" id={titleId}>
            The court needs a name for the record
          </h2>
          <p className="mc-editor__deadline">
            Case file: {caseDef.title}. Submissions close at the session seal on{' '}
            <time dateTime={dateKey}>{dateLabel}</time>.
          </p>
        </header>
        <div className="mc-editor__signin">
          <p>
            Sign in so the jury knows whose meme to weigh. Your name stays off
            the public meme until the verdict.
          </p>
          <button
            type="button"
            className="mc-btn mc-btn--primary"
            onClick={onSignIn}
          >
            Sign in to Reddit
          </button>
        </div>
      </section>
    );
  }

  if (hasSubmission && !editing) {
    return (
      <section className="mc-editor" aria-labelledby={titleId}>
        <header className="mc-editor__head">
          <p className="mc-editor__kicker">One meme. No appeals.</p>
          <h2 className="mc-editor__title" id={titleId}>
            Your meme is on the record
          </h2>
          <p className="mc-editor__deadline">
            One meme per session. Edits and withdrawals close at the session seal on{' '}
            <time dateTime={dateKey}>{dateLabel}</time>.
          </p>
        </header>

        <div className="mc-editor__on-record">
          <p className="mc-editor__on-record-time">
            On the record since {formatUtcTime(submission.createdAt)}
          </p>
          <CaptionRecord
            text={submission.text}
            imageSrc={submissionImageSrc}
            imageAlt={submissionImageAltText}
          />
          <p className="mc-editor__hint">
            The jury sees this anonymously. You can edit or withdraw until the
            session seals.
          </p>

          {error !== null ? (
            <p className="mc-editor__error" role="alert" aria-live="assertive">
              {error}
            </p>
          ) : null}

          {confirmation !== null ? (
            <p
              className="mc-editor__confirmation"
              role="status"
              aria-live="polite"
            >
              {confirmation}
            </p>
          ) : null}

          <div className="mc-editor__actions">
            <button
              type="button"
              className="mc-btn mc-btn--secondary"
              disabled={busyNow}
              onClick={handleEdit}
            >
              Edit meme
            </button>
            {confirmWithdraw ? null : (
              <button
                type="button"
                className="mc-link-btn"
                disabled={busyNow}
                onClick={handleOpenWithdraw}
              >
                Withdraw this meme
              </button>
            )}
          </div>

          {confirmWithdraw ? (
            <div
              className="mc-editor__confirm"
              role="group"
              aria-label="Confirm withdraw meme"
            >
              <p className="mc-editor__confirm-text">
                Withdraw this meme? You can post a new one before the session seals on{' '}
                <time dateTime={dateKey}>{dateLabel}</time>.
              </p>
              <div className="mc-editor__actions">
                <button
                  type="button"
                  className="mc-btn mc-btn--secondary"
                  disabled={busyNow}
                  onClick={handleCancelWithdraw}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="mc-btn mc-btn--danger"
                  disabled={busyNow}
                  onClick={handleWithdraw}
                >
                  Withdraw this meme
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section className="mc-editor" aria-labelledby={titleId}>
      <div className="mc-editor__case-context">
        <p className="mc-editor__case-kicker">
          Today&apos;s case &middot; optional context
        </p>
        <p className="mc-editor__case-chips">
          <span className="mc-editor__case-chip">{caseDef.category}</span>
          <span className="mc-editor__case-chip">{caseDef.difficulty}</span>
        </p>
        <h3 className="mc-editor__case-title">{caseDef.title}</h3>
        <p className="mc-editor__case-scenario">{caseDef.scenario}</p>
        <p className="mc-editor__case-note">
          You can post about this case or{' '}
          <strong className="mc-editor__case-any">any topic</strong>.
        </p>
      </div>
      <header className="mc-editor__head">
        <p className="mc-editor__kicker">One meme. No appeals.</p>
        <h2 className="mc-editor__title" id={titleId}>
          Post the meme
        </h2>
        <p className="mc-editor__deadline">
          One meme per session. You can edit until the session seal on{' '}
          <time dateTime={dateKey}>{dateLabel}</time>.
        </p>
        <p className="mc-editor__anon">
          Your meme stays anonymous until the verdict. You can edit it until
          the session seals.
        </p>
      </header>

      <form className="mc-editor__form" noValidate onSubmit={handleSubmit}>
        {hasSubmission ? (
          <p className="mc-editor__on-record-time">
            On the record since {formatUtcTime(submission.createdAt)}
          </p>
        ) : null}

        <div className="mc-field mc-editor__field">
          <label className="mc-label" htmlFor={textareaId}>
            Your meme
          </label>
          <textarea
            id={textareaId}
            ref={textareaRef}
            className="mc-textarea mc-editor__textarea"
            rows={4}
            maxLength={CAPTION_MAX_LENGTH}
            placeholder="Post the funniest meme you can. The judge is listening."
            value={text}
            disabled={busyNow}
            aria-describedby={`${hintId} ${counterId}`}
            aria-invalid={error !== null}
            onChange={(event) => handleTextChange(event.target.value)}
          />
          <div className="mc-editor__meta">
            <p className="mc-editor__hint" id={hintId}>
              One meme per session. At least {CAPTION_MIN_LENGTH} characters, up
              to {CAPTION_MAX_LENGTH}.
            </p>
            <span className={counterClass} id={counterId}>
              {text.length}/{CAPTION_MAX_LENGTH}
            </span>
          </div>
          <p className="mc-editor__mention-hint">
            Mention a Redditor with u/username.
          </p>
        </div>

        <div className="mc-editor__image-field">
          <label className="mc-label" htmlFor={imageUrlId}>
            Image (optional)
          </label>
          <p className="mc-editor__image-hint" id={imageHelpId}>
            Choose a PNG/JPEG/WEBP/GIF from your device, paste a direct Reddit
            image URL, or import a full Reddit post link with /comments/&lt;id&gt;/.
            /s/ share links are not supported.
          </p>
          <div className="mc-editor__image-device-row">
            <input
              ref={deviceInputRef}
              className="mc-visually-hidden"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={busyNow || imageBusy}
              onChange={(event) => {
                void handleDeviceFile(event);
              }}
            />
            <button
              type="button"
              className="mc-btn mc-btn--gold mc-editor__image-device"
              disabled={busyNow || imageBusy}
              aria-busy={imageBusy}
              title="Choose an image from your device"
              onClick={() => {
                deviceInputRef.current?.click();
              }}
            >
              {imageBusy ? 'Uploading image\u2026' : 'Choose from device'}
            </button>
            <span className="mc-editor__image-or">or</span>
          </div>
          <div className="mc-editor__image-controls">
            <input
              id={imageUrlId}
              className="mc-input mc-editor__image-url"
              type="url"
              inputMode="url"
              placeholder="Direct Reddit image URL (i.redd.it)"
              value={imageUrlInput}
              disabled={busyNow || imageBusy}
              aria-describedby={imageHelpId}
              onChange={(event) => {
                setImageUrlInput(event.target.value);
                setImageError(null);
              }}
            />
            <button
              type="button"
              className="mc-btn mc-btn--secondary mc-editor__image-attach"
              disabled={busyNow || imageBusy || imageUrlInput.trim().length === 0}
              aria-busy={imageBusy}
              onClick={() => {
                void attachImage();
              }}
            >
              {imageBusy ? 'Attaching\u2026' : 'Attach image URL'}
            </button>
          </div>
          <div className="mc-editor__image-controls">
            <input
              className="mc-input mc-editor__image-url"
              type="url"
              inputMode="url"
              aria-label="Reddit post link"
              placeholder="Reddit post link (full /comments/<id>/ URL)"
              value={postUrlInput}
              disabled={busyNow || imageBusy}
              onChange={(event) => {
                setPostUrlInput(event.target.value);
                setImageError(null);
              }}
            />
            <button
              type="button"
              className="mc-btn mc-btn--secondary mc-editor__image-attach"
              disabled={busyNow || imageBusy || postUrlInput.trim().length === 0}
              aria-busy={imageBusy}
              onClick={() => {
                void importPostImage();
              }}
            >
              Import post image
            </button>
          </div>
          <input
            id={imageAltId}
            className="mc-input mc-editor__image-alt"
            type="text"
            maxLength={120}
            placeholder="Alt text (optional)"
            value={imageAltInput}
            disabled={busyNow || imageBusy}
            onChange={(event) => {
              setImageAltInput(event.target.value);
            }}
          />
          {imageError !== null ? (
            <p className="mc-editor__image-error" role="alert">
              {imageError}
            </p>
          ) : null}
          {attachedImage !== null ? (
            <div className="mc-editor__image-preview">
              <img
                className="mc-editor__image-preview-img"
                src={attachedImage.url}
                alt={attachedImage.alt ?? 'Attached image preview'}
                loading="lazy"
                decoding="async"
              />
              <div className="mc-editor__image-preview-meta">
                <p className="mc-editor__image-preview-label">
                  Image attached
                </p>
                <button
                  type="button"
                  className="mc-link-btn"
                  onClick={removeAttachedImage}
                >
                  Remove image
                </button>
              </div>
            </div>
          ) : null}
          {attachedImage !== null ? (
            <label className="mc-editor__rights">
              <input
                type="checkbox"
                checked={effectiveImageRights}
                disabled={existingImageAccepted}
                onChange={(event) => {
                  setImageRightsAccepted(event.target.checked);
                }}
              />
              <span>
                I created this image or have permission to share it. No NSFW,
                gore, personal information, or targeting real people.
              </span>
            </label>
          ) : null}
          {attachedImage !== null && !effectiveImageRights ? (
            <p className="mc-editor__image-hint" role="status">
              Check the image-rights box to enable posting.
            </p>
          ) : null}
        </div>

        {captionWarning !== null ? (
          <p className="mc-editor__warning" role="status">
            {captionWarning}
          </p>
        ) : null}

        {error !== null ? (
          <p className="mc-editor__error" role="alert" aria-live="assertive">
            {error}
          </p>
        ) : null}

        {confirmation !== null ? (
          <p
            className="mc-editor__confirmation"
            role="status"
            aria-live="polite"
          >
            {confirmation}
          </p>
        ) : null}

        <div className="mc-editor__actions">
          <button
            type="submit"
            className="mc-btn mc-btn--primary mc-btn--block"
            disabled={!canSubmit}
            aria-busy={busyNow}
          >
            {hasSubmission ? 'Update my meme' : 'Post the meme'}
          </button>
        </div>
      </form>
    </section>
  );
};
