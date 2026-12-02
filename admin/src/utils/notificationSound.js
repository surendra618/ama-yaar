const STORAGE_KEY = 'ay_admin_audio_permission';

let audioCtx = null;
let chain = Promise.resolve();

function getAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  return audioCtx;
}

export function getAudioPermission() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function rememberPermission(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch (_) {}
}

function playChime() {
  const ctx = getAudioContext();
  if (!ctx) return Promise.resolve();

  const run = () => {
    const now = ctx.currentTime;
    [880, 1174].forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + index * 0.11;
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.07, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  };

  if (ctx.state === 'suspended') {
    return ctx.resume().then(run).catch(() => {});
  }
  run();
  return Promise.resolve();
}

export async function grantAudioPermission() {
  rememberPermission('granted');
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }
  await playChime();
}

export function denyAudioPermission() {
  rememberPermission('denied');
  stopOrderAlarm();
}

let alarmTimer = null;
let alarmRunning = false;

function playRingBurst() {
  const ctx = getAudioContext();
  if (!ctx) return Promise.resolve();

  const run = () => {
    const now = ctx.currentTime;
    [0, 0.16, 0.55, 0.71].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + offset;
      osc.type = 'square';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.13);
    });
  };

  if (ctx.state === 'suspended') {
    return ctx.resume().then(run).catch(() => {});
  }
  run();
  return Promise.resolve();
}

export function startOrderAlarm() {
  if (getAudioPermission() !== 'granted' || alarmRunning) return;
  alarmRunning = true;

  const tick = () => {
    if (!alarmRunning) return;
    playRingBurst();
    alarmTimer = setTimeout(tick, 1500);
  };
  tick();
}

export function stopOrderAlarm() {
  alarmRunning = false;
  if (alarmTimer) {
    clearTimeout(alarmTimer);
    alarmTimer = null;
  }
}

export function isOrderAlarmRunning() {
  return alarmRunning;
}

export function playNotificationSound() {
  if (getAudioPermission() !== 'granted') return;
  chain = chain
    .then(() => playChime())
    .then(() => new Promise((resolve) => setTimeout(resolve, 280)))
    .catch(() => {});
}
