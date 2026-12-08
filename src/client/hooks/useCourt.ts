import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { showShareSheet } from '@devvit/web/client';
import {
  ApiError,
  castVote,
  deleteCaption,
  getCase,
  getCertificates,
  getGallery,
  getInit,
  getLeaderboard,
  getProfile,
  reportCaption,
  shareResult,
  submitCaption,
  subscribe as subscribeToSubreddit,
  trackFunnel,
  type ShareKind,
  type ShareOptions,
} from '../api';
import {
  currentSession,
  getSessionTimeline,
  nextSessionId,
} from '../../shared/phases';
import type {
  CaseView,
  CertificateRecord,
  FunnelEvent,
  InitResponse,
  LeaderboardResponse,
  Phase,
  PlayerView,
  SessionPhase,
  PublicCaption,
  Reaction,
  SubmitImageInput,
  VerdictView,
} from '../../shared/types';
import type {
  GalleryResponse,
  ProfileHistoryEntry,
  SubmitCaptionRequest,
} from '../../shared/api';

export type CourtSession = 'day' | 'night';
export type ToastKind = 'info' | 'success' | 'error';
export type ToastMessage = { id: number; text: string; kind: ToastKind };
export type LeaderboardBoard = 'daily' | 'weekly' | 'all';

export type UseCourt = {
  init: InitResponse | null;
  caseView: CaseView | null;
  gallery: GalleryResponse | null;
  verdict: VerdictView | null;
  previousVerdict: VerdictView | null;
  player: PlayerView | null;
  history: ProfileHistoryEntry[];
  certificates: CertificateRecord[];
  leaderboard: LeaderboardResponse | null;
  leaderboardBoard: LeaderboardBoard;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  now: number;
  session: CourtSession;
  phase: Phase;
  sessionPhase: SessionPhase;
  countdownMs: number;
  countdownLabel: string;
  targetAt: number;
  isLoggedIn: boolean;
  toasts: ToastMessage[];
  pushToast: (text: string, kind?: ToastKind) => void;
  dismissToast: (id: number) => void;
  refresh: () => Promise<void>;
  refreshGallery: () => Promise<void>;
  refreshLeaderboard: (board?: LeaderboardBoard) => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshCertificates: () => Promise<CertificateRecord[] | null>;
  setLeaderboardBoard: (board: LeaderboardBoard) => void;
  submit: (
    text: string,
    image?: SubmitImageInput,
    imageAlt?: string
  ) => Promise<boolean>;
  removeSubmission: () => Promise<void>;
  vote: (captionId: string, reaction?: Reaction) => Promise<boolean>;
  report: (captionId: string, reason: string) => Promise<boolean>;
  share: (
    kind: ShareKind,
    channel?: 'reddit' | 'external',
    options?: { captionId?: string; sessionId?: string }
  ) => Promise<void>;
  subscribe: () => Promise<void>;
  track: (event: FunnelEvent) => void;
  clearError: () => void;
};

const TOAST_DURATION_MS = 4500;
const POLL_INTERVAL_MS = 8000;
const COUNTDOWN_REFRESH_THRESHOLD_MS = 1000;

function messageFromError(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return 'Something went wrong in the court. Please try again.';
}

function phaseForCase(caseView: CaseView, now: number): SessionPhase {
  const closesAt = caseView.closesAt ?? caseView.timeline.submissionsCloseAt;
  const resultAt = caseView.resultAt ?? caseView.timeline.verdictAt;
  if (now < closesAt) {
    return 'open';
  }
  if (now < resultAt) {
    return 'sealed';
  }
  return 'final';
}

function liveTargetAt(now: number): number {
  const live = currentSession(now);
  if (live.timeline.phase === 'open') {
    return live.timeline.closesAt;
  }
  if (live.timeline.phase === 'sealed') {
    return live.timeline.resultAt;
  }
  return getSessionTimeline(nextSessionId(live.sessionId), now).opensAt;
}

function targetForCase(
  caseView: CaseView,
  phase: SessionPhase,
  now: number
): number {
  const timeline = caseView.timeline;
  if (phase === 'open') {
    return caseView.closesAt ?? timeline.submissionsCloseAt;
  }
  if (phase === 'sealed') {
    return caseView.resultAt ?? timeline.verdictAt;
  }
  return liveTargetAt(now);
}

function labelForPhase(phase: SessionPhase): string {
  if (phase === 'open') {
    return 'Posting + W/L close in';
  }
  if (phase === 'sealed') {
    return 'Verdict in';
  }
  return 'Next session opens in';
}

function buildShareText(
  caseView: CaseView | null,
  player: PlayerView | null
): string {
  const title =
    caseView?.case.title ?? caseView?.previous?.case.title ?? 'Daily Court';
  const previousVerdict: VerdictView | null = caseView?.previous?.verdict ?? null;
  const champion = previousVerdict?.champion;
  const fallback = player !== null ? `${player.username} — My caption` : 'My caption';
  const outcome =
    champion !== undefined
      ? `${champion.text} — ${champion.authorName}`
      : caseView?.submission?.text ?? fallback;
  return `⚖️ MEMEJURY — ${title}\n${outcome}\nEvery meme deserves a verdict.`;
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === 'undefined') {
    return false;
  }
  if (typeof navigator.clipboard?.writeText !== 'function') {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function useCourt(): UseCourt {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [caseView, setCaseView] = useState<CaseView | null>(null);
  const [gallery, setGallery] = useState<GalleryResponse | null>(null);
  const [player, setPlayer] = useState<PlayerView | null>(null);
  const [history, setHistory] = useState<ProfileHistoryEntry[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(
    null
  );
  const [board, setBoard] = useState<LeaderboardBoard>('daily');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const caseViewRef = useRef<CaseView | null>(null);
  const galleryRef = useRef<GalleryResponse | null>(null);
  const initRef = useRef<InitResponse | null>(null);
  const boardRef = useRef<LeaderboardBoard>('daily');
  const serverOffsetRef = useRef(0);
  const previousPhaseRef = useRef<Phase | null>(null);
  const lastCountdownTargetRef = useRef<number | null>(null);
  const lastSessionRefreshRef = useRef(0);
  const trackedBootstrapRef = useRef(false);
  const toastIdRef = useRef(0);
  const toastTimersRef = useRef(
    new Map<number, ReturnType<typeof setTimeout>>()
  );

  const dismissToast = useCallback((id: number): void => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback(
    (text: string, kind: ToastKind = 'info'): void => {
      const id = toastIdRef.current + 1;
      toastIdRef.current = id;
      setToasts((current) => [...current, { id, text, kind }]);
      const timer = setTimeout(() => {
        dismissToast(id);
      }, TOAST_DURATION_MS);
      toastTimersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const refreshGallery = useCallback(async (): Promise<void> => {
    const sessionId = caseViewRef.current?.sessionId;
    if (sessionId === undefined) {
      return;
    }
    try {
      const response = await getGallery({ session: sessionId });
      galleryRef.current = response;
      setGallery(response);
    } catch {
      // Gallery polling is read-only and must never interrupt play.
    }
  }, []);

  const refreshLeaderboard = useCallback(
    async (selected?: LeaderboardBoard): Promise<void> => {
      const target = selected ?? boardRef.current;
      try {
        const response = await getLeaderboard(target);
        setLeaderboard(response);
      } catch (caught) {
        pushToast(messageFromError(caught), 'error');
      }
    },
    [pushToast]
  );

  const refreshProfile = useCallback(async (): Promise<void> => {
    try {
      const response = await getProfile();
      setPlayer(response.player);
      setHistory(response.history);
    } catch (caught) {
      pushToast(messageFromError(caught), 'error');
    }
  }, [pushToast]);

  const loadCertificates = useCallback(
    async (options?: {
      silent?: boolean;
    }): Promise<CertificateRecord[] | null> => {
      try {
        const response = await getCertificates();
        setCertificates(response.certificates);
        return response.certificates;
      } catch (caught) {
        if (options?.silent !== true) {
          pushToast(messageFromError(caught), 'error');
        }
        return null;
      }
    },
    [pushToast]
  );

  const refreshCertificates = useCallback(
    (): Promise<CertificateRecord[] | null> => loadCertificates(),
    [loadCertificates]
  );

  const refresh = useCallback(async (): Promise<void> => {
    setRefreshing(true);
    try {
      const response = await getCase();
      serverOffsetRef.current = response.serverNow - Date.now();
      setNow(Date.now() + serverOffsetRef.current);
      caseViewRef.current = response;
      setCaseView(response);
      setPlayer(response.player ?? null);
      setError(null);
      if (
        initRef.current !== null &&
        initRef.current.userId !== undefined &&
        initRef.current.userId !== ''
      ) {
        void loadCertificates({ silent: true });
      }
      await refreshGallery();
    } catch (caught) {
      pushToast(messageFromError(caught), 'error');
    } finally {
      setRefreshing(false);
    }
  }, [loadCertificates, pushToast, refreshGallery]);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async (): Promise<void> => {
      try {
        const [initResponse, caseResponse] = await Promise.all([
          getInit(),
          getCase(),
        ]);
        if (cancelled) {
          return;
        }

        initRef.current = initResponse;
        setInit(initResponse);
        caseViewRef.current = caseResponse;
        setCaseView(caseResponse);
        setPlayer(caseResponse.player ?? null);
        serverOffsetRef.current = caseResponse.serverNow - Date.now();
        setNow(Date.now() + serverOffsetRef.current);
        setError(null);
        setLoading(false);

        if (initResponse.userId !== undefined && initResponse.userId !== '') {
          void loadCertificates({ silent: true });
        }

        if (!trackedBootstrapRef.current) {
          trackedBootstrapRef.current = true;
          trackFunnel('app_ready');
          trackFunnel('case_viewed');
        }

        try {
          const galleryResponse =
            caseResponse.sessionId !== undefined
              ? await getGallery({ session: caseResponse.sessionId })
              : await getGallery({ date: caseResponse.timeline.dateKey });
          if (cancelled) {
            return;
          }
          galleryRef.current = galleryResponse;
          setGallery(galleryResponse);
        } catch {
          // The court stays playable if the gallery read fails.
        }
      } catch (caught) {
        if (cancelled) {
          return;
        }
        setLoading(false);
        setError(messageFromError(caught));
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadCertificates]);

  useEffect(() => {
    const tick = (): void => {
      setNow(Date.now() + serverOffsetRef.current);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => {
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const resync = (): void => {
      if (document.hidden) {
        return;
      }
      setNow(Date.now() + serverOffsetRef.current);
      void refresh();
    };
    document.addEventListener('visibilitychange', resync);
    window.addEventListener('focus', resync);
    return () => {
      document.removeEventListener('visibilitychange', resync);
      window.removeEventListener('focus', resync);
    };
  }, [refresh]);

  const liveSession = currentSession(now);
  const caseMatchesLive =
    caseView !== null && caseView.sessionId === liveSession.sessionId;
  const sessionPhase: SessionPhase =
    caseView === null
      ? liveSession.timeline.phase
      : caseMatchesLive
        ? phaseForCase(caseView, now)
        : liveSession.timeline.phase;
  const phase: Phase =
    caseView === null
      ? 'submission'
      : sessionPhase === 'open'
        ? 'voting'
        : 'final';
  const session: CourtSession = caseMatchesLive
    ? caseView?.session ?? liveSession.session
    : liveSession.session;
  const targetAt =
    caseView === null || !caseMatchesLive
      ? liveTargetAt(now)
      : targetForCase(caseView, sessionPhase, now);
  const countdownMs = Math.max(0, targetAt - now);
  const countdownLabel =
    caseView === null ? 'Opening the court' : labelForPhase(sessionPhase);
  const verdict: VerdictView | null = caseView?.verdict ?? null;
  const previousVerdict: VerdictView | null =
    caseView?.previous?.verdict ?? null;
  const isLoggedIn =
    init !== null && init.userId !== undefined && init.userId !== '';


  useEffect(() => {
    if (caseView === null) {
      return;
    }
    if (caseView.sessionId === liveSession.sessionId) {
      return;
    }
    const stamp = Date.now();
    if (stamp - lastSessionRefreshRef.current < 5000) {
      return;
    }
    lastSessionRefreshRef.current = stamp;
    void refresh();
  }, [caseView, liveSession.sessionId, refresh]);

  useEffect(() => {
    if (caseView === null) {
      return;
    }
    const previous = previousPhaseRef.current;
    if (previous === null) {
      previousPhaseRef.current = phase;
      return;
    }
    if (previous !== phase) {
      previousPhaseRef.current = phase;
      void refresh();
    }
  }, [caseView, phase, refresh]);

  useEffect(() => {
    if (targetAt <= 0 || countdownMs > COUNTDOWN_REFRESH_THRESHOLD_MS) {
      return;
    }
    if (lastCountdownTargetRef.current === targetAt) {
      return;
    }
    lastCountdownTargetRef.current = targetAt;
    void refresh();
  }, [countdownMs, targetAt, refresh]);

  useEffect(() => {
    if (caseView?.canVote !== true) {
      return;
    }

    let interval: ReturnType<typeof setInterval> | null = null;

    const stop = (): void => {
      if (interval !== null) {
        clearInterval(interval);
        interval = null;
      }
    };

    const start = (): void => {
      if (interval !== null) {
        return;
      }
      interval = setInterval(() => {
        void refreshGallery();
      }, POLL_INTERVAL_MS);
    };

    const onVisibilityChange = (): void => {
      if (document.hidden) {
        stop();
        return;
      }
      void refreshGallery();
      start();
    };

    if (!document.hidden) {
      start();
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stop();
    };
  }, [caseView?.canVote, refreshGallery]);

  const setLeaderboardBoard = useCallback(
    (nextBoard: LeaderboardBoard): void => {
      boardRef.current = nextBoard;
      setBoard(nextBoard);
      void refreshLeaderboard(nextBoard);
    },
    [refreshLeaderboard]
  );

  const submit = useCallback(
    async (
      text: string,
      image?: SubmitImageInput,
      imageAlt?: string
    ): Promise<boolean> => {
      const body: SubmitCaptionRequest = { text };
      if (image !== undefined) {
        body.image = image;
      }
      if (imageAlt !== undefined) {
        body.imageAlt = imageAlt;
      }
      try {
        await submitCaption(body);
        pushToast('Your meme is on the record.', 'success');
        await refresh();
        await refreshGallery();
        return true;
      } catch (caught) {
        pushToast(messageFromError(caught), 'error');
        return false;
      }
    },
    [pushToast, refresh, refreshGallery]
  );

  const removeSubmission = useCallback(async (): Promise<void> => {
    try {
      await deleteCaption();
      pushToast('Your meme was withdrawn.', 'success');
      await refresh();
      await refreshGallery();
    } catch (caught) {
      pushToast(messageFromError(caught), 'error');
    }
  }, [pushToast, refresh, refreshGallery]);

  const vote = useCallback(
    async (captionId: string, reaction: Reaction = 'W'): Promise<boolean> => {
      const currentCase = caseViewRef.current;
      if (currentCase === null) {
        pushToast('The case is still loading. Please try again.', 'error');
        return false;
      }
      const previousGallery = galleryRef.current;
      const previousReaction = previousGallery?.captions.find(
        (caption) => caption.id === captionId
      )?.viewerReaction;
      try {
        const response = await castVote(
          currentCase.case.id,
          captionId,
          reaction
        );
        const lossesMap = response.losses ?? {};
        const nextReaction = response.reaction ?? undefined;
        const currentGallery = galleryRef.current;
        if (currentGallery !== null) {
          const nextGallery: GalleryResponse = {
            ...currentGallery,
            tallies: response.tallies,
            losses: lossesMap,
            totalVotes: response.totalVotes,
            captions: currentGallery.captions.map((caption) => {
              const wins =
                response.tallies[caption.id] ??
                caption.wins ??
                caption.votes ??
                0;
              const losses = lossesMap[caption.id] ?? caption.losses ?? 0;
              const nextCaption: PublicCaption = {
                ...caption,
                wins,
                losses,
                netScore: wins - losses,
                votes: wins,
              };
              if (caption.id === captionId) {
                if (nextReaction === undefined) {
                  delete nextCaption.viewerReaction;
                } else {
                  nextCaption.viewerReaction = nextReaction;
                }
              }
              return nextCaption;
            }),
          };
          galleryRef.current = nextGallery;
          setGallery(nextGallery);
        }

        const nextCase: CaseView = {
          ...currentCase,
          tallies: response.tallies,
          losses: lossesMap,
          totalVotes: response.totalVotes,
        };
        caseViewRef.current = nextCase;
        setCaseView(nextCase);

        if (response.player !== undefined) {
          setPlayer(response.player);
        }

        const toastText =
          nextReaction === undefined
            ? previousReaction === 'W'
              ? 'W removed'
              : previousReaction === 'L'
                ? 'L removed'
                : 'Reaction removed'
            : previousReaction === undefined
              ? nextReaction === 'W'
                ? 'W recorded'
                : 'L recorded'
              : nextReaction === 'W'
                ? 'Switched to W'
                : 'Switched to L';
        pushToast(toastText, 'success');
        return true;
      } catch (caught) {
        pushToast(messageFromError(caught), 'error');
        return false;
      }
    },
    [pushToast]
  );

  const report = useCallback(
    async (captionId: string, reason: string): Promise<boolean> => {
      try {
        const response = await reportCaption(captionId, reason);
        pushToast('Report filed. The mods will review it.', 'success');
        if (response.hidden) {
          await refreshGallery();
        }
        return true;
      } catch (caught) {
        pushToast(messageFromError(caught), 'error');
        return false;
      }
    },
    [pushToast, refreshGallery]
  );

  const share = useCallback(
    async (
      kind: ShareKind,
      channel: 'reddit' | 'external' = 'external',
      options?: { captionId?: string; sessionId?: string }
    ): Promise<void> => {
      const body: ShareOptions = { kind };
      if (options?.captionId !== undefined) {
        body.captionId = options.captionId;
      }
      if (options?.sessionId !== undefined) {
        body.sessionId = options.sessionId;
      }

      const shareFallback = async (): Promise<void> => {
        const text = buildShareText(caseViewRef.current, player);
        try {
          await showShareSheet({ title: 'MEMEJURY', text });
          return;
        } catch {
          // Fall through to the clipboard.
        }
        const copied = await copyToClipboard(text);
        if (!copied) {
          pushToast(
            'Could not share automatically. Your result is ready to copy.',
            'error'
          );
        }
      };

      if (channel === 'external') {
        try {
          const response = await shareResult({ ...body, channel: 'external' });
          const text = response.text ?? buildShareText(caseViewRef.current, player);
          await showShareSheet({ title: 'MEMEJURY', text });
          return;
        } catch {
          await shareFallback();
          return;
        }
      }

      try {
        await shareResult(body);
        pushToast('Posted to the Reddit case thread.', 'success');
        return;
      } catch {
        // Fall through to the native sheet, then the clipboard.
      }

      try {
        const response = await shareResult({ ...body, channel: 'external' });
        const text = response.text ?? buildShareText(caseViewRef.current, player);
        await showShareSheet({ title: 'MEMEJURY', text });
        return;
      } catch {
        // Fall through to the clipboard.
      }

      await shareFallback();
    },
    [player, pushToast]
  );

  const subscribe = useCallback(async (): Promise<void> => {
    try {
      await subscribeToSubreddit();
      const subredditName = initRef.current?.subredditName;
      pushToast(
        subredditName !== undefined && subredditName.length > 0
          ? `You joined r/${subredditName}.`
          : 'You joined the subreddit.',
        'success'
      );
    } catch (caught) {
      pushToast(messageFromError(caught), 'error');
    }
  }, [pushToast]);

  const track = useCallback((event: FunnelEvent): void => {
    trackFunnel(event);
  }, []);

  const clearError = useCallback((): void => {
    setError(null);
  }, []);

  return useMemo<UseCourt>(
    () => ({
      init,
      caseView,
      gallery,
      verdict,
      previousVerdict,
      player,
      history,
      certificates,
      leaderboard,
      leaderboardBoard: board,
      loading,
      refreshing,
      error,
      now,
      session,
      phase,
      sessionPhase,
      countdownMs,
      countdownLabel,
      targetAt,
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
    }),
    [
      init,
      caseView,
      gallery,
      verdict,
      previousVerdict,
      player,
      history,
      certificates,
      leaderboard,
      board,
      loading,
      refreshing,
      error,
      now,
      session,
      phase,
      sessionPhase,
      countdownMs,
      countdownLabel,
      targetAt,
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
    ]
  );
}