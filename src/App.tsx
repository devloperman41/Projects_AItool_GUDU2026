import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { LegalPage } from './components/LegalPages';
import { CheckoutHandoff, PaymentStatusHandoff, type VerifiedPaymentDetails } from './components/PaymentHandoff';
import { AuthView } from './components/AuthView';
import { WorkspaceShell } from './components/WorkspaceShell';
import { OverviewView } from './components/OverviewView';
import { TimerView } from './components/TimerView';
import { ProjectsView } from './components/ProjectsView';
import { HistoryView } from './components/HistoryView';
import { AnalyticsView } from './components/AnalyticsView';
import { BillingView } from './components/BillingView';
import { SettingsView } from './components/SettingsView';
import { Logo } from './components/Logo';
import { useTaskoraData } from './hooks/useTaskoraData';
import { useSubscription } from './hooks/useSubscription';
import { useFocusTimer, type CompletedSessionPayload } from './hooks/useFocusTimer';
import {
  calculateDaysForCustomAmount,
  clampCustomAmount,
  clampDefocusHours,
  type PlanId,
} from './lib/plans';
import type { HandoffTokenState } from './lib/razorpay';
import type { AppView, Project, PublicPage } from './lib/types';

function readInitialRoute(): {
  page: PublicPage;
  plan: PlanId;
  customAmountInr: number;
  defocusHours: number;
  paymentRef?: string;
} {
  const params = new URLSearchParams(window.location.search);
  const paymentParam = (params.get('payment') || '').toLowerCase();
  const planParam = (params.get('plan') || '').toLowerCase();
  const amountParam = Number(params.get('amount') || 59);
  const hoursParam = Number(params.get('hours') || 1);
  const customAmountInr = clampCustomAmount(amountParam);
  const defocusHours = clampDefocusHours(hoursParam);
  const paymentRef = params.get('ref') || params.get('payment_id') || undefined;
  const plan: PlanId =
    planParam === 'starter' ||
    planParam === 'extend15' ||
    planParam === 'extend30' ||
    planParam === 'tier59' ||
    planParam === 'tier69' ||
    planParam === 'custom' ||
    planParam === 'defocus'
      ? planParam
      : 'pro';

  if (paymentParam === 'success') return { page: 'payment-success', plan, customAmountInr, defocusHours, paymentRef };
  if (paymentParam === 'pending') return { page: 'payment-pending', plan, customAmountInr, defocusHours, paymentRef };
  if (paymentParam === 'failed' || paymentParam === 'cancelled') {
    return { page: 'payment-failed', plan, customAmountInr, defocusHours, paymentRef };
  }

  const hash = window.location.hash.replace('#', '').toLowerCase();
  if (
    hash === 'terms' ||
    hash === 'privacy' ||
    hash === 'refunds' ||
    hash === 'delivery' ||
    hash === 'contact' ||
    hash === 'auth' ||
    hash === 'checkout' ||
    hash === 'payment-success' ||
    hash === 'payment-pending' ||
    hash === 'payment-failed'
  ) {
    return { page: hash, plan, customAmountInr, defocusHours, paymentRef };
  }
  return { page: 'landing', plan, customAmountInr, defocusHours, paymentRef };
}

function TaskoraRouter() {
  const {
    user,
    profile,
    authReady,
    profileLoading,
    signOut,
    updateSettings,
    adjustFocusDebt,
    setFocusDebtExact,
  } = useAuth();

  const initialRoute = readInitialRoute();
  const [publicPage, setPublicPage] = useState<PublicPage>(initialRoute.page);
  const [selectedPlan, setSelectedPlan] = useState<PlanId>(initialRoute.plan);
  const [customAmountInr, setCustomAmountInr] = useState<number>(initialRoute.customAmountInr);
  const [defocusHours, setDefocusHours] = useState<number>(initialRoute.defocusHours);
  const [handoffState, setHandoffState] = useState<HandoffTokenState | null>(null);
  const [paymentRef, setPaymentRef] = useState<string | undefined>(initialRoute.paymentRef);
  const [authInitialMode, setAuthInitialMode] = useState<'signin' | 'signup'>('signin');
  const [activeView, setActiveView] = useState<AppView>('overview');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('taskora_sound') !== 'off';
    } catch {
      return true;
    }
  });
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  }, []);

  const navigatePublic = useCallback((page: PublicPage) => {
    setPublicPage(page);
    if (page === 'landing') {
      window.history.replaceState(null, '', window.location.pathname);
    } else {
      window.history.replaceState(null, '', `#${page}`);
    }
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onHash = () => {
      const next = readInitialRoute();
      setPublicPage(next.page);
      setSelectedPlan(next.plan);
      setCustomAmountInr(next.customAmountInr);
      setDefocusHours(next.defocusHours);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const verifiedUid = user && user.emailVerified ? user.uid : null;
  const {
    projects,
    entries,
    loading: dataLoading,
    createProject,
    updateProject,
    deleteProject,
    createTimeEntry,
    updateTimeEntry,
    deleteTimeEntry,
  } = useTaskoraData(verifiedUid, Boolean(user?.emailVerified));

  const {
    subscription,
    loading: subscriptionLoading,
    isActive: planActive,
    daysRemaining,
    recordVerifiedPayment,
  } = useSubscription(verifiedUid, Boolean(user?.emailVerified));

  const handleTimerComplete = useCallback(
    async (completed: CompletedSessionPayload) => {
      if (!profile) return;
      const proj = projects.find((p) => p.id === completed.projectId);
      const isBreak = completed.mode !== 'focus';
      const durationMin = Math.round(completed.durationSeconds / 60);
      const repayMinutes = !isBreak && completed.repayDebt ? Math.min(profile.focusDebtMinutes, durationMin) : 0;

      await createTimeEntry({
        projectId: proj ? proj.id : '',
        projectName: proj ? proj.name : '',
        title:
          completed.sessionTitle.trim() ||
          (completed.mode === 'focus'
            ? 'Focus session'
            : completed.mode === 'shortBreak'
              ? 'Short break'
              : 'Long break'),
        mode: isBreak ? 'break' : 'focus',
        startedAtMs: completed.startedAtMs,
        endedAtMs: completed.endedAtMs,
        durationSeconds: completed.durationSeconds,
        billable: isBreak ? false : proj ? proj.billable : true,
        hourlyRate: isBreak ? 0 : proj ? proj.hourlyRate : profile.defaultHourlyRate,
        currency: profile.currency,
        notes: repayMinutes > 0 ? `Repaid ${repayMinutes}m of Focus Debt.` : '',
        debtDeltaMinutes: repayMinutes > 0 ? -repayMinutes : 0,
      });

      if (repayMinutes > 0) {
        await adjustFocusDebt(-repayMinutes, true);
        showToast(`Session saved · repaid ${repayMinutes}m of Focus Debt`);
      } else {
        showToast(isBreak ? 'Break complete and logged' : 'Focus session complete and logged');
      }
    },
    [profile, projects, createTimeEntry, adjustFocusDebt, showToast],
  );

  const {
    timer,
    displaySeconds,
    elapsedSeconds,
    start,
    pause,
    reset,
    switchMode,
    setPresetMinutes,
    updateMeta,
  } = useFocusTimer({
    uid: verifiedUid,
    verified: Boolean(user?.emailVerified),
    defaultFocusMinutes: profile?.defaultFocusMinutes ?? 25,
    defaultBreakMinutes: profile?.defaultBreakMinutes ?? 5,
    longBreakMinutes: profile?.longBreakMinutes ?? 15,
    soundEnabled,
    onComplete: handleTimerComplete,
  });

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('taskora_sound', next ? 'on' : 'off');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleStopEarly = async (action: 'log' | 'debt' | 'discard') => {
    if (!profile) return;
    if (action === 'discard') {
      await reset();
      showToast('Timer discarded');
      return;
    }

    const completedSeconds = Math.max(60, elapsedSeconds);
    const remainingDebtMinutes =
      action === 'debt' && timer.mode === 'focus' ? Math.max(1, Math.ceil(displaySeconds / 60)) : 0;
    const proj = projects.find((p) => p.id === timer.projectId);
    const isBreak = timer.mode !== 'focus';
    const endedAtMs = Date.now();
    const startedAtMs = timer.startedAtMs || endedAtMs - completedSeconds * 1000;

    await createTimeEntry({
      projectId: proj ? proj.id : '',
      projectName: proj ? proj.name : '',
      title: timer.sessionTitle.trim() || (isBreak ? 'Break (ended early)' : 'Focus session (ended early)'),
      mode: isBreak ? 'break' : 'focus',
      startedAtMs,
      endedAtMs,
      durationSeconds: completedSeconds,
      billable: isBreak ? false : proj ? proj.billable : true,
      hourlyRate: isBreak ? 0 : proj ? proj.hourlyRate : profile.defaultHourlyRate,
      currency: profile.currency,
      notes: remainingDebtMinutes > 0 ? `Ended early · +${remainingDebtMinutes}m Focus Debt` : 'Ended early',
      debtDeltaMinutes: remainingDebtMinutes,
    });

    if (remainingDebtMinutes > 0) {
      await adjustFocusDebt(remainingDebtMinutes, false);
      showToast(`Logged elapsed time · +${remainingDebtMinutes}m added to Focus Debt`);
    } else {
      showToast('Elapsed time logged to history');
    }

    await reset();
  };

  const handleStartDebtRepay = async (minutes: number) => {
    await start({
      mode: 'focus',
      durationSeconds: minutes * 60,
      sessionTitle: 'Focus Debt repayment',
      repayDebt: true,
    });
    setActiveView('timer');
  };

  const handleStartProjectTimer = async (project: Project) => {
    await start({
      mode: 'focus',
      durationSeconds: (profile?.defaultFocusMinutes ?? 25) * 60,
      sessionTitle: project.name,
      projectId: project.id,
      repayDebt: false,
    });
    setActiveView('timer');
  };

  const handleOpenAuth = (mode: 'signin' | 'signup' = 'signin') => {
    setAuthInitialMode(mode);
    navigatePublic('auth');
  };

  const handleSelectPlan = (planId: PlanId, nextCustomAmount?: number, nextDefocusHours?: number) => {
    setSelectedPlan(planId);
    if (typeof nextCustomAmount === 'number') {
      setCustomAmountInr(clampCustomAmount(nextCustomAmount));
    }
    if (typeof nextDefocusHours === 'number') {
      setDefocusHours(clampDefocusHours(nextDefocusHours));
    }
    setHandoffState(null);
    setPaymentRef(undefined);
    navigatePublic('checkout');
  };

  const handleChangePlan = (planId: PlanId, nextCustomAmount?: number, nextDefocusHours?: number) => {
    setSelectedPlan(planId);
    if (typeof nextCustomAmount === 'number') {
      setCustomAmountInr(clampCustomAmount(nextCustomAmount));
    }
    if (typeof nextDefocusHours === 'number') {
      setDefocusHours(clampDefocusHours(nextDefocusHours));
    }
  };

  const handlePaymentResult = useCallback(
    (
      status: 'payment-success' | 'payment-pending' | 'payment-failed',
      planId: PlanId,
      ref?: string,
      details?: VerifiedPaymentDetails,
    ) => {
      if (details?.amountInr && planId === 'custom') {
        setCustomAmountInr(clampCustomAmount(details.amountInr));
      }
      if (details?.hoursAdded && planId === 'defocus') {
        setDefocusHours(clampDefocusHours(details.hoursAdded));
      }
      if (details?.handoff) {
        setHandoffState(details.handoff);
      }
      if (
        status === 'payment-success' &&
        planId !== 'defocus' &&
        verifiedUid &&
        details?.paymentId &&
        details?.orderId
      ) {
        const fallbackAmount =
          planId === 'extend15'
            ? 29
            : planId === 'tier59'
              ? 59
              : planId === 'tier69'
                ? 69
                : planId === 'pro'
                  ? 99
                  : planId === 'custom'
                    ? customAmountInr
                    : 50;
        const resolvedAmt = details.amountInr ?? fallbackAmount;
        const fallbackDays =
          planId === 'extend15'
            ? 15
            : planId === 'tier59'
              ? 35
              : planId === 'tier69'
                ? 41
                : planId === 'custom'
                  ? calculateDaysForCustomAmount(resolvedAmt)
                  : 30;
        void recordVerifiedPayment({
          planId,
          paymentId: details.paymentId,
          orderId: details.orderId,
          amountInr: resolvedAmt,
          daysAdded: details.daysAdded ?? fallbackDays,
        });
      }
      setSelectedPlan(planId);
      setPaymentRef(ref);
      setPublicPage(status);
      const query = new URLSearchParams();
      query.set(
        'payment',
        status === 'payment-success' ? 'success' : status === 'payment-pending' ? 'pending' : 'failed',
      );
      query.set('plan', planId);
      if (planId === 'custom') {
        query.set('amount', String(details?.amountInr ?? customAmountInr));
      }
      if (planId === 'defocus') {
        query.set('hours', String(details?.hoursAdded ?? defocusHours));
      }
      if (ref) query.set('ref', ref);
      window.history.replaceState(null, '', `${window.location.pathname}?${query.toString()}#${status}`);
      window.scrollTo({ top: 0 });
    },
    [verifiedUid, customAmountInr, defocusHours, recordVerifiedPayment],
  );

  // Pre-payment handoff screen
  if (publicPage === 'checkout') {
    return (
      <CheckoutHandoff
        planId={selectedPlan}
        customAmountInr={customAmountInr}
        defocusHours={defocusHours}
        initialName={profile?.displayName || user?.displayName || ''}
        initialEmail={profile?.email || user?.email || ''}
        paidUntilMs={subscription?.paidUntilMs}
        onChangePlan={handleChangePlan}
        onNavigate={navigatePublic}
        onPaymentResult={handlePaymentResult}
        onOpenWorkspace={() => {
          if (user && user.emailVerified && profile) {
            navigatePublic('landing');
          } else {
            handleOpenAuth('signup');
          }
        }}
      />
    );
  }

  // Post-payment handoff status screens
  if (
    publicPage === 'payment-success' ||
    publicPage === 'payment-pending' ||
    publicPage === 'payment-failed'
  ) {
    return (
      <PaymentStatusHandoff
        status={publicPage}
        planId={selectedPlan}
        customAmountInr={customAmountInr}
        defocusHours={defocusHours}
        paymentRef={paymentRef}
        paidUntilMs={subscription?.paidUntilMs}
        handoff={handoffState}
        onHandoffUpdate={setHandoffState}
        onStatusChange={(next) => setPublicPage(next)}
        onNavigate={navigatePublic}
        onExtendPlan={handleSelectPlan}
        onOpenWorkspace={() => {
          if (user && user.emailVerified && profile) {
            navigatePublic('landing');
          } else {
            handleOpenAuth('signin');
          }
        }}
      />
    );
  }

  // Explicit legal, delivery & contact pages always accessible
  if (
    publicPage === 'terms' ||
    publicPage === 'privacy' ||
    publicPage === 'refunds' ||
    publicPage === 'delivery' ||
    publicPage === 'contact'
  ) {
    return (
      <LegalPage
        page={publicPage}
        onNavigate={navigatePublic}
        onOpenAuth={() => {
          if (user && user.emailVerified && profile) {
            navigatePublic('landing');
          } else {
            handleOpenAuth('signin');
          }
        }}
      />
    );
  }

  // Waiting for Firebase Auth initial state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F8FA] flex flex-col items-center justify-center gap-4">
        <Logo size="md" />
        <p className="text-xs text-[#6E7485]">Loading workspace…</p>
      </div>
    );
  }

  // Signed-in but unverified email/password user → verification gate
  if (user && !user.emailVerified) {
    return (
      <AuthView
        initialMode="signin"
        onBack={() => navigatePublic('landing')}
        onNavigate={navigatePublic}
      />
    );
  }

  // Signed-out user (landing vs auth)
  if (!user) {
    if (publicPage === 'auth') {
      return (
        <AuthView
          initialMode={authInitialMode}
          onBack={() => navigatePublic('landing')}
          onNavigate={navigatePublic}
        />
      );
    }
    return (
      <LandingPage
        onOpenAuth={handleOpenAuth}
        onNavigate={navigatePublic}
        onSelectPlan={handleSelectPlan}
        isAuthenticated={false}
      />
    );
  }

  // Loading user profile document after auth
  if (profileLoading || !profile) {
    return (
      <div className="min-h-screen bg-[#F8F8FA] flex flex-col items-center justify-center gap-4">
        <Logo size="md" />
        <p className="text-xs text-[#6E7485]">Syncing your Taskora profile…</p>
      </div>
    );
  }

  return (
    <>
      <WorkspaceShell
        activeView={activeView}
        onSelectView={setActiveView}
        onNavigatePublic={navigatePublic}
        profile={profile}
        timerStatus={timer.status}
        timerDisplaySeconds={displaySeconds}
        planActive={planActive}
        daysRemaining={daysRemaining}
        onSignOut={() => {
          void signOut();
          navigatePublic('landing');
        }}
      >
        {activeView === 'overview' && (
          <OverviewView
            profile={profile}
            projects={projects}
            entries={entries}
            subscription={subscription}
            planActive={planActive}
            daysRemaining={daysRemaining}
            loading={dataLoading}
            onSelectView={setActiveView}
            onSelectPlan={handleSelectPlan}
            onStartDebtRepay={handleStartDebtRepay}
            onAdjustDebt={adjustFocusDebt}
          />
        )}

        {activeView === 'timer' && (
          <TimerView
            profile={profile}
            projects={projects}
            timer={timer}
            displaySeconds={displaySeconds}
            elapsedSeconds={elapsedSeconds}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            onStart={start}
            onPause={pause}
            onReset={reset}
            onSwitchMode={switchMode}
            onPresetMinutes={setPresetMinutes}
            onUpdateMeta={updateMeta}
            onStopEarly={handleStopEarly}
          />
        )}

        {activeView === 'projects' && (
          <ProjectsView
            profile={profile}
            projects={projects}
            entries={entries}
            onCreate={createProject}
            onUpdate={updateProject}
            onDelete={deleteProject}
            onStartProjectTimer={handleStartProjectTimer}
          />
        )}

        {activeView === 'history' && (
          <HistoryView
            profile={profile}
            projects={projects}
            entries={entries}
            onCreateEntry={createTimeEntry}
            onUpdateEntry={updateTimeEntry}
            onDeleteEntry={deleteTimeEntry}
          />
        )}

        {activeView === 'analytics' && (
          <AnalyticsView
            profile={profile}
            projects={projects}
            entries={entries}
          />
        )}

        {activeView === 'billing' && (
          <BillingView
            subscription={subscription}
            loading={subscriptionLoading}
            isActive={planActive}
            daysRemaining={daysRemaining}
            onSelectPlan={handleSelectPlan}
            onNavigatePublic={navigatePublic}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            profile={profile}
            projects={projects}
            entries={entries}
            subscription={subscription}
            planActive={planActive}
            daysRemaining={daysRemaining}
            onSaveSettings={updateSettings}
            onResetDebt={() => setFocusDebtExact(0)}
            onSelectPlan={handleSelectPlan}
            onNavigatePublic={navigatePublic}
            onSignOut={() => {
              void signOut();
              navigatePublic('landing');
            }}
          />
        )}
      </WorkspaceShell>

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 text-xs font-medium text-white bg-[#14161D] rounded-lg shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <TaskoraRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
