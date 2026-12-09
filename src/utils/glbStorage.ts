const DB_NAME = 'ms_manager_models_db';
const STORE_NAME = 'custom_models';
const CAR_KEY = 'player_car_glb';

export interface StoredGlbRecord {
  id: string;
  fileName: string;
  sizeBytes: number;
  buffer: ArrayBuffer;
  rotationYDeg: number; // 0 | 90 | 180 | 270
  applyTeamColors: boolean;
  savedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomCarGlb(
  fileName: string,
  buffer: ArrayBuffer,
  rotationYDeg = 0,
  applyTeamColors = false
): Promise<StoredGlbRecord> {
  const db = await openDb();
  const record: StoredGlbRecord = {
    id: CAR_KEY,
    fileName,
    sizeBytes: buffer.byteLength,
    buffer,
    rotationYDeg,
    applyTeamColors,
    savedAt: Date.now(),
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return record;
}

export async function updateCustomCarGlbOptions(
  patch: Partial<Pick<StoredGlbRecord, 'rotationYDeg' | 'applyTeamColors'>>
): Promise<StoredGlbRecord | null> {
  const existing = await loadCustomCarGlb();
  if (!existing) return null;
  return saveCustomCarGlb(
    existing.fileName,
    existing.buffer,
    patch.rotationYDeg ?? existing.rotationYDeg,
    patch.applyTeamColors ?? existing.applyTeamColors
  );
}

export async function loadCustomCarGlb(): Promise<StoredGlbRecord | null> {
  try {
    const db = await openDb();
    const result = await new Promise<StoredGlbRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(CAR_KEY);
      req.onsuccess = () => resolve((req.result as StoredGlbRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function deleteCustomCarGlb(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(CAR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignorar si IndexedDB está bloqueado
  }
}
