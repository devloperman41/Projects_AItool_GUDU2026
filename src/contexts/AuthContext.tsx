import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile as firebaseUpdateAuthProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, ensureFreshAuthToken, googleProvider, handleFirestoreError } from '../lib/firebase';
import { clampNumber, cleanText, isValidCurrencyCode, LIMITS } from '../lib/validation';
import { OperationType, type CurrencyCode, type UserProfile } from '../lib/types';

export interface ProfileSettingsInput {
  displayName: string;
  currency: CurrencyCode;
  dailyFocusGoalMinutes: number;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
  longBreakMinutes: number;
  defaultHourlyRate: number;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  profileLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  signOut: () => Promise<void>;
  updateSettings: (input: ProfileSettingsInput) => Promise<void>;
  adjustFocusDebt: (deltaMinutes: number, countAsRepaid?: boolean) => Promise<void>;
  setFocusDebtExact: (nextDebtMinutes: number) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function makeDefaultProfile(user: User, displayNameOverride?: string): Omit<UserProfile, 'createdAt' | 'updatedAt'> {
  const rawName = displayNameOverride || user.displayName || user.email?.split('@')[0] || 'Freelancer';
  const rawEmail = user.email || 'user@taskora.in';
  return {
    userId: user.uid,
    displayName: cleanText(rawName, LIMITS.displayNameMax) || 'Freelancer',
    email: cleanText(rawEmail, LIMITS.emailMax),
    currency: 'INR',
    dailyFocusGoalMinutes: 240,
    defaultFocusMinutes: 25,
    defaultBreakMinutes: 5,
    longBreakMinutes: 15,
    defaultHourlyRate: 1500,
    focusDebtMinutes: 0,
    debtRepaidMinutes: 0,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadOrCreateProfile = useCallback(async (currentUser: User) => {
    if (!currentUser.emailVerified) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }
    setProfileLoading(true);
    const path = `users/${currentUser.uid}`;
    try {
      await ensureFreshAuthToken();
      const ref = doc(db, 'users', currentUser.uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else {
        const base = makeDefaultProfile(currentUser);
        await setDoc(ref, {
          ...base,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const createdSnap = await getDoc(ref);
        setProfile((createdSnap.data() as UserProfile) ?? (base as UserProfile));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void loadOrCreateProfile(nextUser);
      } else {
        setProfile(null);
        setProfileLoading(false);
      }
    });
    return unsubscribe;
  }, [loadOrCreateProfile]);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const cleanName = cleanText(name, LIMITS.displayNameMax) || 'Freelancer';
    await firebaseUpdateAuthProfile(cred.user, { displayName: cleanName });
    await sendEmailVerification(cred.user);
    setUser(cred.user);
  }, []);

  const sendResetEmail = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const refreshed = auth.currentUser;
    if (refreshed.emailVerified) {
      // Force-refresh ID token so Firestore rules see email_verified: true immediately
      await ensureFreshAuthToken(true);
      setUser(refreshed);
      await loadOrCreateProfile(refreshed);
      return true;
    }
    return false;
  }, [loadOrCreateProfile]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setProfile(null);
  }, []);

  const updateSettings = useCallback(
    async (input: ProfileSettingsInput) => {
      if (!auth.currentUser || !auth.currentUser.emailVerified) return;
      const uid = auth.currentUser.uid;
      const path = `users/${uid}`;
      const sanitized = {
        displayName: cleanText(input.displayName, LIMITS.displayNameMax) || 'Freelancer',
        currency: isValidCurrencyCode(input.currency) ? input.currency : ('INR' as CurrencyCode),
        dailyFocusGoalMinutes: Math.round(
          clampNumber(input.dailyFocusGoalMinutes, LIMITS.dailyGoalMin, LIMITS.dailyGoalMax),
        ),
        defaultFocusMinutes: Math.round(
          clampNumber(input.defaultFocusMinutes, LIMITS.focusMin, LIMITS.focusMax),
        ),
        defaultBreakMinutes: Math.round(
          clampNumber(input.defaultBreakMinutes, LIMITS.breakMin, LIMITS.breakMax),
        ),
        longBreakMinutes: Math.round(
          clampNumber(input.longBreakMinutes, LIMITS.longBreakMin, LIMITS.longBreakMax),
        ),
        defaultHourlyRate:
          Math.round(clampNumber(input.defaultHourlyRate, 0, LIMITS.hourlyRateMax) * 100) / 100,
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(doc(db, 'users', uid), sanitized);
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                displayName: sanitized.displayName,
                currency: sanitized.currency,
                dailyFocusGoalMinutes: sanitized.dailyFocusGoalMinutes,
                defaultFocusMinutes: sanitized.defaultFocusMinutes,
                defaultBreakMinutes: sanitized.defaultBreakMinutes,
                longBreakMinutes: sanitized.longBreakMinutes,
                defaultHourlyRate: sanitized.defaultHourlyRate,
              }
            : prev,
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const adjustFocusDebt = useCallback(
    async (deltaMinutes: number, countAsRepaid = false) => {
      if (!auth.currentUser || !auth.currentUser.emailVerified || !profile) return;
      const uid = auth.currentUser.uid;
      const path = `users/${uid}`;
      const roundedDelta = Math.round(deltaMinutes);
      const nextDebt = clampNumber(profile.focusDebtMinutes + roundedDelta, 0, LIMITS.debtMax);
      const repaidAdd =
        countAsRepaid && roundedDelta < 0
          ? Math.min(profile.focusDebtMinutes, Math.abs(roundedDelta))
          : 0;
      const nextRepaid = clampNumber(profile.debtRepaidMinutes + repaidAdd, 0, LIMITS.debtRepaidMax);

      try {
        await updateDoc(doc(db, 'users', uid), {
          focusDebtMinutes: nextDebt,
          debtRepaidMinutes: nextRepaid,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) =>
          prev ? { ...prev, focusDebtMinutes: nextDebt, debtRepaidMinutes: nextRepaid } : prev,
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [profile],
  );

  const setFocusDebtExact = useCallback(
    async (nextDebtMinutes: number) => {
      if (!auth.currentUser || !auth.currentUser.emailVerified || !profile) return;
      const uid = auth.currentUser.uid;
      const path = `users/${uid}`;
      const clamped = Math.round(clampNumber(nextDebtMinutes, 0, LIMITS.debtMax));
      try {
        await updateDoc(doc(db, 'users', uid), {
          focusDebtMinutes: clamped,
          debtRepaidMinutes: profile.debtRepaidMinutes,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, focusDebtMinutes: clamped } : prev));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [profile],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        profileLoading,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendResetEmail,
        resendVerification,
        refreshVerification,
        signOut,
        updateSettings,
        adjustFocusDebt,
        setFocusDebtExact,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
