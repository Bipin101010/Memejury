import './index.css';
import './app.css';

import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { showLoginPrompt } from '@devvit/web/client';

import type {
  CertificateRecord,
  Phase,
  Reaction,
  SubmitImageInput,
} from '../shared/types';
import { CaptionEditor } from './components/CaptionEditor';
import { ComposerBar, type ComposerStatus } from './components/ComposerBar';
import { HomeBanners } from './components/HomeBanners';
import { MobileNav } from './components/MobileNav';
import {
  CertificateModal,
  type CertificateData,
} from './components/CertificateModal';
import { ComfortPanel, type ComfortPreferences } from './components/ComfortPanel';
import { CourtClock } from './components/CourtClock';
import { ErrorState, LoadingState } from './components/EmptyState';
import { HallOfFameModal } from './components/HallOfFameModal';
import { Header, type CourtScreen } from './components/Header';
import { HowItWorks } from './components/HowItWorks';
import { Leaderboard } from './components/Leaderboard';
import { LiveTopTen } from './components/LiveTopTen';
import { ProfilePanel } from './components/ProfilePanel';
import { LastVerdictCard } from './components/LastVerdictCard';
import { Toast } from './components/Toast';
import { TourOverlay } from './components/TourOverlay';
import { VerdictCeremony } from './components/VerdictCeremony';
import { VotingGallery } from './components/VotingGallery';
import { YourVotesCard } from './components/YourVotesCard';
import { useCourt } from './hooks/useCourt';
import { usePreferences } from './hooks/usePreferences';
import { useAmbient, useSound } from './hooks/useSound';

function readLocalSession(): 'day' | 'night' {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 18 ? 'day' : 'night';
}

function readInitialScreen(): CourtScreen {
  try {
    const value = new URLSearchParams(window.location.search).get('screen');
    if (
      value === 'court' ||
      value === 'gallery' ||
      value === 'leaders' ||
      value === 'you' ||
      value === 'top10' ||
      value === 'votes' ||
      value === 'previous'
    ) {
      return value;
    }
  } catch {
    return 'court';
  }
  return 'court';
}

function hallOfFameStorageKey(
  verdict: { sessionId?: string; dateKey: string },
  fallbackSessionId?: string
): string {
  const sessionId = verdict.sessionId ?? fallbackSessionId ?? verdict.dateKey;
  return 'memecourt:hall-of-fame:v1:' + sessionId;
}

function hasSeenHallOfFame(key: string): boolean {
  try {
    return window.sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function rememberHallOfFame(key: string): void {
  try {
    window.sessionStorage.setItem(key, '1');
  } catch {
    // Session storage can be unavailable inside the Reddit iframe.
  }
}

export const App = () => {
  const court = useCourt();
  const { prefs, setPrefs } = usePreferences();
  const sound = useSound(prefs.sound === 'gentle', prefs.volume);
  const ambient = useAmbient(prefs.music === 'ambient', prefs.volume);

  const {
    init,
    caseView,
    gallery,
    previousVerdict,
    player,
    history,
    certificates,
    leaderboard,
    leaderboardBoard,
    error,
    now,
    session,
    sessionPhase,
    countdownMs,
    countdownLabel,
    isLoggedIn,
    toasts,
    pushToast,
    dismissToast,
    refresh,
    refreshGallery,
    refreshLeaderboard,
    refreshProfile,
    refreshCertificates,
    setLeaderboardBoard,
    submit,
    removeSubmission,
    vote,
    report,
    share,
    subscribe,
    track,
    clearError,
  } = court;

  const playSound = sound.play;
  const unlockSound = sound.unlock;
  const startAmbient = ambient.start;
  const stopAmbient = ambient.stop;

  const [localSession, setLocalSession] = useState(readLocalSession);
  const [screen, setScreen] = useState<CourtScreen>(readInitialScreen);
  const [comfortOpen, setComfortOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [verdictOpen, setVerdictOpen] = useState(false);
  const [certificateOpen, setCertificateOpen] = useState(false);
  const [selectedCertificate, setSelectedCertificate] =
    useState<CertificateRecord | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [hallOfFameOpen, setHallOfFameOpen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLocalSession(readLocalSession());
    }, 60_000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!composerOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setComposerOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [composerOpen]);

  const youLoadedRef = useRef(false);
  const galleryLoadingRef = useRef(false);
  const leaderboardLoadingRef = useRef(false);
  const pendingTapRef = useRef(false);
  const hallOfFameShownRef = useRef(false);

  useEffect(() => {
    if (prefs.music === 'ambient') {
      startAmbient();
    } else {
      stopAmbient();
    }
  }, [prefs.music, startAmbient, stopAmbient]);

  useEffect(() => {
    if (pendingTapRef.current && prefs.sound === 'gentle') {
      pendingTapRef.current = false;
      playSound('tap');
    }
  }, [prefs.sound, playSound]);

  useEffect(() => {
    if (screen !== 'court' && screen !== 'gallery') {
      return;
    }
    if (gallery !== null) {
      galleryLoadingRef.current = false;
      return;
    }
    if (galleryLoadingRef.current) {
      return;
    }
    galleryLoadingRef.current = true;
    void refreshGallery().finally(() => {
      galleryLoadingRef.current = false;
    });
  }, [gallery, refreshGallery, screen]);

  useEffect(() => {
    if (screen !== 'leaders') {
      return;
    }
    if (leaderboard !== null) {
      leaderboardLoadingRef.current = false;
      return;
    }
    if (leaderboardLoadingRef.current) {
      return;
    }
    leaderboardLoadingRef.current = true;
    void refreshLeaderboard().finally(() => {
      leaderboardLoadingRef.current = false;
    });
  }, [leaderboard, refreshLeaderboard, screen]);

  useEffect(() => {
    if (screen !== 'you') {
      youLoadedRef.current = false;
      return;
    }
    if (youLoadedRef.current) {
      return;
    }
    youLoadedRef.current = true;
    if (leaderboardBoard !== 'all') {
      setLeaderboardBoard('all');
    } else {
      void refreshLeaderboard('all');
    }
    void refreshProfile();
    if (isLoggedIn) {
      void refreshCertificates();
    }
  }, [
    isLoggedIn,
    leaderboardBoard,
    refreshCertificates,
    refreshLeaderboard,
    refreshProfile,
    screen,
    setLeaderboardBoard,
  ]);

  useEffect(() => {
    if (init === null || caseView === null) {
      return;
    }
    const verdict = caseView.previous?.verdict;
    if (verdict === undefined || verdict === null) {
      return;
    }
    if (hallOfFameShownRef.current) {
      return;
    }
    const key = hallOfFameStorageKey(verdict, caseView.sessionId);
    if (hasSeenHallOfFame(key)) {
      hallOfFameShownRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      if (hallOfFameShownRef.current) {
        return;
      }
      rememberHallOfFame(key);
      hallOfFameShownRef.current = true;
      setHallOfFameOpen(true);
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [caseView, init]);

  const handlePrefsChange = useCallback(
    (next: ComfortPreferences) => {
      const enablingSound =
        prefs.sound === 'off' && next.sound === 'gentle';
      const enablingMusic =
        prefs.music === 'off' && next.music === 'ambient';

      setPrefs(next);

      if (enablingSound) {
        unlockSound();
        pendingTapRef.current = true;
      }
      if (enablingMusic) {
        unlockSound();
        startAmbient();
      }
    },
    [prefs.music, prefs.sound, setPrefs, startAmbient, unlockSound]
  );

  const handleSignIn = useCallback(() => {
    try {
      showLoginPrompt();
    } catch {
      pushToast('Sign in is unavailable right now. Please try again.', 'error');
    }
  }, [pushToast]);

  const handleScreen = useCallback((next: CourtScreen) => {
    setScreen(next);
  }, []);

  const closeHallOfFame = useCallback(() => {
    setHallOfFameOpen(false);
  }, []);

  const enterCourtFromHall = useCallback(() => {
    setHallOfFameOpen(false);
    setScreen('court');
  }, []);

  const openTour = useCallback(() => {
    setTourOpen(true);
  }, []);

  const closeTourAndCourt = useCallback(() => {
    setTourOpen(false);
    setScreen('court');
  }, []);

  const startTourFromHow = useCallback(() => {
    setHowOpen(false);
    setTourOpen(true);
    track('tour_started');
  }, [track]);

  const handleSubmit = useCallback(
    async (
      text: string,
      image?: SubmitImageInput,
      imageAlt?: string
    ): Promise<boolean> => {
      const ok = await submit(text, image, imageAlt);
      if (ok) {
        playSound('chime');
      }
      return ok;
    },
    [playSound, submit]
  );

  const handleComposerSubmit = useCallback(
    async (
      text: string,
      image?: SubmitImageInput,
      imageAlt?: string
    ): Promise<boolean> => {
      const ok = await handleSubmit(text, image, imageAlt);
      if (ok) {
        setComposerOpen(false);
      }
      return ok;
    },
    [handleSubmit]
  );

  const handleVote = useCallback(
    async (captionId: string, reaction: Reaction = 'W'): Promise<boolean> => {
      const ok = await vote(captionId, reaction);
      if (ok) {
        playSound('vote');
      }
      return ok;
    },
    [playSound, vote]
  );

  const handleGavel = useCallback(() => {
    playSound('gavel');
  }, [playSound]);

  const handleShare = useCallback(
    (kind: 'result' | 'verdict') => {
      track('share_clicked');
      playSound('chime');
      void share(kind, 'external');
    },
    [playSound, share, track]
  );

  const handleShareBadge = useCallback(() => {
    track('share_clicked');
    playSound('chime');
    void share('badge', 'external');
  }, [playSound, share, track]);

  const handleShareMeme = useCallback(
    (captionId: string, channel: 'reddit' | 'external') => {
      track('share_clicked');
      playSound('chime');
      void share('meme', channel, { captionId });
    },
    [playSound, share, track]
  );

  const openCertificate = useCallback(
    (certificate: CertificateRecord) => {
      setSelectedCertificate(certificate);
      setCertificateOpen(true);
      playSound('tap');
    },
    [playSound]
  );

  const handleViewPreviousCertificate = useCallback(async () => {
    const sessionId = previousVerdict?.sessionId;
    if (sessionId === undefined || sessionId === '') {
      pushToast(
        'No certificate on file for this session yet. One is created when a session result is published.',
        'info'
      );
      return;
    }

    const findSessionCertificate = (
      records: CertificateRecord[]
    ): CertificateRecord | undefined =>
      records.find((item) => item.sessionId === sessionId);

    const loaded = findSessionCertificate(certificates);
    if (loaded !== undefined) {
      openCertificate(loaded);
      return;
    }

    const fetched = await refreshCertificates();
    if (fetched === null) {
      return;
    }
    const target = findSessionCertificate(fetched);
    if (target !== undefined) {
      openCertificate(target);
      return;
    }
    pushToast(
      'No certificate on file for this session yet. One is created when a session result is published.',
      'info'
    );
  }, [
    certificates,
    openCertificate,
    previousVerdict?.sessionId,
    pushToast,
    refreshCertificates,
  ]);

  const handleSubscribe = useCallback(() => {
    track('subscribe_clicked');
    playSound('chime');
    void subscribe();
  }, [playSound, subscribe, track]);

  const handleOpenCeremony = useCallback(() => {
    if (previousVerdict !== null) {
      setVerdictOpen(true);
      track('verdict_viewed');
      playSound('verdict');
      return;
    }
    setTourOpen(true);
    pushToast('No verdict on the record yet. Try the practice docket.', 'info');
  }, [playSound, previousVerdict, pushToast, track]);

  const certificateData = useMemo<CertificateData | null>(() => {
    if (selectedCertificate === null) {
      return null;
    }
    const base: CertificateData = {
      username: player?.username ?? init?.username ?? '',
      title: selectedCertificate.title,
      levelTitle: selectedCertificate.levelTitle,
      caption: selectedCertificate.caption,
      caseTitle: selectedCertificate.caseTitle,
      dateKey: selectedCertificate.dateKey,
      rank: selectedCertificate.rank,
      wins: selectedCertificate.wins,
      losses: selectedCertificate.losses,
      netScore: selectedCertificate.netScore,
      isChampion: selectedCertificate.isChampion,
    };
    if (selectedCertificate.imageUrl === undefined) {
      return base;
    }
    return { ...base, imageUrl: selectedCertificate.imageUrl };
  }, [init?.username, player?.username, selectedCertificate]);

  const headerNode = (
    <Header
      screen={screen}
      session={localSession}
      {...(init?.subredditName !== undefined
        ? { subredditName: init.subredditName }
        : {})}
      username={player?.username ?? init?.username ?? ''}
      isLoggedIn={isLoggedIn}
      onScreen={handleScreen}
      onComfort={() => {
        setComfortOpen(true);
      }}
      onHow={() => {
        setHowOpen(true);
      }}
      onSignIn={handleSignIn}
    />
  );

  const appScrollLocked =
    composerOpen ||
    comfortOpen ||
    howOpen ||
    tourOpen ||
    verdictOpen ||
    certificateOpen ||
    hallOfFameOpen;
  const appClassName = `mc-app mc-app--${localSession}${
    appScrollLocked ? ' mc-app--locked' : ''
  }`;

  if (init === null || caseView === null) {
    return (
      <div
        className={appClassName}
        data-mood={prefs.mood}
        data-motion={prefs.motion}
      >
        <div className="mc-app__grain" aria-hidden="true" />
        <div className="mc-spotlight" aria-hidden="true" />
        <div className="mc-shell">
          {headerNode}
          <main className="mc-main">
            {error !== null ? (
              <ErrorState
                message={error}
                onRetry={() => {
                  void refresh();
                }}
              />
            ) : (
              <LoadingState full />
            )}
          </main>
        </div>
        <Toast toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }


  const editorPhase: Phase = caseView.canPost
    ? 'submission'
    : caseView.canVote
      ? 'voting'
      : 'final';
  const clockSession = session;
  const clockPhase: Phase = sessionPhase === 'open' ? 'voting' : 'final';
  const composerStatus: ComposerStatus = !isLoggedIn
    ? 'signin'
    : caseView.submission
      ? 'record'
      : caseView.canPost
        ? 'open'
        : 'sealed';
  const previousCaseTitle = caseView.previous?.case.title;
  const rank =
    leaderboard !== null && leaderboard.board === 'all'
      ? leaderboard.you?.rank ?? null
      : null;
  const community =
    init.subredditName !== undefined && init.subredditName.length > 0
      ? `r/${init.subredditName}`
      : 'this community';

  const votingGallery = (
    <VotingGallery
      caseDef={caseView.case}
      phase={caseView.canVote ? 'voting' : 'final'}
      gallery={gallery}
      isLoggedIn={isLoggedIn}
      onReact={handleVote}
      onReport={report}
      onShareMeme={handleShareMeme}
      onSignIn={handleSignIn}
      onGoSubmit={() => {
        setScreen('court');
      }}
    />
  );

  const lastVerdictCard = (
    <LastVerdictCard
      verdict={previousVerdict}
      {...(previousCaseTitle !== undefined
        ? { caseTitle: previousCaseTitle }
        : {})}
      player={player}
      isLoggedIn={isLoggedIn}
      countdownMs={countdownMs}
      countdownLabel={countdownLabel}
      onOpenCeremony={handleOpenCeremony}
      onShare={() => {
        handleShare('verdict');
      }}
      onViewCertificate={handleViewPreviousCertificate}
      onSignIn={handleSignIn}
    />
  );

  const courtScreen = (
    <div className="mc-screen-wrap">
      <div className="mc-screen mc-screen--home">
        <div className="mc-hero-grid">
          <div className="mc-col mc-col--home">
            <HomeBanners
              caseDef={caseView.case}
              sessionPhase={sessionPhase}
              submissionCount={caseView.submissionCount}
              totalVotes={caseView.totalVotes}
            />
            <ComposerBar
              status={composerStatus}
              onOpen={() => {
                setComposerOpen(true);
              }}
            />
            {votingGallery}
          </div>

          <aside className="mc-side-stack" aria-label="Court docket">
            <CourtClock
              compact
              session={clockSession}
              phase={clockPhase}
              now={now}
              countdownMs={countdownMs}
              countdownLabel={countdownLabel}
            />
            <LiveTopTen
              gallery={gallery}
              phase={caseView.canVote ? 'voting' : 'final'}
              isLoggedIn={isLoggedIn}
            />
            <YourVotesCard gallery={gallery} isLoggedIn={isLoggedIn} />
            {lastVerdictCard}
          </aside>
        </div>
      </div>
    </div>
  );

  const galleryScreen = (
    <div className="mc-screen-wrap">
      <div className="mc-screen">
        <div className="mc-hero-grid">
          <div className="mc-col">{votingGallery}</div>
          <aside className="mc-side-stack" aria-label="Court docket">
            <CourtClock
              compact
              session={clockSession}
              phase={clockPhase}
              now={now}
              countdownMs={countdownMs}
              countdownLabel={countdownLabel}
            />
            <LiveTopTen
              gallery={gallery}
              phase={caseView.canVote ? 'voting' : 'final'}
              isLoggedIn={isLoggedIn}
            />
            <YourVotesCard gallery={gallery} isLoggedIn={isLoggedIn} />
            {lastVerdictCard}
          </aside>
        </div>
      </div>
    </div>
  );

  const leadersScreen = (
    <div className="mc-screen-wrap">
      <div className="mc-screen">
        <Leaderboard
          board={leaderboardBoard}
          data={leaderboard}
          player={player}
          isLoggedIn={isLoggedIn}
          onChangeBoard={setLeaderboardBoard}
          onRefresh={() => {
            void refreshLeaderboard();
          }}
          onSignIn={handleSignIn}
        />
      </div>
    </div>
  );

  const youScreen = (
    <div className="mc-screen-wrap">
      <div className="mc-screen">
        <ProfilePanel
          player={player}
          history={history}
          certificates={certificates}
          aura={player?.aura ?? 0}
          isLoggedIn={isLoggedIn}
          rank={rank}
          onSignIn={handleSignIn}
          onRefresh={() => {
            void refreshProfile();
            void refreshCertificates();
          }}
          onViewCertificate={openCertificate}
          onShareMeme={handleShareMeme}
        />
      </div>
    </div>
  );

  const topTenScreen = (
    <div className="mc-screen-wrap">
      <div className="mc-screen mc-screen--panel">
        <LiveTopTen
          gallery={gallery}
          phase={caseView.canVote ? 'voting' : 'final'}
          isLoggedIn={isLoggedIn}
        />
      </div>
    </div>
  );

  const votesScreen = (
    <div className="mc-screen-wrap">
      <div className="mc-screen mc-screen--panel">
        <YourVotesCard gallery={gallery} isLoggedIn={isLoggedIn} />
      </div>
    </div>
  );

  const previousScreen = (
    <div className="mc-screen-wrap">
      <div className="mc-screen mc-screen--panel">
        <CourtClock
          compact
          session={clockSession}
          phase={clockPhase}
          now={now}
          countdownMs={countdownMs}
          countdownLabel={countdownLabel}
        />
        {lastVerdictCard}
      </div>
    </div>
  );

  return (
    <div
      className={appClassName}
      data-mood={prefs.mood}
      data-motion={prefs.motion}
    >
      <div className="mc-app__grain" aria-hidden="true" />
      <div className="mc-spotlight" aria-hidden="true" />
      <div className="mc-shell">
        {headerNode}
        {screen !== 'previous' ? (
          <div className="mc-top-clock" data-testid="top-clock">
            <CourtClock
              compact
              session={clockSession}
              phase={clockPhase}
              now={now}
              countdownMs={countdownMs}
              countdownLabel={countdownLabel}
            />
          </div>
        ) : null}
        <main className="mc-main">
          {error !== null ? (
            <div className="mc-error-banner" role="status" aria-live="polite">
              <p className="mc-error-banner__text">{error}</p>
              <div className="mc-error-banner__actions">
                <button
                  type="button"
                  className="mc-btn mc-btn--sm mc-btn--secondary"
                  onClick={() => {
                    void refresh();
                  }}
                >
                  Retry
                </button>
                <button
                  type="button"
                  className="mc-btn mc-btn--sm mc-btn--ghost"
                  onClick={clearError}
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : null}

          {screen === 'court' ? courtScreen : null}
          {screen === 'gallery' ? galleryScreen : null}
          {screen === 'leaders' ? leadersScreen : null}
          {screen === 'you' ? youScreen : null}
          {screen === 'top10' ? topTenScreen : null}
          {screen === 'votes' ? votesScreen : null}
          {screen === 'previous' ? previousScreen : null}
        </main>

        <footer className="mc-footer">
          <div className="mc-footer__brand">
            <span>MEMEJURY â€” Every meme deserves a verdict.</span>
            <span>The Honorable Court of {community}</span>
          </div>
          <div className="mc-footer__links">
            <button
              type="button"
              className="mc-link-btn"
              onClick={() => {
                setHowOpen(true);
              }}
            >
              How it works
            </button>
            <button type="button" className="mc-link-btn" onClick={openTour}>
              Practice docket
            </button>
          </div>
        </footer>
      </div>

      <MobileNav screen={screen} onScreen={handleScreen} />

      {composerOpen ? (
        <div className="mc-modal mc-composer-modal" data-testid="composer-modal">
          <div
            className="mc-modal__backdrop"
            aria-hidden="true"
            onClick={() => {
              setComposerOpen(false);
            }}
          />
          <div
            className="mc-modal__panel"
            role="dialog"
            aria-modal="true"
            aria-label="Post a meme for today's case"
          >
            <button
              type="button"
              className="mc-modal__close"
              aria-label="Close composer"
              onClick={() => {
                setComposerOpen(false);
              }}
            >
              <span aria-hidden="true">&times;</span>
            </button>
            <div className="mc-modal__body">
              <CaptionEditor
                caseDef={caseView.case}
                dateKey={caseView.timeline.dateKey}
                phase={editorPhase}
                submission={caseView.submission ?? null}
                isLoggedIn={isLoggedIn}
                onSubmit={handleComposerSubmit}
                onDelete={removeSubmission}
                onSignIn={handleSignIn}
                onOpenGallery={() => {
                  setComposerOpen(false);
                  setScreen('gallery');
                }}
              />
            </div>
          </div>
        </div>
      ) : null}

      <ComfortPanel
        open={comfortOpen}
        prefs={prefs}
        onChange={handlePrefsChange}
        onClose={() => {
          setComfortOpen(false);
        }}
      />
      <HowItWorks
        open={howOpen}
        onClose={() => {
          setHowOpen(false);
        }}
        onStartTour={startTourFromHow}
        isLoggedIn={isLoggedIn}
        onSignIn={handleSignIn}
      />
      <TourOverlay
        open={tourOpen}
        onClose={() => {
          setTourOpen(false);
        }}
        onGoSubmit={closeTourAndCourt}
        onTrack={track}
      />
      <VerdictCeremony
        open={verdictOpen}
        verdict={previousVerdict}
        {...(previousCaseTitle !== undefined
          ? { caseTitle: previousCaseTitle }
          : {})}
        isLoggedIn={isLoggedIn}
        player={player}
        countdownMs={countdownMs}
        countdownLabel={countdownLabel}
        onClose={() => {
          setVerdictOpen(false);
        }}
        onShare={() => {
          handleShare('verdict');
        }}
        onShareBadge={handleShareBadge}
        onSignIn={handleSignIn}
        onSubscribe={handleSubscribe}
        onGavel={handleGavel}
        onViewCertificate={handleViewPreviousCertificate}
      />
      <CertificateModal
        open={certificateOpen}
        data={certificateData}
        onClose={() => {
          setCertificateOpen(false);
        }}
      />
      <HallOfFameModal
        open={hallOfFameOpen}
        verdict={previousVerdict}
        {...(previousCaseTitle !== undefined
          ? { caseTitle: previousCaseTitle }
          : {})}
        username={init.username}
        onClose={closeHallOfFame}
        onEnterCourt={enterCourtFromHall}
      />
      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

const rootElement = document.getElementById('root');
if (rootElement !== null) {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}



