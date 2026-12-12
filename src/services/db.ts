import type { AppSettings, AttemptRecord, Question } from '../types/question';

const DB_NAME = 'math_practice_pwa_db';
const DB_VERSION = 1;

const STORE_ATTEMPTS = 'attempts';
const STORE_KV = 'kv';

export const DEFAULT_SETTINGS: AppSettings = {
  provider: 'mock',
  baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  apiKey: '',
  model: 'qwen-vl-max',
  gradingRules: '等价数学形式算对（如 1/2 与 0.5、\frac{\sqrt{2}}{2} 与 \frac{1}{\sqrt{2}}）；角度制与弧度制若等价可判对。',
  soundEnabled: true,
  vibrateEnabled: true,
  fastFillStrategy: 'wait_ai'
};

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ATTEMPTS)) {
        const store = db.createObjectStore(STORE_ATTEMPTS, { keyPath: 'id' });
        store.createIndex('timestamp', 'timestamp', { unique: false });
        store.createIndex('questionId', 'questionId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getSettings(): Promise<AppSettings> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get('settings');
      req.onsuccess = () => resolve({ ...DEFAULT_SETTINGS, ...(req.result || {}) });
      req.onerror = () => reject(req.error);
    });
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(settings, 'settings');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveAttempt(record: AttemptRecord): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ATTEMPTS, 'readwrite');
    tx.objectStore(STORE_ATTEMPTS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function overrideAttemptCorrect(attemptId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ATTEMPTS, 'readwrite');
    const store = tx.objectStore(STORE_ATTEMPTS);
    const getReq = store.get(attemptId);
    getReq.onsuccess = () => {
      const rec = getReq.result as AttemptRecord | undefined;
      if (rec) {
        rec.isCorrect = true;
        rec.overridden = true;
        store.put(rec);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listAttempts(): Promise<AttemptRecord[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ATTEMPTS, 'readonly');
      const req = tx.objectStore(STORE_ATTEMPTS).getAll();
      req.onsuccess = () => {
        const rows = (req.result as AttemptRecord[]) || [];
        rows.sort((a, b) => b.timestamp - a.timestamp);
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function clearAttempts(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ATTEMPTS, 'readwrite');
    tx.objectStore(STORE_ATTEMPTS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCustomQuestionBank(): Promise<Question[] | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get('custom_bank');
      req.onsuccess = () => resolve((req.result as Question[]) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveCustomQuestionBank(questions: Question[] | null): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    if (questions === null) {
      tx.objectStore(STORE_KV).delete('custom_bank');
    } else {
      tx.objectStore(STORE_KV).put(questions, 'custom_bank');
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
