/** Small synthesised sound effects, so there are no audio files to download. */
let ctx: AudioContext | null = null, noise: AudioBuffer | null = null;
export const sound = { on: true };
export function wakeAudio() {
  try {
    ctx ??= new AudioContext(); if (ctx.state !== 'running') void ctx.resume();
    if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  } catch { ctx = null; }
}
function tone(f: number, to: number, len: number, vol: number, type: OscillatorType = 'square', delay = 0) {
  if (!ctx || !sound.on) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
}
function crunch(freq: number, len: number, vol: number) {
  if (!ctx || !sound.on || !noise) return;
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq * (0.85 + Math.random() * 0.3); f.Q.value = 0.9;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(ctx.destination); s.start(t, Math.random() * 0.1, len);
}
export const sfx = {
  dig: (hard: boolean) => crunch(hard ? 2100 : 850, 0.07, 0.16),
  break: (hard: boolean) => { crunch(hard ? 1300 : 600, 0.17, 0.3); tone(hard ? 190 : 130, 60, 0.12, 0.07, 'triangle'); },
  place: () => { crunch(700, 0.06, 0.2); tone(210, 150, 0.07, 0.06, 'triangle'); },
  pickup: () => tone(640, 980, 0.08, 0.035),
  jump: () => tone(230, 420, 0.11, 0.03),
  craft: () => { tone(520, 540, 0.08, 0.04); tone(780, 800, 0.12, 0.04, 'square', 0.08); },
  no: () => tone(160, 110, 0.12, 0.04),
  tap: () => tone(420, 380, 0.04, 0.025),
};
