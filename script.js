const ambientAudio = document.getElementById('ambientAudio');
const volumeSlider = document.getElementById('volumeSlider');
const volumeValue = document.getElementById('volumeValue');
const settingsVolumeSlider = document.getElementById('settingsVolumeSlider');
const settingsVolumeValue = document.getElementById('settingsVolumeValue');
const muteBtn = document.getElementById('muteBtn');
const settingsMuteBtn = document.getElementById('settingsMuteBtn');
const speakerOn = document.getElementById('speakerOn');
const speakerOff = document.getElementById('speakerOff');
const toast = document.getElementById('toast');
const settingsBtn = document.getElementById('settingsBtn');
const settingsModal = document.getElementById('settingsModal');
const settingsBackdrop = document.getElementById('settingsBackdrop');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
const backSettingsBtn = document.getElementById('backSettingsBtn');
const gridToggleBtn = document.getElementById('gridToggleBtn');
const glowToggleBtn = document.getElementById('glowToggleBtn');
const radarToggleBtn = document.getElementById('radarToggleBtn');
const droneToggleBtn = document.getElementById('droneToggleBtn');
const difficultySelect = document.getElementById('difficultySelect');
const grid = document.querySelector('.grid');
const glows = document.querySelectorAll('.glow-orb');

let previousVolume = 1;
let clickVolume = 0.14;

let state = {
  gridAnimation: true,
  glowEffects: true,
  radarDefault: true,
  droneEnabled: true,
  difficulty: 'Normal'
};

function getAudioCtx() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  const ctx = window.__gxAudioCtx || new AudioContextClass();
  window.__gxAudioCtx = ctx;
  return ctx;
}

function createBeep(freq = 620, duration = 0.07, type = 'sine', volume = 0.07) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume();

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.value = volume * (ambientAudio.muted ? 0 : ambientAudio.volume || 1);

  osc.connect(gain);
  gain.connect(ctx.destination);

  const now = ctx.currentTime;
  gain.gain.setValueAtTime(volume * (ambientAudio.muted ? 0 : ambientAudio.volume || 1), now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.start(now);
  osc.stop(now + duration);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');

  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 1800);
}

function syncVolumeUI() {
  const visibleVolume = Math.round((ambientAudio.muted ? 0 : ambientAudio.volume) * 100);
  volumeValue.textContent = visibleVolume + '%';
  settingsVolumeValue.textContent = visibleVolume + '%';
  volumeSlider.value = visibleVolume;
  settingsVolumeSlider.value = visibleVolume;
}

function updateSpeakerUI() {
  const isMuted = ambientAudio.muted || ambientAudio.volume === 0;

  speakerOn.style.display = isMuted ? 'none' : 'block';
  speakerOff.style.display = isMuted ? 'block' : 'none';

  muteBtn.classList.toggle('muted', isMuted);

  settingsMuteBtn.textContent = isMuted ? 'On' : 'Off';
  settingsMuteBtn.classList.toggle('active', isMuted);

  syncVolumeUI();
}

function setVolume(value) {
  const normalized = Math.max(0, Math.min(1, value / 100));
  ambientAudio.volume = normalized;
  ambientAudio.muted = normalized === 0;

  if (normalized > 0) {
    previousVolume = normalized;
  }

  updateSpeakerUI();
}

function toggleMute() {
  if (ambientAudio.muted || ambientAudio.volume === 0) {
    ambientAudio.muted = false;
    ambientAudio.volume = previousVolume > 0 ? previousVolume : 1;
    updateSpeakerUI();
    createBeep(800, 0.08, 'triangle', clickVolume);
    showToast('Audio unmuted');
  } else {
    previousVolume = ambientAudio.volume > 0 ? ambientAudio.volume : previousVolume;
    ambientAudio.muted = true;
    updateSpeakerUI();
    showToast('Audio muted');
  }
}

function tryStartAudio() {
  ambientAudio.play().catch(() => {});
  const ctx = getAudioCtx();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function saveSettingsToStorage() {
  const settingsData = {
    difficulty: state.difficulty,
    radarDefault: state.radarDefault,
    droneEnabled: state.droneEnabled,
    gridAnimation: state.gridAnimation,
    glowEffects: state.glowEffects,
    volume: ambientAudio.muted ? 0 : Math.round((ambientAudio.volume || 1) * 100)
  };
  localStorage.setItem('gridlockSettings', JSON.stringify(settingsData));
}

function loadSettingsFromStorage() {
  const raw = localStorage.getItem('gridlockSettings');
  if (!raw) return;

  try {
    const saved = JSON.parse(raw);

    if (saved.difficulty) {
      state.difficulty = saved.difficulty;
    }
    if (typeof saved.radarDefault === 'boolean') {
      state.radarDefault = saved.radarDefault;
    }
    if (typeof saved.droneEnabled === 'boolean') {
      state.droneEnabled = saved.droneEnabled;
    }
    if (typeof saved.gridAnimation === 'boolean') {
      state.gridAnimation = saved.gridAnimation;
    }
    if (typeof saved.glowEffects === 'boolean') {
      state.glowEffects = saved.glowEffects;
    }
    if (typeof saved.volume === 'number') {
      setVolume(saved.volume);
    }
  } catch (error) {
    console.warn('Could not load saved settings.', error);
  }
}

function setToggleButton(btn, active) {
  btn.classList.toggle('active', active);
  btn.textContent = active ? 'On' : 'Off';
}

function applyVisualSettings() {
  grid.classList.toggle('paused', !state.gridAnimation);
  glows.forEach((el) => el.classList.toggle('hidden-glow', !state.glowEffects));

  setToggleButton(gridToggleBtn, state.gridAnimation);
  setToggleButton(glowToggleBtn, state.glowEffects);
  setToggleButton(radarToggleBtn, state.radarDefault);
  setToggleButton(droneToggleBtn, state.droneEnabled);

  if (difficultySelect) {
    difficultySelect.value = state.difficulty;
  }
}

function openSettings() {
  settingsModal.classList.remove('hidden');
  settingsModal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  createBeep(560, 0.05, 'square', 0.06);
}

function closeSettings() {
  settingsModal.classList.add('hidden');
  settingsModal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = 'hidden';
}

volumeSlider.addEventListener('input', (e) => {
  setVolume(Number(e.target.value));
  tryStartAudio();
});

settingsVolumeSlider.addEventListener('input', (e) => {
  setVolume(Number(e.target.value));
  tryStartAudio();
});

muteBtn.addEventListener('click', toggleMute);
settingsMuteBtn.addEventListener('click', toggleMute);

settingsBtn.addEventListener('click', () => {
  tryStartAudio();
  openSettings();
});

settingsBackdrop.addEventListener('click', closeSettings);
closeSettingsBtn.addEventListener('click', closeSettings);
backSettingsBtn.addEventListener('click', closeSettings);

saveSettingsBtn.addEventListener('click', () => {
  state.difficulty = difficultySelect.value;
  saveSettingsToStorage();
  createBeep(760, 0.08, 'triangle', clickVolume);
  showToast('Settings saved');
  closeSettings();
});

gridToggleBtn.addEventListener('click', () => {
  state.gridAnimation = !state.gridAnimation;
  applyVisualSettings();
  createBeep(600, 0.05, 'triangle', 0.05);
});

glowToggleBtn.addEventListener('click', () => {
  state.glowEffects = !state.glowEffects;
  applyVisualSettings();
  createBeep(600, 0.05, 'triangle', 0.05);
});

radarToggleBtn.addEventListener('click', () => {
  state.radarDefault = !state.radarDefault;
  applyVisualSettings();
  createBeep(600, 0.05, 'triangle', 0.05);
});

droneToggleBtn.addEventListener('click', () => {
  state.droneEnabled = !state.droneEnabled;
  applyVisualSettings();
  createBeep(520, 0.06, 'sawtooth', 0.05);
});

window.addEventListener('load', () => {
  setVolume(100);
  loadSettingsFromStorage();
  tryStartAudio();
  setTimeout(tryStartAudio, 300);
  setTimeout(tryStartAudio, 1000);
  applyVisualSettings();
});

document.addEventListener('click', () => {
  tryStartAudio();
}, { once: true });

document.getElementById('startBtn').addEventListener('click', () => {
  state.difficulty = difficultySelect.value;
  saveSettingsToStorage();
  tryStartAudio();
  createBeep(760, 0.09, 'triangle', clickVolume);
  setTimeout(() => createBeep(980, 0.06, 'triangle', 0.10), 80);
  showToast('Loading 3D scene...');
  setTimeout(() => {
    window.location.href = 'game.html';
  }, 260);
});

document.getElementById('exitBtn').addEventListener('click', () => {
  tryStartAudio();
  createBeep(320, 0.08, 'sawtooth', clickVolume);
  setTimeout(() => createBeep(220, 0.09, 'sawtooth', 0.10), 80);
  showToast('Browser may block tab closing');
  setTimeout(() => window.close(), 220);
});

updateSpeakerUI();
