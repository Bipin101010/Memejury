import { useId } from 'react';
import './ShareBadge.css';

export type ShareBadgeProps = {
  onExternal: () => void;
  isLoggedIn: boolean;
  onSignIn: () => void;
  disabled?: boolean;
};

function ShareIcon() {
  return (
    <svg
      className="mc-share-badge__icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 15V4m0 0L8.5 7.5M12 4l3.5 3.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const ShareBadge = ({
  onExternal,
  isLoggedIn,
  onSignIn,
  disabled = false,
}: ShareBadgeProps) => {
  const rawId = useId();
  const titleId = `mc-share-badge-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <section className="mc-share-badge" aria-labelledby={titleId}>
      <div className="mc-share-badge__head">
        <span className="mc-share-badge__mark" aria-hidden="true">
          <ShareIcon />
        </span>
        <div className="mc-share-badge__head-text">
          <p className="mc-kicker mc-share-badge__kicker">Title badge</p>
          <h2 className="mc-share-badge__title" id={titleId}>
            Share your MEMEJURY title badge
          </h2>
        </div>
      </div>

      <p className="mc-share-badge__hint">
        Your rank title, aura, W count, and case are included.
      </p>

      {!isLoggedIn ? (
        <div className="mc-share-badge__signin">
          <p className="mc-share-badge__signin-text">
            Sign in to keep this badge on your record.
          </p>
          <button
            type="button"
            className="mc-btn mc-btn--secondary mc-btn--sm"
            onClick={onSignIn}
          >
            Sign in to share
          </button>
        </div>
      ) : (
        <>
          <div className="mc-share-badge__actions">
            <button
              type="button"
              className="mc-btn mc-btn--secondary mc-btn--sm"
              disabled={disabled}
              onClick={onExternal}
            >
              <ShareIcon />
              Share to other apps
            </button>
          </div>
          {disabled ? (
            <p className="mc-share-badge__note" role="status">
              Your badge appears once the court records your result.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
};