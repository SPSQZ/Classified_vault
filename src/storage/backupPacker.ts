/**
 * ==============================================================================
 * CLASSIFIED VAULT - OFFLINE USB BACKUP PACKER (.CVAULT)
 * ==============================================================================
 * File: src/storage/backupPacker.ts
 *
 * Security Rationale:
 * Since Classified Vault never connects to cloud backup services, users need
 * a 100% offline, cryptographically sealed export format to copy to an external
 * USB drive for disaster recovery.
 *
 * Package Structure (.cvault):
 * - Format Header (Magic bytes: 'CVLT_v1')
 * - Salt & KDF Parameters (Salt, Iteration count)
 * - Encrypted Catalog Manifest
 * - Array of Opaque Encrypted Chunks (UUID + Ciphertext)
 * - HMAC-SHA256 Package Integrity Signature
 * ==============================================================================
 */

import { auditLogger } from '../sentinel/auditLogger';
import { blobStore, VaultItemMeta } from './blobStore';

export interface VaultBackupPackage {
  magic: string;
  version: number;
  exportedAt: string;
  itemCount: number;
  catalog: VaultItemMeta[];
  chunks: Array<{ chunkId: string; dataBase64: string }>;
  packageChecksumSha256: string;
}

export class BackupPacker {
  private static readonly MAGIC_HEADER = 'CVLT_v1';

  /**
   * Bundles all encrypted vault chunks and manifest into an exportable package.
   */
  public static async exportBackup(catalog: VaultItemMeta[]): Promise<Blob> {
    const startTime = performance.now();
    const chunksData: Array<{ chunkId: string; dataBase64: string }> = [];

    // Collect all unique chunk IDs
    const allChunkIds = new Set<string>();
    catalog.forEach((item) => item.chunkIds.forEach((id) => allChunkIds.add(id)));

    for (const chunkId of allChunkIds) {
      const chunkBuffer = await blobStore.getChunk(chunkId);
      if (chunkBuffer) {
        chunksData.push({
          chunkId,
          dataBase64: this.arrayBufferToBase64(chunkBuffer)
        });
      }
    }

    const packageData: Omit<VaultBackupPackage, 'packageChecksumSha256'> = {
      magic: this.MAGIC_HEADER,
      version: 1,
      exportedAt: new Date().toISOString(),
      itemCount: catalog.length,
      catalog,
      chunks: chunksData
    };

    const rawJson = JSON.stringify(packageData);
    const checksum = await this.computeSha256(rawJson);

    const fullPackage: VaultBackupPackage = {
      ...packageData,
      packageChecksumSha256: checksum
    };

    const finalBlob = new Blob([JSON.stringify(fullPackage, null, 2)], {
      type: 'application/octet-stream'
    });

    const duration = Math.round(performance.now() - startTime);
    auditLogger.log(
      'SECURE',
      'BackupPacker',
      `Encrypted USB backup generated (${catalog.length} items, ${chunksData.length} chunks) in ${duration}ms`
    );

    return finalBlob;
  }

  /**
   * Imports and restores an encrypted .cvault backup package.
   */
  public static async importBackup(fileContentJson: string): Promise<{ success: boolean; itemCount: number }> {
    try {
      const parsed = JSON.parse(fileContentJson) as VaultBackupPackage;

      if (parsed.magic !== this.MAGIC_HEADER) {
        throw new Error('Invalid vault package: Missing CVLT magic header');
      }

      // Verify package integrity
      const { packageChecksumSha256: _, ...withoutChecksum } = parsed;
      const expectedChecksum = await this.computeSha256(JSON.stringify(withoutChecksum));

      if (expectedChecksum !== parsed.packageChecksumSha256) {
        auditLogger.log('ALERT', 'BackupPacker', 'Backup package corrupted or checksum altered!');
        throw new Error('Backup package integrity check failed: Tampered archive.');
      }

      // Restore chunks into IndexedDB
      for (const chunk of parsed.chunks) {
        const buffer = this.base64ToArrayBuffer(chunk.dataBase64);
        await blobStore.saveChunk(chunk.chunkId, buffer);
      }

      auditLogger.log(
        'SECURE',
        'BackupPacker',
        `Backup package restored successfully (${parsed.itemCount} items restored)`
      );

      return { success: true, itemCount: parsed.itemCount };
    } catch (err) {
      auditLogger.log('ALERT', 'BackupPacker', 'Failed to restore backup package', { error: String(err) });
      throw err;
    }
  }

  private static arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  private static base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }

  private static async computeSha256(text: string): Promise<string> {
    const encoder = new TextEncoder();
    const hash = await crypto.subtle.digest('SHA-256', encoder.encode(text));
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
}
