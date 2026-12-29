import { useCallback, useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, ensureFreshAuthToken, handleFirestoreError } from '../lib/firebase';
import { isExtensionPlan, type BasePlanId, type PlanId } from '../lib/plans';
import { OperationType, type SubscriptionRecord } from '../lib/types';

const DAY_MS = 86_400_000;

export interface RecordPaymentInput {
  planId: PlanId;
  paymentId: string;
  orderId: string;
  amountInr: number;
  daysAdded: number;
}

export function useSubscription(uid: string | null, verified: boolean) {
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [loading, setLoading] = useState(false);

  const loadSubscription = useCallback(async () => {
    if (!uid || !verified) {
      setSubscription(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const path = `subscriptions/${uid}`;
    try {
      await ensureFreshAuthToken();
      const snap = await getDoc(doc(db, 'subscriptions', uid));
      if (snap.exists()) {
        setSubscription(snap.data() as SubscriptionRecord);
      } else {
        setSubscription(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    } finally {
      setLoading(false);
    }
  }, [uid, verified]);

  useEffect(() => {
    void loadSubscription();
  }, [loadSubscription]);

  const recordVerifiedPayment = useCallback(
    async (input: RecordPaymentInput): Promise<SubscriptionRecord | null> => {
      if (!uid || !verified) return null;
      if (input.planId === 'defocus') return null;
      if (!/^pay_[A-Za-z0-9]{6,32}$/.test(input.paymentId)) return null;
      if (!/^order_[A-Za-z0-9]{6,32}$/.test(input.orderId)) return null;

      const addedDays = Math.min(6000, Math.max(1, Math.round(input.daysAdded)));
      const path = `subscriptions/${uid}`;

      try {
        await ensureFreshAuthToken();
        const ref = doc(db, 'subscriptions', uid);
        const existingSnap = await getDoc(ref);
        const existing = existingSnap.exists()
          ? (existingSnap.data() as SubscriptionRecord)
          : null;

        // Avoid double-crediting the exact same payment ID
        if (existing && existing.lastPaymentId === input.paymentId) {
          setSubscription(existing);
          return existing;
        }

        const basePlan: BasePlanId = isExtensionPlan(input.planId)
          ? (existing?.planId ?? 'starter')
          : input.planId === 'pro'
            ? 'pro'
            : 'starter';

        const now = Date.now();
        const baseStartMs =
          existing && existing.paidUntilMs > now ? existing.paidUntilMs : now;
        const paidUntilMs = baseStartMs + addedDays * DAY_MS;
        const totalDaysPurchased = Math.min(
          36500,
          (existing?.totalDaysPurchased ?? 0) + addedDays,
        );

        const nextDoc: SubscriptionRecord = {
          userId: uid,
          planId: basePlan,
          status: 'active',
          paidUntilMs,
          totalDaysPurchased,
          lastPaymentId: input.paymentId,
          lastOrderId: input.orderId,
          lastAmountInr: Math.max(1, Math.round(input.amountInr)),
          lastAddedDays: addedDays,
        };

        await setDoc(ref, {
          ...nextDoc,
          updatedAt: serverTimestamp(),
        });

        setSubscription(nextDoc);
        return nextDoc;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [uid, verified],
  );

  const nowMs = Date.now();
  const isActive = Boolean(subscription && subscription.paidUntilMs > nowMs);
  const daysRemaining =
    subscription && subscription.paidUntilMs > nowMs
      ? Math.max(1, Math.ceil((subscription.paidUntilMs - nowMs) / DAY_MS))
      : 0;

  return {
    subscription,
    loading,
    isActive,
    daysRemaining,
    reloadSubscription: loadSubscription,
    recordVerifiedPayment,
  };
}
