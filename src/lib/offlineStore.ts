const DB_NAME = 'bcp_offline_db';
const DB_VERSION = 1;

export interface OfflineQueueItem {
  localQueueId: string;
  recordId: string;
  recordCode: string;
  branchId: string;
  responseType: 'COMPLIANT' | 'NOT_APPLICABLE' | 'NON_COMPLIANT';
  fieldResponses: Record<string, any>;
  naReason?: string;
  actionPlan?: string;
  targetDate?: string;
  expectedVersionLock: number;
  clientCapturedAt: string;
  captureLatitude?: number | null;
  captureLongitude?: number | null;
  captureAccuracyM?: number | null;
  pendingPhotos?: Array<{
    fieldKey: string;
    fileName: string;
    dataUrl: string;
    latitude?: number | null;
    longitude?: number | null;
    gpsAccuracyM?: number | null;
    capturedAt: string;
    deviceInfo?: Record<string, unknown>;
    stampData?: Record<string, unknown>;
  }>;
  status: 'QUEUED' | 'NEEDS_REVIEW' | 'FAILED';
  conflictDetails?: any;
  errorMessage?: string;
  createdAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('sync_queue')) {
        db.createObjectStore('sync_queue', { keyPath: 'localQueueId' });
      }
      if (!db.objectStoreNames.contains('kv_cache')) {
        db.createObjectStore('kv_cache', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sync_queue', 'readonly');
    const req = tx.objectStore('sync_queue').getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOfflineQueueItem(item: OfflineQueueItem): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sync_queue', 'readwrite');
    tx.objectStore('sync_queue').put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function removeOfflineQueueItem(localQueueId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sync_queue', 'readwrite');
    tx.objectStore('sync_queue').delete(localQueueId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function setOfflineCache(key: string, value: unknown): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv_cache', 'readwrite');
    tx.objectStore('kv_cache').put({ key, value, savedAt: new Date().toISOString() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getOfflineCache<T = any>(key: string): Promise<{ value: T; savedAt: string } | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return null;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv_cache', 'readonly');
    const req = tx.objectStore('kv_cache').get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}
