import {
  useId,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { CONTENT_POST_LIMIT_MESSAGE } from '../../shared/constants';
import type { MemeReply, SubmitImageInput } from '../../shared/types';
import {
  ApiError,
  exhibitUrl,
  getReplies,
  postReply,
  uploadExhibitData,
} from '../api';
import { MentionText } from './MentionText';
import './MemeReplies.css';

export type MemeRepliesProps = {
  captionId: string;
  replyCount: number;
  isLoggedIn: boolean;
  onSignIn: () => void;
  onCountChange?: (n: number) => void;
};

const MAX_REPLY_LENGTH = 180;
const MIN_REPLY_LENGTH = 2;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const INITIAL_VISIBLE_REPLIES = 2;
const REPLY_REVEAL_STEP = 5;

type AttachedImage = {
  url: string;
  alt?: string;
};

function formatUtcTime(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return '--:-- UTC';
  }
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(
    date.getUTCMinutes()
  ).padStart(2, '0')} UTC`;
}

function withAlt(url: string, alt: string | undefined): AttachedImage {
  return alt !== undefined && alt.length > 0 ? { url, alt } : { url };
}

function replyImageAlt(reply: MemeReply): string {
  const custom = reply.imageAlt?.trim();
  if (custom !== undefined && custom.length > 0) {
    return custom;
  }
  return `Reply image from u/${reply.authorName}`;
}

type LoadState = 'loading' | 'ready' | 'error';

export const MemeReplies = ({
  captionId,
  replyCount,
  isLoggedIn,
  onSignIn,
  onCountChange,
}: MemeRepliesProps) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const inputId = `${id}-reply-input`;
  const counterId = `${id}-reply-counter`;
  const imageAltId = `${id}-reply-image-alt`;

  const [replies, setReplies] = useState<MemeReply[]>([]);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_REPLIES);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [alreadyReplied, setAlreadyReplied] = useState(false);
  const [posted, setPosted] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [attachedImage, setAttachedImage] = useState<AttachedImage | null>(
    null
  );
  const [imageAltInput, setImageAltInput] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const deviceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    void getReplies(captionId)
      .then((response) => {
        if (cancelled) {
          return;
        }
        setReplies(response.replies);
        setVisibleCount(INITIAL_VISIBLE_REPLIES);
        setLoadState('ready');
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        setLoadState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [captionId, reloadKey]);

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
    if (file.size > MAX_IMAGE_BYTES) {
      setImageError(
        'That image is larger than 20 MB. Please choose a smaller image.'
      );
      return;
    }

    setImageBusy(true);
    setImageError(null);
    const alt = imageAltInput.trim();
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

      setAttachedImage(withAlt(dataUrl, alt));

      const response = await uploadExhibitData(
        dataUrl,
        alt.length > 0 ? alt : undefined
      );
      if (response.status !== 'ok') {
        setAttachedImage(null);
        setImageError(
          'That image could not be uploaded. Try a smaller PNG/JPEG/WEBP/GIF.'
        );
        return;
      }
      const resolvedAlt =
        response.imageAlt?.trim() ?? (alt.length > 0 ? alt : undefined);
      setAttachedImage(withAlt(response.imageUrl, resolvedAlt));
      setImageError(null);
    } catch (caught) {
      setAttachedImage(null);
      setImageError(
        caught instanceof ApiError
          ? caught.message
          : 'That image could not be uploaded. Try a smaller PNG/JPEG/WEBP/GIF.'
      );
    } finally {
      setImageBusy(false);
    }
  };

  const removeAttachedImage = (): void => {
    setAttachedImage(null);
    setImageError(null);
    setImageAltInput('');
  };

  const submitReply = async (): Promise<void> => {
    const trimmed = text.trim();
    if (trimmed.length < MIN_REPLY_LENGTH) {
      setFormError(
        `Replies need at least ${MIN_REPLY_LENGTH} characters to file.`
      );
      return;
    }
    if (submitting || alreadyReplied || posted || imageBusy) {
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const image: SubmitImageInput | undefined =
        attachedImage !== null
          ? { kind: 'url', url: attachedImage.url }
          : undefined;
      const typedAlt = imageAltInput.trim();
      const imageAlt = typedAlt.length > 0 ? typedAlt : attachedImage?.alt;
      const response = await postReply(captionId, trimmed, image, imageAlt);
      setReplies((current) => [...current, response.reply]);
      setVisibleCount((current) => Math.max(current, response.replyCount));
      setText('');
      setAttachedImage(null);
      setImageAltInput('');
      setImageError(null);
      setPosted(true);
      onCountChange?.(response.replyCount);
    } catch (caught) {
      if (caught instanceof ApiError) {
        if (caught.status === 409 && caught.code === 'already_replied') {
          setAlreadyReplied(true);
          setFormError(
            'You already replied to this meme. One reply per meme, counselor.'
          );
          return;
        }
        if (caught.status === 401) {
          setNeedsAuth(true);
          setFormError('Sign in to join the reply thread.');
          return;
        }
        if (
          caught.status === 429 &&
          caught.code === 'content_post_rate_limited'
        ) {
          setFormError(CONTENT_POST_LIMIT_MESSAGE);
          return;
        }
        setFormError(caught.message);
        return;
      }
      setFormError('The court could not file that reply. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void submitReply();
  };

  const orderedReplies = [...replies]
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(0, 50);
  const visibleReplies = orderedReplies.slice(0, visibleCount);
  const hiddenReplyCount = orderedReplies.length - visibleReplies.length;
  const nextRevealCount = Math.min(REPLY_REVEAL_STEP, hiddenReplyCount);
  const trimmedLength = text.trim().length;
  const canSubmit =
    trimmedLength >= MIN_REPLY_LENGTH &&
    trimmedLength <= MAX_REPLY_LENGTH &&
    !submitting &&
    !imageBusy;
  const displayCount = Math.max(replyCount, replies.length);
  const replyLabel = `${displayCount} ${
    displayCount === 1 ? 'reply' : 'replies'
  }`;
  const listId = `${id}-reply-list`;
  const showSignIn = !isLoggedIn || needsAuth;
  const previewAlt =
    imageAltInput.trim().length > 0
      ? imageAltInput.trim()
      : (attachedImage?.alt ?? 'Attached reply image preview');

  return (
    <section className="mc-replies" aria-label="Reply thread">
      <header className="mc-replies__head">
        <p className="mc-replies__title">Reply thread</p>
        <span className="mc-replies__total">{replyLabel}</span>
      </header>

      {loadState === 'loading' ? (
        <p className="mc-replies__status" role="status">
          Loading replies&hellip;
        </p>
      ) : loadState === 'error' ? (
        <div className="mc-replies__status" role="status">
          <p className="mc-replies__status-text">
            The thread could not be loaded.
          </p>
          <button
            type="button"
            className="mc-link-btn"
            onClick={() => {
              setLoadState('loading');
              setReloadKey((current) => current + 1);
            }}
          >
            Try again
          </button>
        </div>
      ) : visibleReplies.length === 0 ? (
        <p className="mc-replies__empty">No replies yet. Start the thread.</p>
      ) : (
        <div className="mc-replies__thread">
          <ul id={listId} className="mc-replies__list" role="list">
            {visibleReplies.map((reply) => {
              const imageSrc = exhibitUrl(reply.imageUrl);
              return (
                <li key={reply.id} className="mc-replies__item">
                  <p className="mc-replies__meta">
                    <span className="mc-replies__author">
                      u/{reply.authorName}
                    </span>
                    <time className="mc-replies__time">
                      {formatUtcTime(reply.createdAt)}
                    </time>
                  </p>
                  <p className="mc-replies__text">
                    <MentionText text={reply.text} />
                  </p>
                  {imageSrc !== undefined ? (
                    <img
                      className="mc-replies__image"
                      src={imageSrc}
                      alt={replyImageAlt(reply)}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
          {hiddenReplyCount > 0 ? (
            <button
              type="button"
              className="mc-btn mc-btn--secondary mc-replies__more"
              aria-controls={listId}
              onClick={() => {
                setVisibleCount((current) =>
                  Math.min(orderedReplies.length, current + REPLY_REVEAL_STEP)
                );
              }}
            >
              Show {nextRevealCount} more{' '}
              {nextRevealCount === 1 ? 'reply' : 'replies'}
            </button>
          ) : null}
        </div>
      )}

      {showSignIn ? (
        <div className="mc-replies__signin">
          <p className="mc-replies__signin-text">Sign in to join the thread.</p>
          <button
            type="button"
            className="mc-btn mc-btn--secondary mc-btn--sm"
            onClick={onSignIn}
          >
            Sign in to reply
          </button>
        </div>
      ) : alreadyReplied || posted ? (
        <p className="mc-replies__note" role="status">
          {posted
            ? 'Your reply is in the thread. One reply per meme.'
            : 'You already replied to this meme. One reply per meme, counselor.'}
        </p>
      ) : (
        <form className="mc-replies__form" noValidate onSubmit={handleSubmit}>
          <label className="mc-label mc-replies__label" htmlFor={inputId}>
            Add a reply
          </label>
          <textarea
            id={inputId}
            className="mc-textarea mc-replies__input"
            rows={2}
            maxLength={MAX_REPLY_LENGTH}
            placeholder="Keep it clever, counselor&hellip;"
            value={text}
            disabled={submitting}
            aria-describedby={counterId}
            aria-invalid={formError !== null}
            onChange={(event) => {
              setText(event.target.value);
              setFormError(null);
            }}
          />
          <div className="mc-replies__meta-row">
            <span className="mc-help">
              Text required. One reply per meme. 10 posts and replies combined
              per UTC day.
            </span>
            <span className="mc-replies__count" id={counterId}>
              {text.length}/{MAX_REPLY_LENGTH}
            </span>
          </div>
          <p className="mc-replies__mention-hint">
            Mention a Redditor with u/username.
          </p>

          <div className="mc-replies__image-field">
            <input
              ref={deviceInputRef}
              className="mc-visually-hidden"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={submitting || imageBusy}
              onChange={(event) => {
                void handleDeviceFile(event);
              }}
            />
            <div className="mc-replies__image-row">
              <button
                type="button"
                className="mc-btn mc-btn--secondary mc-btn--sm"
                disabled={submitting || imageBusy}
                aria-busy={imageBusy}
                onClick={() => {
                  deviceInputRef.current?.click();
                }}
              >
                {imageBusy
                  ? 'Uploading image\u2026'
                  : attachedImage !== null
                    ? 'Change image'
                    : 'Attach image'}
              </button>
              {attachedImage !== null ? (
                <button
                  type="button"
                  className="mc-link-btn"
                  disabled={submitting || imageBusy}
                  onClick={removeAttachedImage}
                >
                  Remove image
                </button>
              ) : null}
              <span className="mc-help">
                Optional &middot; PNG/JPEG/WEBP/GIF &middot; up to 20 MB
              </span>
            </div>
            <input
              id={imageAltId}
              className="mc-input mc-replies__image-alt"
              type="text"
              maxLength={120}
              placeholder="Image alt text (optional)"
              value={imageAltInput}
              disabled={submitting || imageBusy}
              onChange={(event) => {
                setImageAltInput(event.target.value);
              }}
            />
            {imageError !== null ? (
              <p
                className="mc-inline-error mc-replies__image-error"
                role="alert"
              >
                {imageError}
              </p>
            ) : null}
            {attachedImage !== null ? (
              <div className="mc-replies__image-preview">
                <img
                  className="mc-replies__image-preview-img"
                  src={attachedImage.url}
                  alt={previewAlt}
                  loading="lazy"
                  decoding="async"
                />
                <span className="mc-replies__image-preview-label">
                  Image attached
                </span>
              </div>
            ) : null}
          </div>

          {formError !== null ? (
            <p className="mc-inline-error mc-replies__error" role="alert">
              {formError}
            </p>
          ) : null}

          <button
            type="submit"
            className="mc-btn mc-btn--gold mc-btn--sm mc-replies__submit"
            disabled={!canSubmit}
            aria-busy={submitting}
          >
            {submitting ? 'Filing reply\u2026' : 'Post reply'}
          </button>
        </form>
      )}
    </section>
  );
};
