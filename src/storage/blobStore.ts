/**
 * ==============================================================================
 * CLASSIFIED VAULT - OPAQUE BLOB & INDEXED-DB STORE
 * ==============================================================================
 * File: src/storage/blobStore.ts
 *
 * Security Rationale:
 * Defeats cold-disk analysis. On the physical storage drive, files are NEVER
 * named with readable titles (e.g., "passport.pdf" or "tax_2025.xlsx").
 * Instead, they are sliced into random UUID opaque binary blocks (*.bin).
 *
 * All metadata (real names, folder paths, MIME types, file sizes, timestamps)
 * is encrypted in an AES-256-GCM sealed manifest catalog.
 * ==============================================================================
 */

import { auditLogger } from '../sentinel/auditLogger';
import { CryptoEngine } from './cryptoEngine';

export interface VaultItemMeta {
  id: string;              // Random UUID (e.g., 'f81d4fae-7dec-11d0-a765-00a0c91e6bf6')
  name: string;            // Real plaintext filename (stored strictly inside encrypted catalog)
  mimeType: string;        // E.g., 'application/pdf', 'image/png', 'text/markdown'
  sizeBytes: number;
  createdAt: string;
  tags: string[];
  chunkIds: string[];      // List of opaque binary chunk UUIDs on disk
  checksumSha256: string;  // File integrity digest
}

export class OpaqueBlobStore {
  private static readonly DB_NAME = 'ClassifiedVault_SecureStorage';
  private static readonly DB_VERSION = 1;
  private static readonly CHUNKS_STORE = 'opaque_chunks';
  private static readonly MANIFEST_STORE = 'encrypted_manifest';

  private db: IDBDatabase | null = null;
  private catalogCache: VaultItemMeta[] = [];

  constructor() {
    this.initDatabase();
  }

  /**
   * Initializes local IndexedDB with dedicated object stores.
   */
  public async initDatabase(): Promise<IDBDatabase> {
    if (this.db) return this.db;

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(OpaqueBlobStore.DB_NAME, OpaqueBlobStore.DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(OpaqueBlobStore.CHUNKS_STORE)) {
          db.createObjectStore(OpaqueBlobStore.CHUNKS_STORE); // key: chunkId (UUID), value: ArrayBuffer
        }
        if (!db.objectStoreNames.contains(OpaqueBlobStore.MANIFEST_STORE)) {
          db.createObjectStore(OpaqueBlobStore.MANIFEST_STORE); // key: 'catalog', value: ArrayBuffer
        }
      };

      request.onsuccess = () => {
        this.db = request.result;
        auditLogger.log('SECURE', 'BlobStore', 'Opaque IndexedDB container initialized');
        resolve(this.db);
      };

      request.onerror = () => {
        auditLogger.log('ALERT', 'BlobStore', 'Failed to open local IndexedDB container', { error: request.error });
        reject(request.error);
      };
    });
  }

  /**
   * Stores an opaque encrypted chunk on disk under a random UUID.
   */
  public async saveChunk(chunkId: string, encryptedBuffer: ArrayBuffer): Promise<void> {
    const db = await this.initDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OpaqueBlobStore.CHUNKS_STORE, 'readwrite');
      const store = tx.objectStore(OpaqueBlobStore.CHUNKS_STORE);
      const req = store.put(encryptedBuffer, chunkId);

      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Retrieves an opaque chunk by its random UUID.
   */
  public async getChunk(chunkId: string): Promise<ArrayBuffer | null> {
    const db = await this.initDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OpaqueBlobStore.CHUNKS_STORE, 'readonly');
      const store = tx.objectStore(OpaqueBlobStore.CHUNKS_STORE);
      const req = store.get(chunkId);

      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Deletes an opaque chunk from disk.
   */
  public async deleteChunk(chunkId: string): Promise<void> {
    const db = await this.initDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OpaqueBlobStore.CHUNKS_STORE, 'readwrite');
      const store = tx.objectStore(OpaqueBlobStore.CHUNKS_STORE);
      const req = store.delete(chunkId);

      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Encrypts and saves the catalog manifest to disk.
   */
  public async persistCatalog(key: CryptoKey, catalog: VaultItemMeta[]): Promise<void> {
    const db = await this.initDatabase();
    this.catalogCache = [...catalog];

    const rawJson = JSON.stringify(catalog);
    const encryptedManifest = await CryptoEngine.encrypt(rawJson, key);

    return new Promise((resolve, reject) => {
      const tx = db.transaction(OpaqueBlobStore.MANIFEST_STORE, 'readwrite');
      const store = tx.objectStore(OpaqueBlobStore.MANIFEST_STORE);
      const req = store.put(encryptedManifest.combinedBuffer, 'catalog');

      req.onsuccess = () => {
        auditLogger.log('SECURE', 'BlobStore', `Catalog encrypted & saved (${catalog.length} items)`);
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Decrypts and loads the catalog manifest from disk.
   */
  public async loadCatalog(key: CryptoKey): Promise<VaultItemMeta[]> {
    const db = await this.initDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OpaqueBlobStore.MANIFEST_STORE, 'readonly');
      const store = tx.objectStore(OpaqueBlobStore.MANIFEST_STORE);
      const req = store.get('catalog');

      req.onsuccess = async () => {
        if (!req.result) {
          this.catalogCache = [];
          resolve([]);
          return;
        }

        try {
          const decryptedJson = await CryptoEngine.decryptToString(req.result, key);
          this.catalogCache = JSON.parse(decryptedJson) as VaultItemMeta[];
          auditLogger.log('SECURE', 'BlobStore', `Catalog decrypted in memory (${this.catalogCache.length} items)`);
          resolve(this.catalogCache);
        } catch (err) {
          reject(err);
        }
      };

      req.onerror = () => reject(req.error);
    });
  }

  public getCachedCatalog(): VaultItemMeta[] {
    return [...this.catalogCache];
  }

  /**
   * Stores an arbitrary encrypted record in the manifest store.
   */
  public async setRecord(key: string, buffer: ArrayBuffer): Promise<void> {
    const db = await this.initDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OpaqueBlobStore.MANIFEST_STORE, 'readwrite');
      const store = tx.objectStore(OpaqueBlobStore.MANIFEST_STORE);
      const req = store.put(buffer, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Retrieves an arbitrary record from the manifest store.
   */
  public async getRecord(key: string): Promise<ArrayBuffer | null> {
    const db = await this.initDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OpaqueBlobStore.MANIFEST_STORE, 'readonly');
      const store = tx.objectStore(OpaqueBlobStore.MANIFEST_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Deletes a record from the manifest store.
   */
  public async deleteRecord(key: string): Promise<void> {
    const db = await this.initDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OpaqueBlobStore.MANIFEST_STORE, 'readwrite');
      const store = tx.objectStore(OpaqueBlobStore.MANIFEST_STORE);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }
}

export const blobStore = new OpaqueBlobStore();
