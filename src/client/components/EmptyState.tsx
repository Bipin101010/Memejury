import './ui.css';

export type EmptyStateProps = {
  icon?: string;
  eyebrow?: string;
  title: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
};

export type LoadingStateProps = {
  label?: string;
  full?: boolean;
};

export type ErrorStateProps = {
  message: string;
  onRetry?: () => void;
};

export const EmptyState = ({
  icon = '\u2696\uFE0F',
  eyebrow,
  title,
  text,
  actionLabel,
  onAction,
}: EmptyStateProps) => {
  const showEyebrow = eyebrow !== undefined && eyebrow.length > 0;
  const showAction = actionLabel !== undefined && onAction !== undefined;

  return (
    <div className="mc-empty">
      <span className="mc-empty__icon" aria-hidden="true">
        {icon}
      </span>
      {showEyebrow ? <p className="mc-empty__eyebrow">{eyebrow}</p> : null}
      <h2 className="mc-empty__title">{title}</h2>
      <p className="mc-empty__text">{text}</p>
      {showAction ? (
        <button
          type="button"
          className="mc-empty__action"
          onClick={onAction}
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
};

export const LoadingState = ({
  label = 'Opening the courtroom\u2026',
  full = false,
}: LoadingStateProps) => (
  <div
    className={`mc-loading${full ? ' mc-loading--full' : ''}`}
    role="status"
    aria-live="polite"
  >
    <span className="mc-loading__spinner" aria-hidden="true" />
    <p className="mc-loading__label">{label}</p>
  </div>
);

export const ErrorState = ({ message, onRetry }: ErrorStateProps) => (
  <div className="mc-error" role="alert">
    <p className="mc-error__title">The court is briefly adjourned.</p>
    <p className="mc-error__text">{message}</p>
    {onRetry !== undefined ? (
      <button
        type="button"
        className="mc-error__retry"
        onClick={onRetry}
      >
        Retry
      </button>
    ) : null}
  </div>
);