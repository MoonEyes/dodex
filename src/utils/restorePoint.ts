import { buildBackup, type Backup } from './backup';

/** Copie des données faite juste avant une restauration, gardée hors du localStorage (limité à 5 Mo). */
const STORE = 'points';
const KEY = 'last';

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('dodex-restore', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => {
        db.close();
        resolve(request.result as T);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    };
  });
}

/** Échoue si la copie n'est pas écrite : la restauration ne doit alors pas commencer. */
export async function saveRestorePoint(): Promise<void> {
  const backup = buildBackup();
  await withStore('readwrite', (store) => store.put(backup, KEY));
}

export const loadRestorePoint = (): Promise<Backup | undefined> =>
  withStore<Backup | undefined>('readonly', (store) => store.get(KEY));
