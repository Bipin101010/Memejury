import './ComposerBar.css';

export type ComposerStatus = 'open' | 'sealed' | 'record' | 'signin';

export type ComposerBarProps = {
  status: ComposerStatus;
  onOpen: () => void;
};

const STATUS_LABEL: Record<ComposerStatus, string> = {
  open: 'Open',
  sealed: 'Sealed',
  record: 'On record',
  signin: 'Sign in',
};

export const ComposerBar = ({ status, onOpen }: ComposerBarProps) => {
  return (
    <button
      type="button"
      className={`mc-composer mc-composer--${status}`}
      aria-haspopup="dialog"
      aria-label="Post a meme for today's case"
      data-testid="composer-bar"
      onClick={onOpen}
    >
      <span className="mc-composer__avatar" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          focusable="false"
        >
          <rect x="3.5" y="5.5" width="17" height="13" rx="3" />
          <circle cx="9" cy="10" r="1.6" />
          <path d="M4.5 16.2 9 12.4l3.1 2.5 2.5-2 4.9 3.6" />
        </svg>
      </span>
      <span className="mc-composer__copy">
        <span className="mc-composer__label">
          Post a meme for today&apos;s case&hellip;
        </span>
        <span className="mc-composer__hint">
          {status === 'signin'
            ? 'Sign in to join the docket.'
            : status === 'record'
              ? 'Your entry is with the jury.'
              : status === 'sealed'
                ? 'The record is sealed until the verdict.'
                : 'Text, device upload, Reddit link, or post import.'}
        </span>
      </span>
      <span className={`mc-composer__status mc-composer__status--${status}`}>
        {STATUS_LABEL[status]}
      </span>
      <span className="mc-composer__chevron" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          focusable="false"
        >
          <path d="m9 6 6 6-6 6" />
        </svg>
      </span>
    </button>
  );
};