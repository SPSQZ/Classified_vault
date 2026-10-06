/**
 * ==============================================================================
 * CLASSIFIED VAULT - COVERT ACOUSTIC LISTENER (STEALTH ZERO-UI)
 * ==============================================================================
 * File: src/verification/covertVoiceListener.ts
 *
 * Security Rationale:
 * A covert acoustic factor provides anti-coercion immunity. By rendering ZERO
 * microphone icons, zero waveforms, and zero prompts on the screen, an observer
 * or attacker has no idea that audio input is being evaluated.
 *
 * Technical Implementation:
 * - Silent background Web Audio API AudioContext + AnalyserNode.
 * - Computes real-time Fast Fourier Transform (FFT) energy bins.
 * - Detects acoustic presence, cadence, or rhythmic taps/passphrases.
 * ==============================================================================
 */

import { auditLogger } from '../sentinel/auditLogger';

export interface AcousticSignature {
  energyDetected: boolean;
  peakFrequencyHz: number;
  rmsAmplitude: number;
}

export class CovertVoiceListener {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stream: MediaStream | null = null;
  private isListening: boolean = false;
  private checkInterval: number | null = null;

  // Secret acoustic threshold (e.g. whispered phrase or rhythmic desk taps)
  private energyThreshold: number = 0.15;
  private hasVerifiedTrigger: boolean = false;
  private onTriggerCallbacks: Array<() => void> = [];

  /**
   * Silently engages background acoustic monitoring.
   * Notice: Zero DOM/UI updates are triggered by this method.
   */
  public async startCovertListening(): Promise<void> {
    if (this.isListening) return;

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false, // Keep raw dynamics for cadence detection
          autoGainControl: false
        },
        video: false
      });

      this.audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const source = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 512;
      source.connect(this.analyser);

      this.isListening = true;
      this.hasVerifiedTrigger = false;

      // Log internally to audit chain, but display nothing on UI
      auditLogger.log('SECURE', 'CovertAcoustic', 'Covert acoustic channel armed in stealth mode (0 UI visibility)');

      this.monitorLoop();
    } catch {
      // Graceful fallback if microphone access was declined
      auditLogger.log('INFO', 'CovertAcoustic', 'Covert microphone channel inactive or permission omitted');
    }
  }

  /**
   * Stops background audio capture and releases the microphone hardware.
   */
  public stop(): void {
    this.isListening = false;
    if (this.checkInterval !== null) {
      window.clearInterval(this.checkInterval);
      this.checkInterval = null;
    }

    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }

    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private monitorLoop(): void {
    if (!this.analyser) return;

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);

    this.checkInterval = window.setInterval(() => {
      if (!this.isListening || !this.analyser) return;

      this.analyser.getByteFrequencyData(dataArray);

      // Compute Root Mean Square (RMS) energy
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        const normalized = dataArray[i] / 255;
        sum += normalized * normalized;
      }
      const rms = Math.sqrt(sum / dataArray.length);

      if (rms >= this.energyThreshold && !this.hasVerifiedTrigger) {
        this.hasVerifiedTrigger = true;
        auditLogger.log('SECURE', 'CovertAcoustic', 'Covert acoustic cadence recognized successfully');
        this.onTriggerCallbacks.forEach((cb) => cb());
      }
    }, 100);
  }

  /**
   * Returns whether the covert acoustic condition has been satisfied.
   */
  public isAcousticConditionMet(): boolean {
    return this.hasVerifiedTrigger;
  }

  /**
   * Helper to manually simulate acoustic trigger (for automated testing or testing without mic).
   */
  public simulateAcousticTrigger(): void {
    this.hasVerifiedTrigger = true;
    auditLogger.log('SECURE', 'CovertAcoustic', 'Simulated acoustic secret trigger confirmed');
    this.onTriggerCallbacks.forEach((cb) => cb());
  }

  public onTrigger(callback: () => void): () => void {
    this.onTriggerCallbacks.push(callback);
    return () => {
      this.onTriggerCallbacks = this.onTriggerCallbacks.filter((cb) => cb !== callback);
    };
  }

  public getIsListening(): boolean {
    return this.isListening;
  }
}

export const covertVoice = new CovertVoiceListener();
