import './ui.css';
import type { ToastKind, ToastMessage } from '../hooks/useCourt';

export type ToastProps = {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
};

const MAX_VISIBLE = 3;

const KIND_LABEL: Record<ToastKind, string> = {
  info: 'Notice',
  success: 'Success',
  error: 'Error',
};

const ToastGlyph = ({ kind }: { kind: ToastKind }) => {
  if (kind === 'success') {
    return (
      <svg
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <circle cx="10" cy="10" r="7.5" />
        <path d="M6.2 10.3l2.5 2.5 5.1-5.4" />
      </svg>
    );
  }

  if (kind === 'error') {
    return (
      <svg
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <circle cx="10" cy="10" r="7.5" />
        <path d="M10 6v4.6" />
        <circle cx="10" cy="14" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="10" cy="10" r="7.5" />
      <path d="M10 9.2v4.8" />
      <circle cx="10" cy="6.2" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
};

export const Toast = ({ toasts, onDismiss }: ToastProps) => {
  const visible = toasts.slice(-MAX_VISIBLE);

  return (
    <div
      className="mc-toast-stack"
      role="status"
      aria-live="polite"
      aria-relevant="additions"
    >
      {visible.map((toast) => (
        <div key={toast.id} className={`mc-toast mc-toast--${toast.kind}`}>
          <span className="mc-toast__icon" aria-hidden="true">
            <ToastGlyph kind={toast.kind} />
          </span>
          <p className="mc-toast__text">
            <span className="mc-visually-hidden">
              {KIND_LABEL[toast.kind]}:{' '}
            </span>
            {toast.text}
          </p>
          <button
            type="button"
            className="mc-toast__close"
            aria-label={`Dismiss ${KIND_LABEL[toast.kind].toLowerCase()}: ${toast.text}`}
            onClick={() => onDismiss(toast.id)}
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M5.5 5.5l9 9" />
              <path d="M14.5 5.5l-9 9" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
};