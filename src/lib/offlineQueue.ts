export interface OfflineQueuedAction {
  id: string;
  text: string;
  createdAt: number;
}

const QUEUE_KEY = 'jarvis_offline_queue_v1';

export function loadOfflineQueue(): OfflineQueuedAction[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: OfflineQueuedAction[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}

export function enqueueOfflineAction(text: string): OfflineQueuedAction[] {
  const clean = text.trim();
  if (!clean) return loadOfflineQueue();
  const next: OfflineQueuedAction[] = [
    ...loadOfflineQueue(),
    {
      id: `oq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      createdAt: Date.now(),
    },
  ];
  saveOfflineQueue(next);
  return next;
}

export function removeOfflineAction(id: string): OfflineQueuedAction[] {
  const next = loadOfflineQueue().filter((x) => x.id !== id);
  saveOfflineQueue(next);
  return next;
}
