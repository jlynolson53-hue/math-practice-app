/**
 * 音效（Web Audio 合成，无需外部音频文件）与震动（navigator.vibrate）反馈
 */

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  peakGain = 0.16
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

function vibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore on unsupported platforms
    }
  }
}

export function triggerCorrectFeedback(
  combo: number,
  opts: { sound: boolean; vibrate: boolean }
) {
  const isMilestone = combo > 0 && (combo === 3 || combo === 5 || combo % 10 === 0);

  if (opts.sound) {
    if (isMilestone) {
      // Celebratory triad arpeggio
      playTone(523.25, 0, 0.14, 'triangle', 0.18); // C5
      playTone(659.25, 0.09, 0.14, 'triangle', 0.18); // E5
      playTone(783.99, 0.18, 0.16, 'triangle', 0.2); // G5
      playTone(1046.5, 0.28, 0.26, 'triangle', 0.22); // C6
    } else {
      // Crisp ascending dyad
      playTone(587.33, 0, 0.11, 'triangle', 0.16); // D5
      playTone(880.0, 0.08, 0.18, 'triangle', 0.18); // A5
    }
  }

  if (opts.vibrate) {
    vibrate(isMilestone ? [30, 40, 30, 40, 70] : [25]);
  }
}

export function triggerWrongFeedback(opts: { sound: boolean; vibrate: boolean }) {
  if (opts.sound) {
    playTone(220, 0, 0.16, 'sawtooth', 0.09);
    playTone(175, 0.12, 0.22, 'sawtooth', 0.08);
  }
  if (opts.vibrate) {
    vibrate([45, 35, 45]);
  }
}

export function triggerTapFeedback(opts: { sound: boolean; vibrate: boolean }) {
  if (opts.sound) {
    playTone(440, 0, 0.04, 'sine', 0.06);
  }
  if (opts.vibrate) {
    vibrate(10);
  }
}
