/**
 * ==============================================================================
 * CLASSIFIED VAULT - ENCRYPTED IN-MEMORY FULL-TEXT SEARCH
 * ==============================================================================
 * File: src/storage/searchIndex.ts
 *
 * Security Rationale:
 * Searching inside encrypted vaults poses a major leak hazard if search indexes
 * are written to disk.
 *
 * How This Defends:
 * The inverted search index lives STRICTLY in volatile RAM. It is built when
 * the catalog is decrypted and wiped to 0 bytes the instant the vault locks.
 * No search term or keyword is ever stored on disk.
 * ==============================================================================
 */

import { VaultItemMeta } from './blobStore';

export interface SearchResult {
  item: VaultItemMeta;
  score: number;
  matchedTokens: string[];
}

export class InMemorySearchIndex {
  // Inverted index mapping token -> Set of item IDs
  private index: Map<string, Set<string>> = new Map();
  private itemMap: Map<string, VaultItemMeta> = new Map();

  /**
   * Builds or updates the in-memory index from decrypted items.
   */
  public buildIndex(items: VaultItemMeta[]): void {
    this.clear();

    for (const item of items) {
      this.itemMap.set(item.id, item);

      // Tokenize name, tags, and mime type
      const textToTokenize = `${item.name} ${item.tags.join(' ')} ${item.mimeType}`;
      const tokens = this.tokenize(textToTokenize);

      for (const token of tokens) {
        if (!this.index.has(token)) {
          this.index.set(token, new Set());
        }
        this.index.get(token)!.add(item.id);
      }
    }
  }

  /**
   * Executes a real-time full-text search against the volatile RAM index.
   *
   * @param query - User search string (e.g. "finance report 2025")
   * @returns Array of SearchResult ranked by match relevance
   */
  public search(query: string): SearchResult[] {
    const queryTokens = this.tokenize(query);
    if (queryTokens.length === 0) {
      // If empty query, return all items
      return Array.from(this.itemMap.values()).map((item) => ({
        item,
        score: 1,
        matchedTokens: []
      }));
    }

    const itemScores: Map<string, { score: number; matchedTokens: string[] }> = new Map();

    for (const qToken of queryTokens) {
      // Find matching tokens in index (exact or prefix match)
      for (const [indexedToken, itemIds] of this.index.entries()) {
        if (indexedToken.startsWith(qToken) || indexedToken.includes(qToken)) {
          const matchWeight = indexedToken === qToken ? 2.0 : 1.0;

          for (const itemId of itemIds) {
            if (!itemScores.has(itemId)) {
              itemScores.set(itemId, { score: 0, matchedTokens: [] });
            }
            const record = itemScores.get(itemId)!;
            record.score += matchWeight;
            if (!record.matchedTokens.includes(qToken)) {
              record.matchedTokens.push(qToken);
            }
          }
        }
      }
    }

    // Convert to sorted results array
    const results: SearchResult[] = [];
    for (const [itemId, data] of itemScores.entries()) {
      const item = this.itemMap.get(itemId);
      if (item) {
        results.push({
          item,
          score: data.score,
          matchedTokens: data.matchedTokens
        });
      }
    }

    return results.sort((a, b) => b.score - a.score);
  }

  /**
   * Sanitizes and extracts alphanumeric tokens from text.
   */
  private tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^\w\s-]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 1);
  }

  /**
   * Flushes the entire search index from memory on vault lock.
   */
  public clear(): void {
    this.index.clear();
    this.itemMap.clear();
  }
}

export const searchIndex = new InMemorySearchIndex();
