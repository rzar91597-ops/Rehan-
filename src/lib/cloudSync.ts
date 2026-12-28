import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type {
  AlarmItem,
  Conversation,
  ExpenseItem,
  MemoryItem,
  NoteItem,
  TaskItem,
  UserProfile,
} from '../types/assistant';

export interface CloudSyncPayload {
  profile: UserProfile;
  tasks: TaskItem[];
  notes: NoteItem[];
  memories: MemoryItem[];
  expenses: ExpenseItem[];
  alarms: AlarmItem[];
  conversations: Conversation[];
}

export interface CloudSyncPulledData {
  profile?: Partial<UserProfile>;
  tasks: TaskItem[];
  notes: NoteItem[];
  memories: MemoryItem[];
  expenses: ExpenseItem[];
  alarms: AlarmItem[];
  conversations: Conversation[];
  pulledCount: number;
}

function safeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function clampStr(raw: string | undefined | null, maxLen: number): string {
  return String(raw ?? '').slice(0, maxLen);
}

function requireVerifiedUid(): string {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google first to sync to the cloud.');
  }
  if (!user.emailVerified) {
    throw new Error('Your Google account email must be verified before cloud sync.');
  }
  return user.uid;
}

export async function pushAllToCloud(data: CloudSyncPayload): Promise<{
  pushedCount: number;
  syncedAt: number;
}> {
  const uid = requireVerifiedUid();
  let pushedCount = 0;

  try {
    // Profile
    const profilePath = `users/${uid}/profile/main`;
    await setDoc(doc(db, 'users', uid, 'profile', 'main'), {
      ownerId: uid,
      userName: clampStr(data.profile.userName, 100),
      addressAs: clampStr(data.profile.addressAs, 60),
      assistantName: clampStr(data.profile.assistantName || 'Jarvis', 60),
      bio: clampStr(data.profile.bio, 1000),
      languageMode: ['auto', 'hinglish', 'english', 'hindi'].includes(data.profile.languageMode)
        ? data.profile.languageMode
        : 'auto',
      toneMode: ['jarvis', 'versatile', 'warm', 'concise', 'analytical'].includes(
        data.profile.toneMode
      )
        ? data.profile.toneMode
        : 'jarvis',
      customInstructions: clampStr(data.profile.customInstructions, 2000),
      voiceName: ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'].includes(data.profile.voiceName)
        ? data.profile.voiceName
        : 'Charon',
      autoSpeak: Boolean(data.profile.autoSpeak),
      alwaysActive: data.profile.alwaysActive !== false,
      backgroundMode: Boolean(data.profile.backgroundMode),
      wakeWordEnabled: Boolean(data.profile.wakeWordEnabled),
      wakeWordPhrase: clampStr(data.profile.wakeWordPhrase || 'hey jarvis', 60),
      updatedAt: serverTimestamp(),
    }).catch((err) => handleFirestoreError(err, OperationType.WRITE, profilePath));
    pushedCount += 1;

    // Batch bounded collections cleanly (max 30 items each for quota friendliness)
    const batch = writeBatch(db);
    const existingSnapIds = new Map<string, Set<string>>();

    for (const colName of ['tasks', 'notes', 'memories', 'expenses', 'alarms', 'conversations'] as const) {
      const colPath = `users/${uid}/${colName}`;
      try {
        const snap = await getDocs(
          query(collection(db, colPath), where('ownerId', '==', uid), limit(50))
        );
        existingSnapIds.set(colName, new Set(snap.docs.map((d) => d.id)));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, colPath);
      }
    }

    for (const t of data.tasks.slice(0, 30)) {
      const id = safeDocId(t.id);
      const ref = doc(db, 'users', uid, 'tasks', id);
      const exists = existingSnapIds.get('tasks')?.has(id);
      const payload: Record<string, unknown> = {
        ownerId: uid,
        title: clampStr(t.title || 'Untitled Task', 300),
        completed: Boolean(t.completed),
        priority: t.priority === 'low' || t.priority === 'high' ? t.priority : 'medium',
        dueLabel: clampStr(t.dueLabel || '', 80),
        clientCreatedAt: Math.max(0, Number(t.createdAt) || Date.now()),
        updatedAt: serverTimestamp(),
      };
      if (!exists) payload.createdAt = serverTimestamp();
      if (exists) {
        batch.set(ref, payload, { merge: true });
      } else {
        batch.set(ref, payload);
      }
      pushedCount += 1;
    }

    for (const n of data.notes.slice(0, 30)) {
      const id = safeDocId(n.id);
      const ref = doc(db, 'users', uid, 'notes', id);
      const exists = existingSnapIds.get('notes')?.has(id);
      const payload: Record<string, unknown> = {
        ownerId: uid,
        title: clampStr(n.title || 'Untitled Note', 200),
        content: clampStr(n.content, 10000),
        clientUpdatedAt: Math.max(0, Number(n.updatedAt) || Date.now()),
        updatedAt: serverTimestamp(),
      };
      if (!exists) payload.createdAt = serverTimestamp();
      if (exists) {
        batch.set(ref, payload, { merge: true });
      } else {
        batch.set(ref, payload);
      }
      pushedCount += 1;
    }

    for (const m of data.memories.slice(0, 30)) {
      const id = safeDocId(m.id);
      const ref = doc(db, 'users', uid, 'memories', id);
      const exists = existingSnapIds.get('memories')?.has(id);
      const payload: Record<string, unknown> = {
        ownerId: uid,
        fact: clampStr(m.fact, 600),
        category:
          m.category === 'personal' || m.category === 'work' || m.category === 'goal'
            ? m.category
            : 'preference',
        clientCreatedAt: Math.max(0, Number(m.createdAt) || Date.now()),
        updatedAt: serverTimestamp(),
      };
      if (!exists) payload.createdAt = serverTimestamp();
      if (exists) {
        batch.set(ref, payload, { merge: true });
      } else {
        batch.set(ref, payload);
      }
      pushedCount += 1;
    }

    for (const ex of data.expenses.slice(0, 30)) {
      const amt = Math.min(100000000, Math.max(0.01, Number(ex.amount) || 1));
      const id = safeDocId(ex.id);
      const ref = doc(db, 'users', uid, 'expenses', id);
      const exists = existingSnapIds.get('expenses')?.has(id);
      const payload: Record<string, unknown> = {
        ownerId: uid,
        amount: amt,
        type: ex.type === 'income' ? 'income' : 'expense',
        category: clampStr(ex.category || 'General', 60),
        note: clampStr(ex.note || '', 300),
        dateIso: clampStr(ex.dateIso || new Date().toISOString().slice(0, 10), 40),
        clientCreatedAt: Math.max(0, Number(ex.createdAt) || Date.now()),
        updatedAt: serverTimestamp(),
      };
      if (!exists) payload.createdAt = serverTimestamp();
      if (exists) {
        batch.set(ref, payload, { merge: true });
      } else {
        batch.set(ref, payload);
      }
      pushedCount += 1;
    }

    for (const al of data.alarms.slice(0, 25)) {
      const id = safeDocId(al.id);
      const ref = doc(db, 'users', uid, 'alarms', id);
      const exists = existingSnapIds.get('alarms')?.has(id);
      const payload: Record<string, unknown> = {
        ownerId: uid,
        label: clampStr(al.label || 'Alarm', 200),
        kind: al.kind === 'reminder' ? 'reminder' : 'alarm',
        triggerAt: Math.max(0, Number(al.triggerAt) || Date.now()),
        timeHHMM: clampStr(al.timeHHMM || '', 10),
        repeatDaily: Boolean(al.repeatDaily),
        enabled: Boolean(al.enabled),
        clientCreatedAt: Math.max(0, Number(al.createdAt) || Date.now()),
        updatedAt: serverTimestamp(),
      };
      if (!exists) payload.createdAt = serverTimestamp();
      if (exists) {
        batch.set(ref, payload, { merge: true });
      } else {
        batch.set(ref, payload);
      }
      pushedCount += 1;
    }

    for (const conv of data.conversations.slice(0, 15)) {
      const id = safeDocId(conv.id);
      const ref = doc(db, 'users', uid, 'conversations', id);
      const exists = existingSnapIds.get('conversations')?.has(id);
      const compactMsgs = conv.messages.slice(-30).map((msg) => ({
        id: safeDocId(msg.id),
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: clampStr(msg.content, 2000),
        createdAt: Math.max(0, Number(msg.createdAt) || Date.now()),
      }));
      const payload: Record<string, unknown> = {
        ownerId: uid,
        title: clampStr(conv.title || 'Conversation', 160),
        messageCount: Math.min(500, conv.messages.length),
        messages: compactMsgs,
        clientUpdatedAt: Math.max(0, Number(conv.updatedAt) || Date.now()),
        updatedAt: serverTimestamp(),
      };
      if (!exists) payload.createdAt = serverTimestamp();
      if (exists) {
        batch.set(ref, payload, { merge: true });
      } else {
        batch.set(ref, payload);
      }
      pushedCount += 1;
    }

    await batch.commit();
    return { pushedCount, syncedAt: Date.now() };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function pullAllFromCloud(): Promise<CloudSyncPulledData> {
  const uid = requireVerifiedUid();
  let pulledCount = 0;

  try {
    let profile: Partial<UserProfile> | undefined;
    const profilePath = `users/${uid}/profile/main`;
    const profileSnap = await getDoc(doc(db, 'users', uid, 'profile', 'main')).catch((err) =>
      handleFirestoreError(err, OperationType.GET, profilePath)
    );
    if (profileSnap.exists()) {
      const p = profileSnap.data();
      profile = {
        userName: typeof p.userName === 'string' ? p.userName : undefined,
        addressAs: typeof p.addressAs === 'string' ? p.addressAs : undefined,
        assistantName: typeof p.assistantName === 'string' ? p.assistantName : undefined,
        bio: typeof p.bio === 'string' ? p.bio : undefined,
        languageMode: p.languageMode,
        toneMode: p.toneMode,
        customInstructions:
          typeof p.customInstructions === 'string' ? p.customInstructions : undefined,
        voiceName: p.voiceName,
        autoSpeak: typeof p.autoSpeak === 'boolean' ? p.autoSpeak : undefined,
        alwaysActive: typeof p.alwaysActive === 'boolean' ? p.alwaysActive : undefined,
        backgroundMode: typeof p.backgroundMode === 'boolean' ? p.backgroundMode : undefined,
        wakeWordEnabled: typeof p.wakeWordEnabled === 'boolean' ? p.wakeWordEnabled : undefined,
        wakeWordPhrase: typeof p.wakeWordPhrase === 'string' ? p.wakeWordPhrase : undefined,
      };
      pulledCount += 1;
    }

    const fetchCol = async (colName: string, cap = 50) => {
      const colPath = `users/${uid}/${colName}`;
      try {
        const snap = await getDocs(
          query(collection(db, colPath), where('ownerId', '==', uid), limit(cap))
        );
        return snap.docs;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, colPath);
      }
    };

    const [taskDocs, noteDocs, memDocs, expDocs, alarmDocs, convDocs] = await Promise.all([
      fetchCol('tasks', 50),
      fetchCol('notes', 50),
      fetchCol('memories', 50),
      fetchCol('expenses', 50),
      fetchCol('alarms', 40),
      fetchCol('conversations', 20),
    ]);

    const tasks: TaskItem[] = taskDocs.map((d) => {
      const v = d.data();
      pulledCount += 1;
      return {
        id: d.id,
        title: String(v.title || ''),
        completed: Boolean(v.completed),
        priority: v.priority === 'low' || v.priority === 'high' ? v.priority : 'medium',
        dueLabel: v.dueLabel ? String(v.dueLabel) : undefined,
        createdAt: Number(v.clientCreatedAt) || Date.now(),
      };
    });

    const notes: NoteItem[] = noteDocs.map((d) => {
      const v = d.data();
      pulledCount += 1;
      return {
        id: d.id,
        title: String(v.title || ''),
        content: String(v.content || ''),
        updatedAt: Number(v.clientUpdatedAt) || Date.now(),
      };
    });

    const memories: MemoryItem[] = memDocs.map((d) => {
      const v = d.data();
      pulledCount += 1;
      return {
        id: d.id,
        fact: String(v.fact || ''),
        category:
          v.category === 'personal' || v.category === 'work' || v.category === 'goal'
            ? v.category
            : 'preference',
        createdAt: Number(v.clientCreatedAt) || Date.now(),
      };
    });

    const expenses: ExpenseItem[] = expDocs.map((d) => {
      const v = d.data();
      pulledCount += 1;
      return {
        id: d.id,
        amount: Number(v.amount) || 0,
        type: v.type === 'income' ? 'income' : 'expense',
        category: String(v.category || 'General'),
        note: String(v.note || ''),
        dateIso: String(v.dateIso || new Date().toISOString().slice(0, 10)),
        createdAt: Number(v.clientCreatedAt) || Date.now(),
      };
    });

    const alarms: AlarmItem[] = alarmDocs.map((d) => {
      const v = d.data();
      pulledCount += 1;
      return {
        id: d.id,
        label: String(v.label || 'Alarm'),
        kind: v.kind === 'reminder' ? 'reminder' : 'alarm',
        triggerAt: Number(v.triggerAt) || Date.now(),
        timeHHMM: v.timeHHMM ? String(v.timeHHMM) : undefined,
        repeatDaily: Boolean(v.repeatDaily),
        enabled: Boolean(v.enabled),
        createdAt: Number(v.clientCreatedAt) || Date.now(),
      };
    });

    const conversations: Conversation[] = convDocs.map((d) => {
      const v = d.data();
      pulledCount += 1;
      const rawMsgs = Array.isArray(v.messages) ? v.messages : [];
      return {
        id: d.id,
        title: String(v.title || 'Conversation'),
        updatedAt: Number(v.clientUpdatedAt) || Date.now(),
        messages: rawMsgs.map((m: Record<string, unknown>) => ({
          id: String(m.id || crypto.randomUUID()),
          role: m.role === 'user' ? 'user' : 'assistant',
          content: String(m.content || ''),
          createdAt: Number(m.createdAt) || Date.now(),
        })),
      };
    });

    return { profile, tasks, notes, memories, expenses, alarms, conversations, pulledCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function deleteCloudItem(
  colName: 'tasks' | 'notes' | 'memories' | 'expenses' | 'alarms' | 'conversations',
  id: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const docId = safeDocId(id);
  const path = `users/${user.uid}/${colName}/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, colName, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
