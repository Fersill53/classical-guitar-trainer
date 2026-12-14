import { Injectable } from '@angular/core';

/** An uploaded picture or PDF of a song. */
export interface Sheet {
  id: number;
  songId: string;
  file: File;
}

/** Keeps uploads in IndexedDB, because pictures and PDFs quickly outgrow localStorage. */
@Injectable({ providedIn: 'root' })
export class SheetService {
  // Only types every browser can display. The viewer puts PDFs in a frame, so never add HTML here.
  private readonly types = [
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'application/pdf',
  ];
  readonly accept = this.types.join(',');

  private db?: Promise<IDBDatabase>;

  isSupported(file: File): boolean {
    return this.types.includes(file.type);
  }

  /** Saves all the files or none. Rejects with a message that can be shown to the user. */
  async add(songId: string, files: File[]): Promise<void> {
    const unsupported = files.find((file) => !this.isSupported(file));
    if (unsupported) {
      throw new Error(`Can't open "${unsupported.name}". Choose a PNG, JPEG, WebP, GIF or PDF.`);
    }

    try {
      await this.run('readwrite', (store) => {
        files.forEach((file) => store.add({ songId, file }));
      });
    } catch {
      throw new Error("Couldn't save the file. The browser may be out of storage space.");
    }
  }

  /** The song's files, in the order they were added. */
  async getForSong(songId: string): Promise<Sheet[]> {
    const request = await this.run('readonly', (store) => store.index('songId').getAll(songId));
    return request.result;
  }

  async delete(id: number): Promise<void> {
    await this.run('readwrite', (store) => store.delete(id));
  }

  async deleteForSong(songId: string): Promise<void> {
    await this.run('readwrite', (store) => {
      const keys = store.index('songId').getAllKeys(songId);
      keys.onsuccess = () => keys.result.forEach((key) => store.delete(key));
    });
  }

  /** Runs the work in one transaction and resolves once it is complete. */
  private async run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => T): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('sheets', mode);
      const result = work(transaction.objectStore('sheets'));
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('guitar_trainer', 1);
      request.onupgradeneeded = () => {
        request.result
          .createObjectStore('sheets', { keyPath: 'id', autoIncrement: true })
          .createIndex('songId', 'songId');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        this.db = undefined; // try again next time
        reject(request.error);
      };
    });
    return this.db;
  }
}
