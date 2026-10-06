/**
 * ==============================================================================
 * CLASSIFIED VAULT - MORSE BLINK SEQUENCE DETECTOR
 * ==============================================================================
 * File: src/verification/morseBlinkDetector.ts
 *
 * Security Rationale:
 * Converts involuntary or rhythmic eye blinks into a dynamic knowledge factor.
 * Even if an attacker uses a deepfake or holds up an image, they do not know
 * the user's secret cadence (dot vs dash).
 *
 * Anti-Coercion / Duress Protection:
 * Supports TWO distinct codes:
 * 1. REAL RECOVERY CODE (e.g., ".-." = R) -> Unlocks genuine vault
 * 2. DURESS CODE (e.g., "---" = O) -> Silently unseals decoy vault or locks computer
 * ==============================================================================
 */

import { auditLogger } from '../sentinel/auditLogger';

export type MorseSymbol = '.' | '-';

export interface MorseSequenceResult {
  sequence: string;
  matched: boolean;
  isDuress: boolean;
}

export class MorseBlinkDetector {
  // Timing thresholds in milliseconds
  private static readonly DOT_MAX_MS = 350;
  private static readonly DASH_MIN_MS = 400;
  private static readonly SUBMISSION_TIMEOUT_MS = 2500;

  // Enrolled sequences
  private secretCode: string = '.-.';  // Default: Dot-Dash-Dot ("R" for Recovery)
  private duressCode: string = '---';  // Default: Dash-Dash-Dash (Duress signal)

  private currentBuffer: MorseSymbol[] = [];
  private submissionTimer: number | null = null;
  private onSequenceEvaluatedCallbacks: Array<(result: MorseSequenceResult) => void> = [];
  private onBufferChangeCallbacks: Array<(symbols: MorseSymbol[]) => void> = [];

  constructor() {
    this.reset();
  }

  /**
   * Configures custom secret sequences.
   */
  public setCodes(recoveryCode: string, duressCode: string): void {
    this.secretCode = recoveryCode;
    this.duressCode = duressCode;
    auditLogger.log('INFO', 'MorseBlinkDetector', 'Secret blink cadence patterns updated');
  }

  /**
   * Feeds a blink duration to be classified and appended.
   */
  public registerBlink(durationMs: number): void {
    let symbol: MorseSymbol;

    if (durationMs <= MorseBlinkDetector.DOT_MAX_MS) {
      symbol = '.';
    } else if (durationMs >= MorseBlinkDetector.DASH_MIN_MS) {
      symbol = '-';
    } else {
      symbol = '.'; // Ambiguous mid-duration defaults to dot
    }

    this.currentBuffer.push(symbol);
    this.notifyBuffer();

    auditLogger.log('INFO', 'MorseBlinkDetector', `Morse symbol classified: '${symbol}' (${durationMs}ms)`);

    // Reset submission timeout
    if (this.submissionTimer !== null) {
      window.clearTimeout(this.submissionTimer);
    }

    this.submissionTimer = window.setTimeout(() => {
      this.evaluateBuffer();
    }, MorseBlinkDetector.SUBMISSION_TIMEOUT_MS);
  }

  /**
   * Evaluates the completed buffer against the enrolled recovery and duress codes.
   */
  public evaluateBuffer(): MorseSequenceResult {
    const rawSeq = this.currentBuffer.join('');
    const isMatched = rawSeq === this.secretCode;
    const isDuress = rawSeq === this.duressCode;

    const result: MorseSequenceResult = {
      sequence: rawSeq,
      matched: isMatched,
      isDuress: isDuress
    };

    if (isDuress) {
      auditLogger.log('ALERT', 'MorseBlinkDetector', 'DURESS BLINK SIGNAL DETECTED: Triggering silent decoy protocol!');
    } else if (isMatched) {
      auditLogger.log('SECURE', 'MorseBlinkDetector', 'Recovery blink cadence matched successfully');
    } else {
      auditLogger.log('WARNING', 'MorseBlinkDetector', `Unrecognized blink cadence: ${rawSeq}`);
    }

    this.onSequenceEvaluatedCallbacks.forEach((cb) => cb(result));
    this.reset();

    return result;
  }

  public reset(): void {
    this.currentBuffer = [];
    if (this.submissionTimer !== null) {
      window.clearTimeout(this.submissionTimer);
      this.submissionTimer = null;
    }
    this.notifyBuffer();
  }

  public getBuffer(): MorseSymbol[] {
    return [...this.currentBuffer];
  }

  public onBufferChange(callback: (symbols: MorseSymbol[]) => void): () => void {
    this.onBufferChangeCallbacks.push(callback);
    return () => {
      this.onBufferChangeCallbacks = this.onBufferChangeCallbacks.filter((cb) => cb !== callback);
    };
  }

  public onSequenceEvaluated(callback: (result: MorseSequenceResult) => void): () => void {
    this.onSequenceEvaluatedCallbacks.push(callback);
    return () => {
      this.onSequenceEvaluatedCallbacks = this.onSequenceEvaluatedCallbacks.filter((cb) => cb !== callback);
    };
  }

  private notifyBuffer(): void {
    this.onBufferChangeCallbacks.forEach((cb) => cb([...this.currentBuffer]));
  }
}

export const morseDetector = new MorseBlinkDetector();
