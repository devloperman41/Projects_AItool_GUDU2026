import { useCallback, useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import {
  calculateEarnings,
  clampNumber,
  cleanText,
  isValidCurrencyCode,
  isValidHexColor,
  LIMITS,
  PROJECT_COLORS,
} from '../lib/validation';
import {
  OperationType,
  type CurrencyCode,
  type EntryMode,
  type Project,
  type TimeEntry,
} from '../lib/types';

export interface ProjectInput {
  name: string;
  client: string;
  color: string;
  hourlyRate: number;
  billable: boolean;
  archived?: boolean;
  targetHours: number;
}

export interface TimeEntryInput {
  projectId: string;
  projectName: string;
  title: string;
  mode: EntryMode;
  startedAtMs: number;
  endedAtMs: number;
  durationSeconds: number;
  billable: boolean;
  hourlyRate: number;
  currency: CurrencyCode;
  notes: string;
  debtDeltaMinutes?: number;
}

export function useTaskoraData(uid: string | null, verified: boolean) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const loadAll = useCallback(async () => {
    if (!uid || !verified) {
      setProjects([]);
      setEntries([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const projectsQuery = query(
        collection(db, 'projects'),
        where('userId', '==', uid),
        limit(100),
      );
      const entriesQuery = query(
        collection(db, 'timeEntries'),
        where('userId', '==', uid),
        limit(400),
      );

      const [projSnap, entSnap] = await Promise.all([
        getDocs(projectsQuery).catch((err) => {
          handleFirestoreError(err, OperationType.LIST, 'projects');
        }),
        getDocs(entriesQuery).catch((err) => {
          handleFirestoreError(err, OperationType.LIST, 'timeEntries');
        }),
      ]);

      const loadedProjects: Project[] = projSnap
        ? projSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Project, 'id'>) }))
        : [];
      loadedProjects.sort((a, b) => a.name.localeCompare(b.name));

      const loadedEntries: TimeEntry[] = entSnap
        ? entSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TimeEntry, 'id'>) }))
        : [];
      loadedEntries.sort((a, b) => b.startedAtMs - a.startedAtMs);

      setProjects(loadedProjects);
      setEntries(loadedEntries);
    } finally {
      setLoading(false);
    }
  }, [uid, verified]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const createProject = useCallback(
    async (input: ProjectInput): Promise<Project | null> => {
      if (!uid || !verified) return null;
      const payload = {
        userId: uid,
        name: cleanText(input.name, LIMITS.projectNameMax) || 'Untitled Project',
        client: cleanText(input.client, LIMITS.clientNameMax),
        color: isValidHexColor(input.color) ? input.color : PROJECT_COLORS[0],
        hourlyRate: Math.round(clampNumber(input.hourlyRate, 0, LIMITS.hourlyRateMax) * 100) / 100,
        billable: Boolean(input.billable),
        archived: Boolean(input.archived ?? false),
        targetHours: Math.round(clampNumber(input.targetHours, 0, LIMITS.targetHoursMax) * 100) / 100,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        const docRef = await addDoc(collection(db, 'projects'), payload);
        const created: Project = {
          id: docRef.id,
          userId: uid,
          name: payload.name,
          client: payload.client,
          color: payload.color,
          hourlyRate: payload.hourlyRate,
          billable: payload.billable,
          archived: payload.archived,
          targetHours: payload.targetHours,
        };
        setProjects((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
        return created;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'projects');
      }
    },
    [uid, verified],
  );

  const updateProject = useCallback(
    async (projectId: string, input: ProjectInput): Promise<void> => {
      if (!uid || !verified) return;
      const path = `projects/${projectId}`;
      const patch = {
        name: cleanText(input.name, LIMITS.projectNameMax) || 'Untitled Project',
        client: cleanText(input.client, LIMITS.clientNameMax),
        color: isValidHexColor(input.color) ? input.color : PROJECT_COLORS[0],
        hourlyRate: Math.round(clampNumber(input.hourlyRate, 0, LIMITS.hourlyRateMax) * 100) / 100,
        billable: Boolean(input.billable),
        archived: Boolean(input.archived ?? false),
        targetHours: Math.round(clampNumber(input.targetHours, 0, LIMITS.targetHoursMax) * 100) / 100,
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(doc(db, 'projects', projectId), patch);
        setProjects((prev) =>
          prev
            .map((p) => (p.id === projectId ? { ...p, ...patch, updatedAt: p.updatedAt } : p))
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [uid, verified],
  );

  const deleteProject = useCallback(
    async (projectId: string): Promise<void> => {
      if (!uid || !verified) return;
      const path = `projects/${projectId}`;
      try {
        await deleteDoc(doc(db, 'projects', projectId));
        setProjects((prev) => prev.filter((p) => p.id !== projectId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid, verified],
  );

  const createTimeEntry = useCallback(
    async (input: TimeEntryInput): Promise<TimeEntry | null> => {
      if (!uid || !verified) return null;
      const durationSeconds = Math.round(
        clampNumber(input.durationSeconds, LIMITS.durationSecMin, LIMITS.durationSecMax),
      );
      const startedAtMs = Math.max(LIMITS.minTimestampMs, Math.round(input.startedAtMs));
      const endedAtMs = Math.max(startedAtMs, Math.round(input.endedAtMs));
      const hourlyRate = Math.round(clampNumber(input.hourlyRate, 0, LIMITS.hourlyRateMax) * 100) / 100;
      const billable = Boolean(input.billable);
      const earnings = calculateEarnings(durationSeconds, hourlyRate, billable);
      const currency: CurrencyCode = isValidCurrencyCode(input.currency) ? input.currency : 'INR';
      const debtDeltaMinutes = Math.round(
        clampNumber(input.debtDeltaMinutes ?? 0, -LIMITS.debtDeltaLimit, LIMITS.debtDeltaLimit),
      );

      const payload = {
        userId: uid,
        projectId: input.projectId ? cleanText(input.projectId, 128) : '',
        projectName: input.projectId ? cleanText(input.projectName, LIMITS.projectNameMax) : '',
        title: cleanText(input.title, LIMITS.entryTitleMax) || 'Focus session',
        mode: input.mode,
        startedAtMs,
        endedAtMs,
        durationSeconds,
        billable,
        hourlyRate,
        earnings,
        currency,
        notes: cleanText(input.notes, LIMITS.notesMax),
        debtDeltaMinutes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        const docRef = await addDoc(collection(db, 'timeEntries'), payload);
        const created: TimeEntry = {
          id: docRef.id,
          userId: uid,
          projectId: payload.projectId,
          projectName: payload.projectName,
          title: payload.title,
          mode: payload.mode,
          startedAtMs: payload.startedAtMs,
          endedAtMs: payload.endedAtMs,
          durationSeconds: payload.durationSeconds,
          billable: payload.billable,
          hourlyRate: payload.hourlyRate,
          earnings: payload.earnings,
          currency: payload.currency,
          notes: payload.notes,
          debtDeltaMinutes: payload.debtDeltaMinutes,
        };
        setEntries((prev) => [created, ...prev].sort((a, b) => b.startedAtMs - a.startedAtMs));
        return created;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'timeEntries');
      }
    },
    [uid, verified],
  );

  const updateTimeEntry = useCallback(
    async (entryId: string, input: TimeEntryInput): Promise<void> => {
      if (!uid || !verified) return;
      const path = `timeEntries/${entryId}`;
      const durationSeconds = Math.round(
        clampNumber(input.durationSeconds, LIMITS.durationSecMin, LIMITS.durationSecMax),
      );
      const startedAtMs = Math.max(LIMITS.minTimestampMs, Math.round(input.startedAtMs));
      const endedAtMs = Math.max(startedAtMs, Math.round(input.endedAtMs));
      const hourlyRate = Math.round(clampNumber(input.hourlyRate, 0, LIMITS.hourlyRateMax) * 100) / 100;
      const billable = Boolean(input.billable);
      const earnings = calculateEarnings(durationSeconds, hourlyRate, billable);
      const currency: CurrencyCode = isValidCurrencyCode(input.currency) ? input.currency : 'INR';
      const debtDeltaMinutes = Math.round(
        clampNumber(input.debtDeltaMinutes ?? 0, -LIMITS.debtDeltaLimit, LIMITS.debtDeltaLimit),
      );

      const patch = {
        projectId: input.projectId ? cleanText(input.projectId, 128) : '',
        projectName: input.projectId ? cleanText(input.projectName, LIMITS.projectNameMax) : '',
        title: cleanText(input.title, LIMITS.entryTitleMax) || 'Focus session',
        mode: input.mode,
        startedAtMs,
        endedAtMs,
        durationSeconds,
        billable,
        hourlyRate,
        earnings,
        currency,
        notes: cleanText(input.notes, LIMITS.notesMax),
        debtDeltaMinutes,
        updatedAt: serverTimestamp(),
      };

      try {
        await updateDoc(doc(db, 'timeEntries', entryId), patch);
        setEntries((prev) =>
          prev
            .map((e) => (e.id === entryId ? { ...e, ...patch, updatedAt: e.updatedAt } : e))
            .sort((a, b) => b.startedAtMs - a.startedAtMs),
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [uid, verified],
  );

  const deleteTimeEntry = useCallback(
    async (entryId: string): Promise<void> => {
      if (!uid || !verified) return;
      const path = `timeEntries/${entryId}`;
      try {
        await deleteDoc(doc(db, 'timeEntries', entryId));
        setEntries((prev) => prev.filter((e) => e.id !== entryId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid, verified],
  );

  return {
    projects,
    entries,
    loading,
    reloadData: loadAll,
    createProject,
    updateProject,
    deleteProject,
    createTimeEntry,
    updateTimeEntry,
    deleteTimeEntry,
  };
}
