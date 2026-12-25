import { useCallback, useEffect, useRef, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, ensureFreshAuthToken, handleFirestoreError } from '../lib/firebase';
import { playCompletionChime } from '../lib/sound';
import { clampNumber, cleanText, LIMITS } from '../lib/validation';
import { formatClock } from '../lib/format';
import { OperationType, type TimerMode, type TimerState, type TimerStatus } from '../lib/types';

interface LocalTimerSnapshot {
  mode: TimerMode;
  status: TimerStatus;
  durationSeconds: number;
  remainingSeconds: number;
  startedAtMs: number;
  endAtMs: number;
  sessionTitle: string;
  projectId: string;
  repayDebt?: boolean;
}

export interface CompletedSessionPayload {
  mode: TimerMode;
  durationSeconds: number;
  startedAtMs: number;
  endedAtMs: number;
  sessionTitle: string;
  projectId: string;
  repayDebt: boolean;
}

interface UseFocusTimerOptions {
  uid: string | null;
  verified: boolean;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
  longBreakMinutes: number;
  soundEnabled: boolean;
  onComplete: (payload: CompletedSessionPayload) => Promise<void>;
}

const STORAGE_KEY_PREFIX = 'taskora_timer_v1_';

function defaultSecondsForMode(
  mode: TimerMode,
  focusMin: number,
  shortMin: number,
  longMin: number,
): number {
  if (mode === 'shortBreak') return clampNumber(shortMin * 60, LIMITS.timerSecMin, LIMITS.timerSecMax);
  if (mode === 'longBreak') return clampNumber(longMin * 60, LIMITS.timerSecMin, LIMITS.timerSecMax);
  return clampNumber(focusMin * 60, LIMITS.timerSecMin, LIMITS.timerSecMax);
}

export function useFocusTimer({
  uid,
  verified,
  defaultFocusMinutes,
  defaultBreakMinutes,
  longBreakMinutes,
  soundEnabled,
  onComplete,
}: UseFocusTimerOptions) {
  const initialDuration = defaultSecondsForMode(
    'focus',
    defaultFocusMinutes,
    defaultBreakMinutes,
    longBreakMinutes,
  );

  const [snapshot, setSnapshot] = useState<LocalTimerSnapshot>({
    mode: 'focus',
    status: 'idle',
    durationSeconds: initialDuration,
    remainingSeconds: initialDuration,
    startedAtMs: 0,
    endAtMs: 0,
    sessionTitle: '',
    projectId: '',
    repayDebt: false,
  });

  const [displaySeconds, setDisplaySeconds] = useState(initialDuration);
  const [hydrated, setHydrated] = useState(false);
  const completingRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const storageKey = uid ? `${STORAGE_KEY_PREFIX}${uid}` : `${STORAGE_KEY_PREFIX}anon`;

  const persistLocal = useCallback(
    (next: LocalTimerSnapshot) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
    },
    [storageKey],
  );

  const persistRemote = useCallback(
    async (next: LocalTimerSnapshot) => {
      if (!uid || !verified || !auth.currentUser) return;
      const path = `timerState/${uid}`;
      const payload = {
        userId: uid,
        mode: next.mode,
        status: next.status,
        durationSeconds: Math.round(clampNumber(next.durationSeconds, LIMITS.timerSecMin, LIMITS.timerSecMax)),
        remainingSeconds: Math.round(clampNumber(next.remainingSeconds, 0, LIMITS.timerSecMax)),
        startedAtMs: Math.max(0, Math.round(next.startedAtMs)),
        endAtMs: Math.max(0, Math.round(next.endAtMs)),
        sessionTitle: cleanText(next.sessionTitle, LIMITS.sessionTitleMax),
        projectId: next.projectId ? cleanText(next.projectId, 128) : '',
        updatedAt: serverTimestamp(),
      };
      try {
        await ensureFreshAuthToken();
        await setDoc(doc(db, 'timerState', uid), payload);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
          try {
            await ensureFreshAuthToken(true);
            await setDoc(doc(db, 'timerState', uid), payload);
            return;
          } catch (retryError) {
            handleFirestoreError(retryError, OperationType.WRITE, path);
          }
        }
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [uid, verified],
  );

  // Hydrate from localStorage immediately, then reconcile with Firestore timerState
  useEffect(() => {
    let active = true;
    completingRef.current = false;

    const loadLocal = (): LocalTimerSnapshot | null => {
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) return null;
        return JSON.parse(raw) as LocalTimerSnapshot;
      } catch {
        return null;
      }
    };

    const local = loadLocal();
    if (local) {
      setSnapshot(local);
      if (local.status === 'running' && local.endAtMs > 0) {
        setDisplaySeconds(Math.max(0, Math.ceil((local.endAtMs - Date.now()) / 1000)));
      } else {
        setDisplaySeconds(local.remainingSeconds);
      }
    } else {
      const secs = defaultSecondsForMode('focus', defaultFocusMinutes, defaultBreakMinutes, longBreakMinutes);
      setSnapshot((prev) => ({
        ...prev,
        mode: 'focus',
        status: 'idle',
        durationSeconds: secs,
        remainingSeconds: secs,
        startedAtMs: 0,
        endAtMs: 0,
      }));
      setDisplaySeconds(secs);
    }

    if (!uid || !verified) {
      setHydrated(true);
      return;
    }

    (async () => {
      try {
        const snap = await getDoc(doc(db, 'timerState', uid));
        if (!active) return;
        if (snap.exists()) {
          const remote = snap.data() as TimerState;
          const merged: LocalTimerSnapshot = {
            mode: remote.mode,
            status: remote.status,
            durationSeconds: remote.durationSeconds,
            remainingSeconds: remote.remainingSeconds,
            startedAtMs: remote.startedAtMs,
            endAtMs: remote.endAtMs,
            sessionTitle: remote.sessionTitle,
            projectId: remote.projectId,
            repayDebt: local?.repayDebt ?? false,
          };
          setSnapshot(merged);
          persistLocal(merged);
          if (merged.status === 'running' && merged.endAtMs > 0) {
            setDisplaySeconds(Math.max(0, Math.ceil((merged.endAtMs - Date.now()) / 1000)));
          } else {
            setDisplaySeconds(merged.remainingSeconds);
          }
        }
      } catch {
        // Non-fatal fallback to localStorage snapshot
      } finally {
        if (active) setHydrated(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [uid, verified, storageKey, persistLocal, defaultFocusMinutes, defaultBreakMinutes, longBreakMinutes]);

  // Keep local state tick driven purely by wall-clock timestamps (no drift, survives tab sleep)
  useEffect(() => {
    if (!hydrated) return;
    if (snapshot.status !== 'running' || snapshot.endAtMs <= 0) {
      setDisplaySeconds(snapshot.remainingSeconds);
      return;
    }

    const tick = () => {
      const rem = Math.max(0, Math.ceil((snapshot.endAtMs - Date.now()) / 1000));
      setDisplaySeconds(rem);

      if (rem === 0 && !completingRef.current) {
        completingRef.current = true;
        if (soundEnabled) playCompletionChime();

        const completed: CompletedSessionPayload = {
          mode: snapshot.mode,
          durationSeconds: snapshot.durationSeconds,
          startedAtMs: snapshot.startedAtMs || snapshot.endAtMs - snapshot.durationSeconds * 1000,
          endedAtMs: Date.now(),
          sessionTitle: snapshot.sessionTitle,
          projectId: snapshot.projectId,
          repayDebt: Boolean(snapshot.repayDebt),
        };

        const resetSecs = defaultSecondsForMode(
          snapshot.mode,
          defaultFocusMinutes,
          defaultBreakMinutes,
          longBreakMinutes,
        );
        const nextIdle: LocalTimerSnapshot = {
          ...snapshot,
          status: 'idle',
          durationSeconds: resetSecs,
          remainingSeconds: resetSecs,
          startedAtMs: 0,
          endAtMs: 0,
          repayDebt: false,
        };
        setSnapshot(nextIdle);
        setDisplaySeconds(resetSecs);
        persistLocal(nextIdle);
        void persistRemote(nextIdle);
        void onCompleteRef.current(completed).finally(() => {
          completingRef.current = false;
        });
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [
    hydrated,
    snapshot,
    soundEnabled,
    defaultFocusMinutes,
    defaultBreakMinutes,
    longBreakMinutes,
    persistLocal,
    persistRemote,
  ]);

  // Reflect live timer in browser tab title
  useEffect(() => {
    if (snapshot.status === 'running') {
      const label =
        snapshot.mode === 'focus'
          ? 'Focus'
          : snapshot.mode === 'shortBreak'
            ? 'Break'
            : 'Long Break';
      document.title = `${formatClock(displaySeconds)} · ${label} — Taskora`;
    } else {
      document.title = 'Taskora — Focus Timer, Time Tracking & Freelancer Earnings';
    }
    return () => {
      document.title = 'Taskora — Focus Timer, Time Tracking & Freelancer Earnings';
    };
  }, [snapshot.status, snapshot.mode, displaySeconds]);

  const start = useCallback(
    async (overrides?: Partial<Pick<LocalTimerSnapshot, 'durationSeconds' | 'mode' | 'sessionTitle' | 'projectId' | 'repayDebt'>>) => {
      const now = Date.now();
      const mode = overrides?.mode ?? snapshot.mode;
      const duration = overrides?.durationSeconds
        ? Math.round(clampNumber(overrides.durationSeconds, LIMITS.timerSecMin, LIMITS.timerSecMax))
        : snapshot.status === 'paused' && !overrides
          ? snapshot.durationSeconds
          : snapshot.remainingSeconds > 0
            ? snapshot.durationSeconds
            : defaultSecondsForMode(mode, defaultFocusMinutes, defaultBreakMinutes, longBreakMinutes);

      const remaining = overrides?.durationSeconds
        ? duration
        : snapshot.status === 'paused'
          ? Math.max(1, snapshot.remainingSeconds)
          : Math.max(1, snapshot.remainingSeconds || duration);

      const next: LocalTimerSnapshot = {
        mode,
        status: 'running',
        durationSeconds: duration,
        remainingSeconds: remaining,
        startedAtMs: snapshot.status === 'paused' && snapshot.startedAtMs > 0 ? snapshot.startedAtMs : now,
        endAtMs: now + remaining * 1000,
        sessionTitle: overrides?.sessionTitle ?? snapshot.sessionTitle,
        projectId: overrides?.projectId ?? snapshot.projectId,
        repayDebt: overrides?.repayDebt ?? snapshot.repayDebt ?? false,
      };
      setSnapshot(next);
      setDisplaySeconds(remaining);
      persistLocal(next);
      await persistRemote(next);
    },
    [snapshot, defaultFocusMinutes, defaultBreakMinutes, longBreakMinutes, persistLocal, persistRemote],
  );

  const pause = useCallback(async () => {
    if (snapshot.status !== 'running') return;
    const rem = Math.max(0, Math.ceil((snapshot.endAtMs - Date.now()) / 1000));
    const next: LocalTimerSnapshot = {
      ...snapshot,
      status: 'paused',
      remainingSeconds: rem,
      endAtMs: 0,
    };
    setSnapshot(next);
    setDisplaySeconds(rem);
    persistLocal(next);
    await persistRemote(next);
  }, [snapshot, persistLocal, persistRemote]);

  const reset = useCallback(
    async (customSeconds?: number) => {
      const secs = customSeconds
        ? Math.round(clampNumber(customSeconds, LIMITS.timerSecMin, LIMITS.timerSecMax))
        : defaultSecondsForMode(snapshot.mode, defaultFocusMinutes, defaultBreakMinutes, longBreakMinutes);
      const next: LocalTimerSnapshot = {
        ...snapshot,
        status: 'idle',
        durationSeconds: secs,
        remainingSeconds: secs,
        startedAtMs: 0,
        endAtMs: 0,
        repayDebt: false,
      };
      setSnapshot(next);
      setDisplaySeconds(secs);
      persistLocal(next);
      await persistRemote(next);
    },
    [snapshot, defaultFocusMinutes, defaultBreakMinutes, longBreakMinutes, persistLocal, persistRemote],
  );

  const switchMode = useCallback(
    async (mode: TimerMode) => {
      const secs = defaultSecondsForMode(mode, defaultFocusMinutes, defaultBreakMinutes, longBreakMinutes);
      const next: LocalTimerSnapshot = {
        ...snapshot,
        mode,
        status: 'idle',
        durationSeconds: secs,
        remainingSeconds: secs,
        startedAtMs: 0,
        endAtMs: 0,
        repayDebt: false,
      };
      setSnapshot(next);
      setDisplaySeconds(secs);
      persistLocal(next);
      await persistRemote(next);
    },
    [snapshot, defaultFocusMinutes, defaultBreakMinutes, longBreakMinutes, persistLocal, persistRemote],
  );

  const setPresetMinutes = useCallback(
    async (minutes: number) => {
      const secs = Math.round(clampNumber(minutes * 60, LIMITS.timerSecMin, LIMITS.timerSecMax));
      const next: LocalTimerSnapshot = {
        ...snapshot,
        status: 'idle',
        durationSeconds: secs,
        remainingSeconds: secs,
        startedAtMs: 0,
        endAtMs: 0,
      };
      setSnapshot(next);
      setDisplaySeconds(secs);
      persistLocal(next);
      await persistRemote(next);
    },
    [snapshot, persistLocal, persistRemote],
  );

  const updateMeta = useCallback(
    (patch: Partial<Pick<LocalTimerSnapshot, 'sessionTitle' | 'projectId' | 'repayDebt'>>) => {
      setSnapshot((prev) => {
        const next = { ...prev, ...patch };
        persistLocal(next);
        return next;
      });
    },
    [persistLocal],
  );

  const elapsedSeconds = Math.max(0, snapshot.durationSeconds - displaySeconds);

  return {
    timer: snapshot,
    displaySeconds,
    elapsedSeconds,
    hydrated,
    start,
    pause,
    reset,
    switchMode,
    setPresetMinutes,
    updateMeta,
  };
}
