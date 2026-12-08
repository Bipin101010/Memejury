import './splash.css';

import { requestExpandedMode } from '@devvit/web/client';
import {
  StrictMode,
  useCallback,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createRoot } from 'react-dom/client';

const FALLBACK_MESSAGE =
  'Expanded mode needs the Reddit app. Open this post on Reddit to enter the courtroom.';

export const Splash = () => {
  const [status, setStatus] = useState<string | null>(null);

  const handleEnter = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>) => {
      try {
        requestExpandedMode(event.nativeEvent, 'game', { title: 'MEMEJURY' });
        setStatus(null);
      } catch {
        setStatus(FALLBACK_MESSAGE);
      }
    },
    []
  );

  return (
    <main className="mj-splash">
      <div className="mj-splash__card">
        <div className="mj-splash__mark" aria-hidden="true">
          MJ
        </div>
        <p className="mj-splash__eyebrow">The Honorable Court of Memes</p>
        <h1 className="mj-splash__title">
          <span className="mj-splash__brand">MEMEJURY</span>
          <span className="mj-splash__tagline">
            {' '}
            — Every meme deserves a verdict.
          </span>
        </h1>
        <p className="mj-splash__lede">
          Daily meme competition. Submit, judge, and face the verdict.
        </p>
        <button
          type="button"
          className="mj-splash__cta"
          onClick={handleEnter}
          aria-describedby="mj-splash-status"
        >
          Enter Courtroom
        </button>
        <p
          id="mj-splash-status"
          className="mj-splash__status"
          role="status"
          aria-live="polite"
        >
          {status}
        </p>
      </div>
    </main>
  );
};

const rootElement = document.getElementById('root');
if (rootElement !== null) {
  createRoot(rootElement).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
}
