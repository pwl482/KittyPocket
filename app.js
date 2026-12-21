/**
 * KittyPocket — Pure Vanilla ES6+ Virtual Cat PWA
 * Procedural pixel-art sprites, real-time & offline progression,
 * alternating 10s mini-games, Web Audio 8-bit synth, and offline PWA support.
 */

const STORAGE_KEY = 'nekopocket_state_v1';
const TODO_STORAGE_KEY = 'nekopocket_todos_v1';
const MAX_OFFLINE_SECONDS = 14 * 24 * 60 * 60; // Cap offline decay at 14 days
const FRIEND_VISIT_TIMEOUT_SECONDS = 6 * 60 * 60; // Friend heads home after 6h away
const MAX_MESSES = 4;

const FRIEND_NAMES = [
  'Miso',
  'Yuzu',
  'Nori',
  'Pepper',
  'Tofu',
  'Kiko',
  'Clover',
  'Sesame',
  'Bramble',
  'Pip',
];

const PARK_DISCOVERIES = [
  'Caught a butterfly!',
  'Found a shiny leaf!',
  'Sniffed a daisy!',
  'Chased a sunbeam!',
  'Spotted a tiny ladybug!',
];

// Coat palettes tuned for crisp readability against the olive LCD (#A4B082)
const COAT_PALETTES = {
  ginger: {
    label: 'Ginger',
    main: '#D97B29',
    accent: '#9C4814',
    belly: '#F6E5C6',
    ink: '#1E2914',
    blush: '#D95D43',
    nose: '#D95D43',
  },
  tuxedo: {
    label: 'Tuxedo',
    main: '#242B1E',
    accent: '#151A11',
    belly: '#F1F3E4',
    ink: '#14190F',
    blush: '#D95D43',
    nose: '#E48974',
  },
  calico: {
    label: 'Calico',
    main: '#F2EEDF',
    accent: '#D97B29',
    patch2: '#2B3124',
    belly: '#F9F7EE',
    ink: '#1E2914',
    blush: '#D95D43',
    nose: '#E07A62',
  },
  gray: {
    label: 'Tabby',
    main: '#7A8373',
    accent: '#464E40',
    belly: '#DFE4D3',
    ink: '#1E2914',
    blush: '#D95D43',
    nose: '#C46858',
  },
};

const NIGHT_COAT = {
  main: '#7E8F69',
  accent: '#5C6C4A',
  patch2: '#4B593B',
  belly: '#C7D6AE',
  ink: '#1B2314',
  blush: '#B87462',
  nose: '#C78A78',
};

// 16x14 Pixel Cat Sprite Templates
// Legend:
// . = transparent
// M = main fur, A = accent/stripe, P = patch2 (calico falls back to accent), B = belly/muzzle
// O = outline/ink, E = eye, W = eye highlight, N = nose, C = cheek blush
const SPRITE_STANDING = [
  '..OO........OO..',
  '.OAMO......OMAO.',
  '.OMMO.OOOO.OMMO.',
  '.OMMMMMMMMMMMMO.',
  '.OMAMMMMMMMMAMO.',
  '.OMEEMMMMMMEEMO.',
  '.OCMMBBNBBBMCCO.',
  '..OMBBBBBBBBMO..',
  '...OOBBBBBBOO...',
  '..OMMBBBBBBMO...',
  '.OAMMBBBBBBMO...',
  '.OMMMBBBBBBMMO..',
  '..OOMMOBBOOMOO..',
  '...OOBO..OBOO...',
];

const SPRITE_EATING = [
  '................',
  '................',
  '...OO......OO...',
  '..OAMO....OMAO..',
  '..OMMO.OO.OMMO..',
  '.OMMMMMMMMMMMMO.',
  '.OMEMMMMMMMMEMO.',
  '.OCMBBBNBBBMMCO.',
  '..OMBBBBBBBBMO..',
  '.OAMMBBBBBBMO...',
  '.OMMMBBBBBBMMO..',
  '..OOMMOBBOOMOO..',
  '...OOBO..OBOO...',
  '................',
];

const SPRITE_SLEEPING = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '...OO......OO...',
  '..OAMO.OO.OMAO..',
  '.OMMMMMMMMMMMMO.',
  '.OMMEEMMMMEEMMO.',
  '.OMMBBBNBBBBMMO.',
  '.OAMMMMMMMMMMMO.',
  '.OMMMMMMMMMMMMO.',
  '..OOOOOOOOOOOO..',
  '................',
];

const SPRITE_POUNCE = [
  '..OO........OO..',
  '.OAMO......OMAO.',
  '.OMMO.OOOO.OMMO.',
  '.OMMMMMMMMMMMMO.',
  '.OMAMMMMMMMMAMO.',
  '.OMEEMMMMMMEEMO.',
  '.OCMMBBNBBBMCCO.',
  '..OMBBBBBBBBMO..',
  '.OOMMBBBBBBMOO..',
  '.OAMMBBBBBBMO...',
  '..OMMBBBBBBMO...',
  '..OO.OOBBOO.OO..',
  '.OBO........OBO.',
  '................',
];

// ==========================================
// Procedural 8-Bit Web Audio Synthesizer
// ==========================================
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  playTone({ freq = 440, endFreq = null, type = 'square', duration = 0.08, gain = 0.07, delay = 0 }) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  beep() {
    this.playTone({ freq: 620, endFreq: 760, type: 'square', duration: 0.055, gain: 0.045 });
  }

  meow() {
    this.playTone({ freq: 520, endFreq: 860, type: 'triangle', duration: 0.11, gain: 0.09 });
    this.playTone({ freq: 860, endFreq: 590, type: 'triangle', duration: 0.14, gain: 0.08, delay: 0.1 });
  }

  purr() {
    this.playTone({ freq: 82, endFreq: 96, type: 'sawtooth', duration: 0.09, gain: 0.03 });
    this.playTone({ freq: 94, endFreq: 76, type: 'triangle', duration: 0.11, gain: 0.04, delay: 0.09 });
  }

  eat() {
    this.playTone({ freq: 392, type: 'square', duration: 0.07, gain: 0.05 });
    this.playTone({ freq: 523, type: 'square', duration: 0.07, gain: 0.05, delay: 0.09 });
    this.playTone({ freq: 659, type: 'square', duration: 0.11, gain: 0.055, delay: 0.18 });
  }

  clean() {
    this.playTone({ freq: 340, endFreq: 980, type: 'triangle', duration: 0.16, gain: 0.07 });
    this.playTone({ freq: 784, endFreq: 1174, type: 'square', duration: 0.12, gain: 0.04, delay: 0.12 });
  }

  hit() {
    this.playTone({ freq: 740, endFreq: 1120, type: 'square', duration: 0.075, gain: 0.055 });
  }

  win() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      this.playTone({ freq: n, type: 'square', duration: 0.09, gain: 0.055, delay: idx * 0.08 });
    });
  }

  sleepToggle(isSleeping) {
    if (isSleeping) {
      this.playTone({ freq: 523, type: 'triangle', duration: 0.12, gain: 0.06 });
      this.playTone({ freq: 392, type: 'triangle', duration: 0.16, gain: 0.06, delay: 0.11 });
    } else {
      this.playTone({ freq: 392, type: 'triangle', duration: 0.1, gain: 0.06 });
      this.playTone({ freq: 587, type: 'triangle', duration: 0.14, gain: 0.06, delay: 0.09 });
    }
  }

  nope() {
    this.playTone({ freq: 210, endFreq: 165, type: 'square', duration: 0.12, gain: 0.05 });
  }
}

// ==========================================
// State & Persistence
// ==========================================
function createDefaultState() {
  return {
    adopted: false,
    name: 'Mochi',
    coat: 'ginger',
    stats: {
      hunger: 82,
      happiness: 84,
      energy: 88,
      cleanliness: 92,
    },
    lightsOff: false,
    scene: 'home', // 'home' | 'park'
    friend: null, // { name, coat, since } | null
    messes: [],
    lastMiniGame: Math.random() < 0.5 ? 'laser' : 'yarn',
    careSeconds: 0,
    muted: false,
    lastUpdated: Date.now(),
  };
}

function clampStat(val) {
  return Math.max(0, Math.min(100, val));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const base = createDefaultState();
    return {
      ...base,
      ...parsed,
      stats: {
        ...base.stats,
        ...(parsed.stats || {}),
      },
      messes: Array.isArray(parsed.messes) ? parsed.messes.slice(0, MAX_MESSES) : [],
      scene: parsed.scene === 'park' ? 'park' : 'home',
      friend:
        parsed.friend && typeof parsed.friend.name === 'string' && COAT_PALETTES[parsed.friend.coat]
          ? {
              name: parsed.friend.name.slice(0, 12),
              coat: parsed.friend.coat,
              since: Number(parsed.friend.since) || Date.now(),
            }
          : null,
    };
  } catch {
    return createDefaultState();
  }
}

function saveState(state) {
  try {
    state.lastUpdated = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota / private browsing storage restrictions gracefully
  }
}

// ==========================================
// Main Application Controller
// ==========================================
const audio = new SoundEngine();
let state = loadState();
audio.setMuted(state.muted);

// DOM Elements
const lcdScreen = document.getElementById('lcd-screen');
const lcdHud = document.getElementById('lcd-hud');
const minigameHud = document.getElementById('minigame-hud');
const minigameTitle = document.getElementById('minigame-title');
const minigameScoreEl = document.getElementById('minigame-score');
const minigameTimerEl = document.getElementById('minigame-timer');
const petCanvas = document.getElementById('pet-canvas');
const petCtx = petCanvas.getContext('2d');
const previewCanvas = document.getElementById('preview-canvas');
const previewCtx = previewCanvas.getContext('2d');

const onboardingScreen = document.getElementById('onboarding-screen');
const onboardingForm = document.getElementById('onboarding-form');
const catNameInput = document.getElementById('cat-name-input');
const coatButtons = Array.from(document.querySelectorAll('.coat-btn'));

const petIdentityBtn = document.getElementById('pet-identity-btn');
const petNameLabel = document.getElementById('pet-name-label');
const petStageLabel = document.getElementById('pet-stage-label');
const moodReadout = document.getElementById('mood-readout');
const lcdToast = document.getElementById('lcd-toast');
const petHint = document.getElementById('pet-hint');
const offlineBanner = document.getElementById('offline-banner');

const btnFeed = document.getElementById('btn-feed');
const btnPlay = document.getElementById('btn-play');
const btnLights = document.getElementById('btn-lights');
const lightsBtnLabel = document.getElementById('lights-btn-label');
const btnClean = document.getElementById('btn-clean');
const btnOuting = document.getElementById('btn-outing');
const outingBtnLabel = document.getElementById('outing-btn-label');
const btnFriend = document.getElementById('btn-friend');
const friendBtnLabel = document.getElementById('friend-btn-label');

// Mode Switch & To-Do Companion Elements
const tabPet = document.getElementById('tab-pet');
const tabTodo = document.getElementById('tab-todo');
const todoTabCount = document.getElementById('todo-tab-count');
const todoScreen = document.getElementById('todo-screen');
const todoSummary = document.getElementById('todo-summary');
const todoForm = document.getElementById('todo-form');
const todoInput = document.getElementById('todo-input');
const todoList = document.getElementById('todo-list');
const todoEmpty = document.getElementById('todo-empty');
const todoImportFile = document.getElementById('todo-import-file');
const petControlDeck = document.getElementById('pet-control-deck');
const todoControlDeck = document.getElementById('todo-control-deck');
const btnTodoImport = document.getElementById('btn-todo-import');
const btnTodoExport = document.getElementById('btn-todo-export');
const btnTodoClear = document.getElementById('btn-todo-clear');

const muteBtn = document.getElementById('mute-btn');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');
const pwaInstallBtn = document.getElementById('pwa-install-btn');
const iosInstallModal = document.getElementById('ios-install-modal');
const iosModalClose = document.getElementById('ios-modal-close');

const petSettingsModal = document.getElementById('pet-settings-modal');
const renameForm = document.getElementById('rename-form');
const renameInput = document.getElementById('rename-input');
const settingsCancelBtn = document.getElementById('settings-cancel-btn');
const resetPetBtn = document.getElementById('reset-pet-btn');

// Runtime Transient Visual State
let activeTab = 'pet'; // 'pet' | 'todo'
let selectedOnboardingCoat = state.coat || 'ginger';
let toastTimeout = null;
let hintTimeout = null;
let lastPurrTime = 0;
let lastPetStatTime = 0;
let lastFriendHeartTime = 0;
let isPointerDownOnCat = false;

const anim = {
  catXRatio: 0.5,
  targetXRatio: 0.5,
  friendXRatio: 0.72,
  friendTargetXRatio: 0.72,
  friendPetTimer: 0,
  butterfly: null, // { x, y, vx, vy, phase, timer }
  foodAnim: null, // { yRatio, timer }
  broomAnim: null, // { xRatio, timer }
  pettingTimer: 0,
  particles: [], // { x, y, vx, vy, life, maxLife, kind }
  catHitbox: { x: 0, y: 0, w: 0, h: 0 },
  friendHitbox: { x: 0, y: 0, w: 0, h: 0 },
  butterflyHitbox: null,
  messHitboxes: [],
};

const miniGame = {
  active: false,
  mode: 'laser', // 'laser' | 'yarn'
  timeLeft: 10.0,
  score: 0,
  laser: { x: 0.5, y: 0.45, vx: 0.36, vy: 0.28, pauseTimer: 0 },
  yarns: [], // [{ x, y, vx, vy, color }]
};

// ==========================================
// Helper Functions
// ==========================================
function getGrowthStage(careSeconds) {
  if (careSeconds >= 3600) return 'Adult';
  if (careSeconds >= 600) return 'Teen';
  return 'Kitten';
}

function getCatMood() {
  const { hunger, happiness, energy, cleanliness } = state.stats;
  if (state.lightsOff) return 'SLEEPING';
  if (miniGame.active) return 'PLAYING';
  if (anim.foodAnim) return 'EATING';
  if (hunger <= 0 || happiness <= 0 || energy <= 0) return 'GRUMPY';
  if (cleanliness <= 25 || state.messes.length >= 2) return 'MESSY';
  if (hunger <= 25) return 'HUNGRY';
  if (energy <= 20) return 'SLEEPY';
  if (anim.pettingTimer > 0) return 'PURRING';
  if (happiness >= 70 && hunger >= 50) return 'HAPPY';
  return 'CHILL';
}

function showToast(message, durationMs = 2400) {
  lcdToast.textContent = message;
  lcdToast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    lcdToast.hidden = true;
  }, durationMs);
}

function formatDuration(sec) {
  const totalMins = Math.floor(sec / 60);
  if (totalMins < 60) return `${totalMins}m`;
  const totalHrs = Math.floor(totalMins / 60);
  if (totalHrs < 24) {
    const remMins = totalMins % 60;
    return remMins > 0 ? `${totalHrs}h ${remMins}m` : `${totalHrs}h`;
  }
  const days = Math.floor(totalHrs / 24);
  const remHrs = totalHrs % 24;
  return remHrs > 0 ? `${days}d ${remHrs}h` : `${days}d`;
}

function spawnMess(count = 1) {
  for (let i = 0; i < count; i++) {
    if (state.messes.length >= MAX_MESSES) break;
    // Place messes along left/right floor zones so they don't cover center cushion
    const side = Math.random() < 0.5 ? 0.14 + Math.random() * 0.2 : 0.68 + Math.random() * 0.2;
    state.messes.push({
      id: Date.now() + Math.random(),
      xRatio: Number(side.toFixed(2)),
      yOffset: Math.round((Math.random() - 0.5) * 4),
    });
  }
}

function spawnParticles(x, y, kind, count = 4) {
  for (let i = 0; i < count; i++) {
    anim.particles.push({
      x: x + (Math.random() - 0.5) * 16,
      y: y + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 22,
      vy: -22 - Math.random() * 24,
      life: 0,
      maxLife: 0.75 + Math.random() * 0.4,
      kind,
    });
  }
}

// ==========================================
// Simulation & Multi-Day Offline Catch-up Math
// Tuned so checking in every 2–4 days feels cozy and manageable:
//   Awake: Hunger ~22%/day, Happiness ~18%/day, Energy ~14%/day, Clean ~16%/day
//   Asleep: Energy recharges ~100% over 8 hours, decay slows substantially
// ==========================================
function applyElapsedSeconds(rawSeconds, isOfflineCatchup = false) {
  if (!state.adopted || rawSeconds <= 0) return;

  const elapsed = Math.min(rawSeconds, MAX_OFFLINE_SECONDS);
  const messPenalty = 1 + state.messes.length * 0.12;

  if (state.lightsOff) {
    state.stats.energy = clampStat(state.stats.energy + elapsed * 0.0035);
    state.stats.hunger = clampStat(state.stats.hunger - elapsed * 0.000116);
    state.stats.happiness = clampStat(state.stats.happiness - elapsed * 0.00007);
    state.stats.cleanliness = clampStat(state.stats.cleanliness - elapsed * 0.000093 * messPenalty);
  } else {
    const isPark = state.scene === 'park';
    const friendBonus = state.friend ? 0.55 : 1.0; // Happier when hanging out with a friend
    state.stats.hunger = clampStat(state.stats.hunger - elapsed * 0.000255);
    state.stats.happiness = clampStat(
      state.stats.happiness - elapsed * (isPark ? 0.00012 : 0.000208) * friendBonus
    );
    state.stats.energy = clampStat(state.stats.energy - elapsed * (isPark ? 0.0002 : 0.000162));
    state.stats.cleanliness = clampStat(state.stats.cleanliness - elapsed * 0.000185 * messPenalty);
  }

  state.careSeconds += elapsed;

  if (isOfflineCatchup) {
    // Gracefully conclude long visits from friend cats
    let friendLeftMsg = '';
    if (state.friend && (Date.now() - state.friend.since) / 1000 > FRIEND_VISIT_TIMEOUT_SECONDS) {
      friendLeftMsg = ` · ${state.friend.name} went home`;
      state.friend = null;
    }

    // Spawn proportional messes when cleanliness dropped while away
    const expectedMesses = Math.floor((100 - state.stats.cleanliness) / 22);
    if (expectedMesses > state.messes.length) {
      spawnMess(expectedMesses - state.messes.length);
    }
    if (elapsed >= 60) {
      const sleptText = state.lightsOff ? ' · Slept soundly' : '';
      showToast(`Back after ${formatDuration(elapsed)}${sleptText}${friendLeftMsg}`, 3400);
    }
  } else {
    // Occasional real-time mess spawning if cleanliness gets low
    if (!state.lightsOff && state.messes.length < MAX_MESSES) {
      const targetMesses = Math.floor((90 - state.stats.cleanliness) / 22);
      if (targetMesses > state.messes.length && Math.random() < 0.02) {
        spawnMess(1);
      }
    }
  }
}

function handleReturnFromBackground() {
  if (!state.adopted) return;
  const now = Date.now();
  const elapsed = (now - (state.lastUpdated || now)) / 1000;
  if (elapsed > 2) {
    applyElapsedSeconds(elapsed, true);
    saveState(state);
    updateUI();
  }
}

// ==========================================
// UI Synchronization
// ==========================================
function updateUI() {
  // Mute button state
  muteBtn.setAttribute('aria-pressed', String(state.muted));
  iconSoundOn.hidden = state.muted;
  iconSoundOff.hidden = !state.muted;

  // Mode Switch Tabs & Control Decks
  const isTodo = activeTab === 'todo';
  tabPet.classList.toggle('is-active', !isTodo);
  tabPet.setAttribute('aria-selected', String(!isTodo));
  tabTodo.classList.toggle('is-active', isTodo);
  tabTodo.setAttribute('aria-selected', String(isTodo));

  todoScreen.hidden = !isTodo;
  petControlDeck.hidden = isTodo;
  todoControlDeck.hidden = !isTodo;

  // Screen mode (Onboarding vs Active Habitat)
  onboardingScreen.hidden = state.adopted || isTodo;
  petIdentityBtn.hidden = !state.adopted;
  lcdHud.hidden = isTodo || !state.adopted || miniGame.active;
  minigameHud.hidden = isTodo || !miniGame.active;

  // Lights / Night mode
  lcdScreen.dataset.lights = state.lightsOff ? 'off' : 'on';
  btnLights.setAttribute('aria-pressed', String(state.lightsOff));
  lightsBtnLabel.textContent = state.lightsOff ? 'Wake' : 'Sleep';

  // Outing & Friend toggles
  const isPark = state.scene === 'park';
  btnOuting.setAttribute('aria-pressed', String(isPark));
  outingBtnLabel.textContent = isPark ? 'Go Home' : 'Go Out';

  const hasFriend = Boolean(state.friend);
  btnFriend.setAttribute('aria-pressed', String(hasFriend));
  friendBtnLabel.textContent = hasFriend ? 'Bye' : 'Invite';

  // Control buttons availability
  const controlsDisabled = !state.adopted || miniGame.active;
  btnFeed.disabled = controlsDisabled;
  btnPlay.disabled = !state.adopted;
  btnLights.disabled = controlsDisabled;
  btnClean.disabled = controlsDisabled;
  btnOuting.disabled = controlsDisabled;
  btnFriend.disabled = controlsDisabled;

  if (isTodo) {
    const openCount = todos.filter((t) => !t.done).length;
    moodReadout.textContent = `DAILY COMPANION · ${openCount} OPEN`;
    return;
  }

  if (!state.adopted) {
    moodReadout.textContent = 'SELECT COAT & NAME';
    petHint.hidden = true;
    return;
  }

  petNameLabel.textContent = state.name;
  petStageLabel.textContent = getGrowthStage(state.careSeconds);

  const statsMap = ['hunger', 'happiness', 'energy', 'cleanliness'];
  statsMap.forEach((key) => {
    const val = Math.round(state.stats[key]);
    const valEl = document.getElementById(`val-${key}`);
    const barEl = document.getElementById(`bar-${key}`);
    const itemEl = barEl.closest('.stat-item');
    valEl.textContent = String(val);
    barEl.style.width = `${val}%`;
    itemEl.classList.toggle('is-low', val <= 20);
  });

  const mood = getCatMood();
  const place = isPark ? 'PARK' : state.lightsOff ? 'LIGHTS OFF' : 'HOME';
  const friendTag = state.friend ? ` · W/ ${state.friend.name.toUpperCase()}` : '';
  moodReadout.textContent = `${mood} · ${place}${friendTag}`;

  if (miniGame.active) {
    minigameTitle.textContent = miniGame.mode === 'laser' ? 'LASER CHASE' : 'YARN CATCH';
    minigameScoreEl.textContent = String(miniGame.score);
    minigameTimerEl.textContent = `${Math.max(0, miniGame.timeLeft).toFixed(1)}s`;
  }
}

// ==========================================
// Care Actions
// ==========================================
function handleFeed() {
  if (!state.adopted || miniGame.active) return;
  if (state.lightsOff) {
    audio.nope();
    showToast('Turn lights on before feeding!');
    return;
  }
  if (anim.foodAnim) return;

  audio.eat();
  anim.foodAnim = { yRatio: 0.08, timer: 1.8 };
  state.stats.hunger = clampStat(state.stats.hunger + 26);
  state.stats.happiness = clampStat(state.stats.happiness + 5);
  state.careSeconds += 20;

  // Occasional small mess chance after eating
  if (Math.random() < 0.25 && state.messes.length < MAX_MESSES && state.stats.cleanliness < 85) {
    setTimeout(() => {
      if (state.adopted && state.messes.length < MAX_MESSES) {
        spawnMess(1);
        saveState(state);
      }
    }, 2200);
  }

  saveState(state);
  updateUI();
  showToast(`Yum! ${state.name} loved the fish!`);
}

function startMiniGame() {
  if (!state.adopted) return;
  if (miniGame.active) {
    // Allow cancelling active mini-game cleanly
    endMiniGame(true);
    return;
  }
  if (state.lightsOff) {
    audio.nope();
    showToast('Turn lights on to play!');
    return;
  }
  if (state.stats.energy < 10) {
    audio.nope();
    showToast(`${state.name} is too sleepy! Toggle Sleep`);
    return;
  }

  // Alternate randomly/fairly between Laser Chase and Yarn Catch
  const nextMode = state.lastMiniGame === 'laser' ? 'yarn' : 'laser';
  state.lastMiniGame = nextMode;

  miniGame.active = true;
  miniGame.mode = nextMode;
  miniGame.timeLeft = 10.0;
  miniGame.score = 0;
  miniGame.laser = {
    x: 0.25 + Math.random() * 0.5,
    y: 0.35 + Math.random() * 0.35,
    vx: (Math.random() < 0.5 ? -1 : 1) * 0.42,
    vy: (Math.random() < 0.5 ? -1 : 1) * 0.32,
    pauseTimer: 0.2,
  };
  miniGame.yarns = [
    createYarnBall(0.25),
    createYarnBall(0.75),
  ];

  audio.beep();
  showToast(nextMode === 'laser' ? 'Tap the bouncing laser dot!' : 'Tap the bouncing yarn balls!', 1800);
  updateUI();
}

function createYarnBall(x) {
  const colors = ['#D95D43', '#3D7A8A', '#D99B29'];
  return {
    x: x ?? 0.15 + Math.random() * 0.7,
    y: 0.12,
    vx: (Math.random() - 0.5) * 0.45,
    vy: 0.08 + Math.random() * 0.12,
    color: colors[Math.floor(Math.random() * colors.length)],
  };
}

function endMiniGame(cancelled = false) {
  if (!miniGame.active) return;
  miniGame.active = false;

  if (!cancelled) {
    const happyGain = Math.min(34, 10 + miniGame.score * 3);
    state.stats.happiness = clampStat(state.stats.happiness + happyGain);
    state.stats.energy = clampStat(state.stats.energy - 12);
    state.careSeconds += 35;
    audio.win();
    showToast(`Score ${miniGame.score}! +${happyGain} Happy`, 2600);
  } else {
    audio.beep();
    showToast('Mini-game ended');
  }

  saveState(state);
  updateUI();
}

function handleLightsToggle() {
  if (!state.adopted || miniGame.active) return;
  state.lightsOff = !state.lightsOff;
  audio.sleepToggle(state.lightsOff);
  saveState(state);
  updateUI();
  showToast(state.lightsOff ? 'Nighty night... Energy recharging' : `Good morning, ${state.name}!`);
}

function handleClean() {
  if (!state.adopted || miniGame.active) return;
  if (anim.broomAnim) return;

  audio.clean();
  anim.broomAnim = { xRatio: -0.1, timer: 0.9 };
  const hadMess = state.messes.length > 0 || state.stats.cleanliness < 90;
  state.messes = [];
  state.stats.cleanliness = 100;
  if (hadMess) {
    state.stats.happiness = clampStat(state.stats.happiness + 6);
  }
  state.careSeconds += 15;

  saveState(state);
  updateUI();
  showToast(hadMess ? 'Sparkling clean!' : 'All tidy already!');
}

function handleOutingToggle() {
  if (!state.adopted || miniGame.active) return;

  if (state.scene === 'park') {
    state.scene = 'home';
    anim.butterfly = null;
    anim.butterflyHitbox = null;
    audio.beep();
    showToast(`Back home with ${state.name}!`);
  } else {
    state.scene = 'park';
    if (state.lightsOff) {
      state.lightsOff = false;
    }
    state.stats.happiness = clampStat(state.stats.happiness + 8);
    state.stats.energy = clampStat(state.stats.energy - 3);
    state.careSeconds += 25;
    spawnButterfly();
    audio.win();
    showToast(
      state.friend
        ? `Park walk with ${state.name} & ${state.friend.name}!`
        : `${state.name} loves the park! Tap butterflies!`,
      2600
    );
  }

  saveState(state);
  updateUI();
}

function spawnButterfly() {
  const fromLeft = Math.random() < 0.5;
  anim.butterfly = {
    x: fromLeft ? 0.08 : 0.92,
    y: 0.25 + Math.random() * 0.28,
    vx: fromLeft ? 0.09 + Math.random() * 0.04 : -(0.09 + Math.random() * 0.04),
    phase: Math.random() * Math.PI * 2,
    timer: 14,
  };
}

function handleFriendToggle() {
  if (!state.adopted || miniGame.active) return;

  if (state.friend) {
    const byeName = state.friend.name;
    state.friend = null;
    audio.sleepToggle(true);
    showToast(`Wave bye to ${byeName}!`);
  } else {
    const otherCoats = Object.keys(COAT_PALETTES).filter((c) => c !== state.coat);
    const coat = otherCoats[Math.floor(Math.random() * otherCoats.length)] || 'tuxedo';
    const name = FRIEND_NAMES[Math.floor(Math.random() * FRIEND_NAMES.length)];
    state.friend = { name, coat, since: Date.now() };
    anim.friendXRatio = 1.05; // Walk in from the right edge
    anim.friendTargetXRatio = 0.7;
    state.stats.happiness = clampStat(state.stats.happiness + 12);
    state.careSeconds += 20;
    audio.meow();
    setTimeout(() => audio.purr(), 180);
    showToast(`${name} came to hang out!`, 2600);
  }

  saveState(state);
  updateUI();
}

function petCatAt(px, py, isFriend = false) {
  if (!state.adopted || miniGame.active) return;
  if (state.lightsOff) {
    audio.purr();
    spawnParticles(px, py - 10, 'heart', 2);
    showToast('Shh... sleeping peacefully', 1500);
    return;
  }

  const now = performance.now();
  if (isFriend) {
    anim.friendPetTimer = 0.9;
  } else {
    anim.pettingTimer = 0.9;
  }

  if (now - lastPurrTime > 380) {
    lastPurrTime = now;
    if (Math.random() < 0.28) {
      audio.meow();
    } else {
      audio.purr();
    }
    spawnParticles(px, py - 8, 'heart', 3);
  }

  if (now - lastPetStatTime > 650) {
    lastPetStatTime = now;
    state.stats.happiness = clampStat(state.stats.happiness + (isFriend ? 2 : 3));
    state.careSeconds += 5;
    saveState(state);
    updateUI();
  }

  petHint.hidden = true;
}

// ==========================================
// Pixel Art Rendering Engine
// ==========================================
function drawPixelSprite(ctx, sprite, originX, originY, scale, coatKey, options = {}) {
  const {
    night = false,
    blink = false,
    happyEyes = false,
    grumpy = false,
    flipX = false,
  } = options;

  const baseCoat = COAT_PALETTES[coatKey] || COAT_PALETTES.ginger;
  const pal = night ? NIGHT_COAT : baseCoat;

  const rows = sprite.length;
  const cols = sprite[0].length;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = sprite[r][c];
      if (ch === '.') continue;

      const drawCol = flipX ? cols - 1 - c : c;
      let color = pal.ink;

      if (ch === 'M') color = pal.main;
      else if (ch === 'A') color = pal.accent;
      else if (ch === 'B') color = pal.belly;
      else if (ch === 'O') color = pal.ink;
      else if (ch === 'N') color = pal.nose;
      else if (ch === 'C') color = happyEyes ? pal.blush : pal.main;
      else if (ch === 'E') {
        if (happyEyes || blink) {
          // Closed/squinting eye line on lower eye row only
          color = r === 5 ? pal.ink : pal.main;
        } else {
          color = night ? '#141A0F' : '#11160B';
        }
      }

      // Calico secondary dark patches on top-right ear/cheek
      if (coatKey === 'calico' && !night && ch === 'M' && r <= 5 && c >= 10) {
        color = pal.patch2 || pal.accent;
      }

      // Grumpy brow overlay
      if (grumpy && r === 4 && (c === 3 || c === 4 || c === 11 || c === 12)) {
        color = pal.ink;
      }

      ctx.fillStyle = color;
      ctx.fillRect(
        Math.round(originX + drawCol * scale),
        Math.round(originY + r * scale),
        Math.ceil(scale),
        Math.ceil(scale)
      );
    }
  }
}

function drawOnboardingPreview(timeSec) {
  const ctx = previewCtx;
  const w = previewCanvas.width;
  const h = previewCanvas.height;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);

  const bob = Math.sin(timeSec * 4) > 0 ? 0 : -4;
  const blink = (timeSec % 3.2) > 3.05;
  const scale = 5;
  const spriteW = 16 * scale;
  const spriteH = 14 * scale;
  const ox = Math.round((w - spriteW) / 2);
  const oy = Math.round((h - spriteH) / 2 + 4 + bob);

  drawPixelSprite(ctx, SPRITE_STANDING, ox, oy, scale, selectedOnboardingCoat, {
    blink,
    happyEyes: false,
  });
}

function drawHeart(ctx, x, y, px, color) {
  const shape = [
    '.XX.XX.',
    'XXXXXXX',
    'XXXXXXX',
    '.XXXXX.',
    '..XXX..',
    '...X...',
  ];
  ctx.fillStyle = color;
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c] === 'X') {
        ctx.fillRect(Math.round(x + c * px), Math.round(y + r * px), px, px);
      }
    }
  }
}

function drawFishBowl(ctx, x, y, px, night) {
  const ink = night ? '#C7D6AE' : '#1E2914';
  const fill = night ? '#7E8F69' : '#D95D43';
  const fish = [
    '..XXX..X.',
    '.XXXXXXX.',
    '..XXX..X.',
  ];
  ctx.fillStyle = fill;
  for (let r = 0; r < fish.length; r++) {
    for (let c = 0; c < fish[r].length; c++) {
      if (fish[r][c] === 'X') {
        ctx.fillRect(Math.round(x + c * px), Math.round(y + r * px), px, px);
      }
    }
  }
  // Bowl base
  ctx.fillStyle = ink;
  ctx.fillRect(Math.round(x - px), Math.round(y + 3 * px), 11 * px, 2 * px);
  ctx.fillRect(Math.round(x), Math.round(y + 5 * px), 9 * px, 2 * px);
}

function drawMess(ctx, x, y, px, timeSec, night) {
  const ink = night ? '#A9BA91' : '#3C2E1B';
  const stink = night ? 'rgba(212,224,184,0.55)' : 'rgba(30,41,20,0.45)';
  const poop = [
    '...XX...',
    '..XXXX..',
    '.XXXXXX.',
    'XXXXXXXX',
  ];
  ctx.fillStyle = ink;
  for (let r = 0; r < poop.length; r++) {
    for (let c = 0; c < poop[r].length; c++) {
      if (poop[r][c] === 'X') {
        ctx.fillRect(Math.round(x + c * px), Math.round(y + r * px), px, px);
      }
    }
  }
  // Animated stink wave above mess
  const wave = Math.sin(timeSec * 5 + x) > 0 ? 0 : 1;
  ctx.fillStyle = stink;
  ctx.fillRect(Math.round(x + (2 + wave) * px), Math.round(y - 2 * px), px, px);
  ctx.fillRect(Math.round(x + (5 - wave) * px), Math.round(y - 3 * px), px, px);
}

function drawBroom(ctx, x, y, px) {
  ctx.fillStyle = '#5B3A1D';
  ctx.fillRect(Math.round(x + 4 * px), Math.round(y - 12 * px), 2 * px, 12 * px);
  ctx.fillStyle = '#D99B29';
  ctx.fillRect(Math.round(x), Math.round(y), 10 * px, 4 * px);
  ctx.fillStyle = '#1E2914';
  ctx.fillRect(Math.round(x), Math.round(y + 4 * px), 2 * px, px);
  ctx.fillRect(Math.round(x + 4 * px), Math.round(y + 4 * px), 2 * px, px);
  ctx.fillRect(Math.round(x + 8 * px), Math.round(y + 4 * px), 2 * px, px);
}

function renderMainCanvas(timeSec) {
  const container = petCanvas.parentElement || petCanvas;
  const rect = container.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  // Guard against feedback-loop resize if CSS is ever missing (where canvas intrinsic size drives layout size)
  const hasStyles = Boolean(
    getComputedStyle(document.documentElement).getPropertyValue('--lcd-bg').trim()
  );
  if (!hasStyles) {
    if (petCanvas.width !== 320 || petCanvas.height !== 220) {
      petCanvas.width = 320;
      petCanvas.height = 220;
    }
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const maxCssW = Math.min(rect.width, window.innerWidth || rect.width);
  const maxCssH = Math.min(rect.height, window.innerHeight || rect.height);
  const targetW = Math.min(1024, Math.max(1, Math.round(maxCssW * dpr)));
  const targetH = Math.min(1024, Math.max(1, Math.round(maxCssH * dpr)));

  if (petCanvas.width !== targetW || petCanvas.height !== targetH) {
    petCanvas.width = targetW;
    petCanvas.height = targetH;
  }

  const ctx = petCtx;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, targetW, targetH);

  // Compute crisp pixel unit proportional to canvas size
  const px = Math.max(2, Math.floor(Math.min(targetW, targetH) / 68));
  const night = state.lightsOff;
  const ink = night ? '#D4E0B8' : '#1E2914';
  const softInk = night ? 'rgba(212, 224, 184, 0.22)' : 'rgba(30, 41, 20, 0.16)';

  const floorY = Math.round(targetH * 0.78);
  const isPark = state.scene === 'park';

  if (isPark) {
    // ---- Outdoor Park Backdrop ----
    // Distant rolling hills
    ctx.fillStyle = softInk;
    ctx.fillRect(0, floorY - 12 * px, Math.round(targetW * 0.45), 12 * px);
    ctx.fillRect(Math.round(targetW * 0.08), floorY - 16 * px, Math.round(targetW * 0.28), 4 * px);
    ctx.fillRect(Math.round(targetW * 0.55), floorY - 10 * px, Math.round(targetW * 0.45), 10 * px);
    ctx.fillRect(Math.round(targetW * 0.65), floorY - 14 * px, Math.round(targetW * 0.26), 4 * px);

    // Sun or Moon + Clouds in sky
    const sunX = Math.round(targetW * 0.78);
    const sunY = Math.round(targetH * 0.14);
    if (night) {
      ctx.fillStyle = '#D4E0B8';
      ctx.fillRect(sunX, sunY, 7 * px, 7 * px);
      ctx.fillStyle = '#3B472D';
      ctx.fillRect(sunX + 2 * px, sunY, 5 * px, 5 * px);
      if (Math.sin(timeSec * 3) > -0.2) {
        ctx.fillStyle = '#D4E0B8';
        ctx.fillRect(Math.round(targetW * 0.2), Math.round(targetH * 0.16), px, px);
        ctx.fillRect(Math.round(targetW * 0.42), Math.round(targetH * 0.22), px, px);
      }
    } else {
      ctx.fillStyle = 'rgba(217, 155, 41, 0.55)';
      ctx.fillRect(sunX, sunY, 8 * px, 8 * px);
      ctx.fillRect(sunX - px, sunY + 2 * px, 10 * px, 4 * px);
      const drift = Math.round(((timeSec * 6) % (targetW + 40 * px)) - 20 * px);
      ctx.fillStyle = softInk;
      ctx.fillRect(drift, Math.round(targetH * 0.18), 12 * px, 3 * px);
      ctx.fillRect(drift + 2 * px, Math.round(targetH * 0.18) - 2 * px, 8 * px, 2 * px);
    }

    // Left Pixel Pine Tree
    const tX = Math.round(targetW * 0.12);
    ctx.fillStyle = night ? '#5C6C4A' : '#5B3A1D';
    ctx.fillRect(tX + 3 * px, floorY - 8 * px, 3 * px, 8 * px);
    ctx.fillStyle = night ? '#6F8059' : '#3C5429';
    ctx.fillRect(tX - px, floorY - 14 * px, 11 * px, 6 * px);
    ctx.fillRect(tX + px, floorY - 20 * px, 7 * px, 6 * px);
    ctx.fillRect(tX + 3 * px, floorY - 24 * px, 3 * px, 4 * px);

    // Right Pixel Round Tree
    const t2X = Math.round(targetW * 0.82);
    ctx.fillStyle = night ? '#5C6C4A' : '#5B3A1D';
    ctx.fillRect(t2X + 3 * px, floorY - 9 * px, 3 * px, 9 * px);
    ctx.fillStyle = night ? '#6F8059' : '#4D6B3C';
    ctx.fillRect(t2X - 2 * px, floorY - 19 * px, 13 * px, 10 * px);
    ctx.fillRect(t2X, floorY - 22 * px, 9 * px, 3 * px);

    // Grass horizon & tufts + tiny flowers
    ctx.fillStyle = ink;
    ctx.fillRect(0, floorY, targetW, px);
    ctx.fillStyle = softInk;
    for (let i = 0; i < 6; i++) {
      const gx = Math.round(((i + 0.4) / 6) * targetW);
      ctx.fillRect(gx, floorY + 3 * px, 8 * px, 2 * px);
    }
    // Tiny flowers
    const f1x = Math.round(targetW * 0.28);
    const f2x = Math.round(targetW * 0.67);
    ctx.fillStyle = night ? '#D4E0B8' : '#D95D43';
    ctx.fillRect(f1x, floorY - 3 * px, 2 * px, 2 * px);
    ctx.fillRect(f2x, floorY - 4 * px, 2 * px, 2 * px);
    ctx.fillStyle = night ? '#8FA176' : '#F6E5C6';
    ctx.fillRect(f1x + 0.5 * px, floorY - 2.5 * px, px, px);
    ctx.fillRect(f2x + 0.5 * px, floorY - 3.5 * px, px, px);
  } else {
    // ---- Home Room Backdrop ----
    const winX = Math.round(targetW * 0.1);
    const winY = Math.round(targetH * 0.14);
    const winW = 18 * px;
    const winH = 14 * px;

    ctx.strokeStyle = softInk;
    ctx.lineWidth = px;
    ctx.strokeRect(winX, winY, winW, winH);
    ctx.fillStyle = softInk;
    ctx.fillRect(winX + Math.round(winW / 2), winY, px, winH);
    ctx.fillRect(winX, winY + Math.round(winH / 2), winW, px);

    if (night) {
      ctx.fillStyle = '#D4E0B8';
      ctx.fillRect(winX + 3 * px, winY + 3 * px, 3 * px, 3 * px);
      ctx.fillStyle = '#3B472D';
      ctx.fillRect(winX + 4 * px, winY + 3 * px, 2 * px, 2 * px);
      if (Math.sin(timeSec * 3) > -0.3) {
        ctx.fillStyle = '#D4E0B8';
        ctx.fillRect(winX + 13 * px, winY + 4 * px, px, px);
        ctx.fillRect(winX + 11 * px, winY + 10 * px, px, px);
      }
    } else {
      const drift = Math.round(Math.sin(timeSec * 0.7) * 2 * px);
      ctx.fillStyle = softInk;
      ctx.fillRect(winX + 3 * px + drift, winY + 4 * px, 6 * px, 2 * px);
      ctx.fillRect(winX + 4 * px + drift, winY + 3 * px, 4 * px, px);
    }

    // Floor baseboard line
    ctx.fillStyle = softInk;
    ctx.fillRect(0, floorY, targetW, px);

    // Cozy Cushion centered in room
    const cushW = 24 * px;
    const cushH = 4 * px;
    const cushX = Math.round(targetW * 0.5 - cushW / 2);
    const cushY = floorY - cushH + px;
    ctx.fillStyle = softInk;
    ctx.fillRect(cushX, cushY, cushW, cushH);
    ctx.fillRect(cushX + px, cushY - px, cushW - 2 * px, px);
  }

  // Floor Messes (visible at Home)
  anim.messHitboxes = [];
  if (!isPark) {
    state.messes.forEach((m) => {
      const mx = Math.round(targetW * m.xRatio - 4 * px);
      const my = floorY - 3 * px + (m.yOffset || 0);
      drawMess(ctx, mx, my, px, timeSec, night);
      anim.messHitboxes.push({
        id: m.id,
        x: mx - 6 * px,
        y: my - 6 * px,
        w: 20 * px,
        h: 16 * px,
      });
    });
  }

  // Interactive Park Butterfly
  anim.butterflyHitbox = null;
  if (isPark && !miniGame.active && !state.lightsOff && anim.butterfly) {
    const bf = anim.butterfly;
    const bfx = Math.round(bf.x * targetW);
    const bfy = Math.round(bf.y * targetH + Math.sin(timeSec * 6 + bf.phase) * 3 * px);
    const wingUp = Math.sin(timeSec * 16) > 0;
    ctx.fillStyle = '#D95D43';
    if (wingUp) {
      ctx.fillRect(bfx - 3 * px, bfy - 2 * px, 2 * px, 2 * px);
      ctx.fillRect(bfx + px, bfy - 2 * px, 2 * px, 2 * px);
    } else {
      ctx.fillRect(bfx - 3 * px, bfy, 2 * px, 2 * px);
      ctx.fillRect(bfx + px, bfy, 2 * px, 2 * px);
    }
    ctx.fillStyle = ink;
    ctx.fillRect(bfx - px * 0.5, bfy - px, px, 3 * px);
    anim.butterflyHitbox = {
      x: bfx - 9 * px,
      y: bfy - 9 * px,
      w: 18 * px,
      h: 18 * px,
    };
  }

  // Growth stage subtly scales sprite slightly from Kitten -> Adult
  const stage = getGrowthStage(state.careSeconds);
  const stageMult = stage === 'Adult' ? 1.15 : stage === 'Teen' ? 1.07 : 1.0;
  const catScale = Math.max(2, Math.round(px * 1.9 * stageMult));
  const spriteW = 16 * catScale;
  const spriteH = 14 * catScale;

  // Cat Position & Sprite Selection
  let sprite = SPRITE_STANDING;
  let bobY = 0;
  let flipX = false;
  const homeCenter = state.friend ? 0.34 : 0.5;

  if (miniGame.active) {
    sprite = Math.sin(timeSec * 12) > 0 ? SPRITE_POUNCE : SPRITE_STANDING;
    bobY = -Math.abs(Math.sin(timeSec * 9)) * 4 * px;
    const focusX = miniGame.mode === 'laser'
      ? miniGame.laser.x
      : (miniGame.yarns[0]?.x ?? anim.catXRatio);
    anim.targetXRatio = Math.max(0.18, Math.min(0.82, focusX));
    anim.catXRatio += (anim.targetXRatio - anim.catXRatio) * 0.14;
    flipX = anim.targetXRatio < anim.catXRatio - 0.01;
  } else if (state.lightsOff) {
    sprite = SPRITE_SLEEPING;
    anim.catXRatio += (homeCenter - anim.catXRatio) * 0.1;
    bobY = Math.sin(timeSec * 2) > 0 ? 0 : px * 0.5;
  } else if (anim.foodAnim) {
    sprite = Math.sin(timeSec * 10) > 0 ? SPRITE_EATING : SPRITE_STANDING;
    anim.catXRatio += (homeCenter - anim.catXRatio) * 0.15;
  } else {
    const wanderAmp = isPark ? 0.18 : 0.1;
    if (Math.floor(timeSec * 0.35) % 4 === 0) {
      anim.targetXRatio = homeCenter + Math.sin(Math.floor(timeSec * 0.35)) * wanderAmp;
    } else {
      anim.targetXRatio = homeCenter;
    }
    const dx = anim.targetXRatio - anim.catXRatio;
    anim.catXRatio += dx * 0.04;
    flipX = dx < -0.005;
    bobY = Math.sin(timeSec * 3.5) > 0 ? 0 : -px;
  }

  const catX = Math.round(targetW * anim.catXRatio - spriteW / 2);
  const catY = Math.round(floorY - spriteH + px + bobY);

  anim.catHitbox = {
    x: catX - 8 * px,
    y: catY - 8 * px,
    w: spriteW + 16 * px,
    h: spriteH + 16 * px,
  };

  const mood = getCatMood();
  const blink = !state.lightsOff && (timeSec % 3.6) > 3.45;
  const happyEyes = anim.pettingTimer > 0 || (mood === 'HAPPY' && timeSec % 4.5 > 4.0);
  const grumpy = mood === 'GRUMPY' || mood === 'HUNGRY';

  // Draw Visiting Friend Cat (behind slightly for natural depth)
  anim.friendHitbox = { x: -100, y: -100, w: 0, h: 0 };
  if (state.friend) {
    const fScale = Math.max(2, Math.round(px * 1.85));
    const fW = 16 * fScale;
    const fH = 14 * fScale;
    let fSprite = SPRITE_STANDING;
    let fBob = 0;

    if (miniGame.active) {
      fSprite = Math.sin(timeSec * 10 + 1) > 0 ? SPRITE_POUNCE : SPRITE_STANDING;
      fBob = -Math.abs(Math.sin(timeSec * 8 + 1)) * 3 * px;
      anim.friendTargetXRatio = Math.max(0.2, Math.min(0.85, anim.catXRatio + 0.28));
    } else if (state.lightsOff) {
      fSprite = SPRITE_SLEEPING;
      anim.friendTargetXRatio = 0.68;
      fBob = Math.sin(timeSec * 2 + 1) > 0 ? 0 : px * 0.5;
    } else {
      const fBase = 0.68;
      if (Math.floor(timeSec * 0.3 + 2) % 4 === 0) {
        anim.friendTargetXRatio = fBase + Math.sin(Math.floor(timeSec * 0.3 + 2)) * 0.08;
      } else {
        anim.friendTargetXRatio = fBase;
      }
      fBob = Math.sin(timeSec * 3.8 + 1.2) > 0 ? 0 : -px;
    }

    const fdx = anim.friendTargetXRatio - anim.friendXRatio;
    anim.friendXRatio += fdx * 0.05;
    const fFlip = fdx > 0.005 ? false : anim.friendXRatio > anim.catXRatio;
    const fx = Math.round(targetW * anim.friendXRatio - fW / 2);
    const fy = Math.round(floorY - fH + px + fBob);

    anim.friendHitbox = {
      x: fx - 6 * px,
      y: fy - 6 * px,
      w: fW + 12 * px,
      h: fH + 12 * px,
    };

    const fBlink = !state.lightsOff && ((timeSec + 1.3) % 3.9) > 3.75;
    drawPixelSprite(ctx, fSprite, fx, fy, fScale, state.friend.coat, {
      night,
      blink: fBlink,
      happyEyes: anim.friendPetTimer > 0,
      flipX: fFlip,
    });

    // Friend tiny name label above head
    if (!miniGame.active && !state.lightsOff) {
      ctx.fillStyle = softInk;
      ctx.font = `bold ${Math.max(9, 3 * px)}px ${getComputedStyle(document.body).fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(state.friend.name, fx + fW / 2, fy - 2 * px);
      ctx.textAlign = 'start';
    }
  }

  // Draw Main Cat
  drawPixelSprite(ctx, sprite, catX, catY, catScale, state.coat, {
    night,
    blink,
    happyEyes,
    grumpy,
    flipX,
  });

  // Sleeping Zzz particles
  if (state.lightsOff) {
    const zOffset = (timeSec * 18) % 24;
    ctx.fillStyle = ink;
    ctx.font = `bold ${Math.max(10, 4 * px)}px ${getComputedStyle(document.body).fontFamily}`;
    ctx.fillText('Z', catX + spriteW + px, catY + 4 * px - zOffset * 0.5);
    ctx.fillText('z', catX + spriteW + 5 * px, catY - 2 * px - zOffset * 0.7);
  }

  // Grumpy / Hungry Indicator Bubble
  if (!miniGame.active && !state.lightsOff && (mood === 'GRUMPY' || mood === 'HUNGRY')) {
    const floatY = Math.sin(timeSec * 4) * px;
    ctx.fillStyle = ink;
    ctx.fillRect(catX + spriteW - 2 * px, catY - 5 * px + floatY, 6 * px, 5 * px);
    ctx.fillStyle = '#A4B082';
    ctx.fillRect(catX + spriteW - px, catY - 4 * px + floatY, 4 * px, 3 * px);
    ctx.fillStyle = '#D95D43';
    ctx.fillRect(catX + spriteW + 0.5 * px, catY - 3.5 * px + floatY, px, 2 * px);
  }

  // Falling Food Bowl Animation
  if (anim.foodAnim) {
    const bowlX = Math.round(catX + spriteW / 2 - 4 * px);
    const bowlY = Math.round(
      Math.min(floorY - 6 * px, targetH * anim.foodAnim.yRatio)
    );
    drawFishBowl(ctx, bowlX, bowlY, px, night);
  }

  // Broom Sweep Animation
  if (anim.broomAnim) {
    const bx = Math.round(targetW * anim.broomAnim.xRatio);
    const by = floorY - 4 * px + Math.sin(timeSec * 22) * px;
    drawBroom(ctx, bx, by, px);
  }

  // Mini-Game Objects
  if (miniGame.active) {
    if (miniGame.mode === 'laser') {
      const lx = Math.round(miniGame.laser.x * targetW);
      const ly = Math.round(miniGame.laser.y * targetH);
      // Outer coral glow
      ctx.fillStyle = 'rgba(217, 93, 67, 0.35)';
      ctx.fillRect(lx - 4 * px, ly - 4 * px, 8 * px, 8 * px);
      ctx.fillStyle = '#D95D43';
      ctx.fillRect(lx - 2.5 * px, ly - 2.5 * px, 5 * px, 5 * px);
      ctx.fillStyle = '#FFF7EA';
      ctx.fillRect(lx - px, ly - px, 2 * px, 2 * px);
    } else {
      miniGame.yarns.forEach((ball) => {
        const bx = Math.round(ball.x * targetW);
        const by = Math.round(ball.y * targetH);
        const r = 4 * px;
        ctx.fillStyle = '#1E2914';
        ctx.fillRect(bx - r - px, by - r, 2 * r + 2 * px, 2 * r);
        ctx.fillRect(bx - r, by - r - px, 2 * r, 2 * r + 2 * px);
        ctx.fillStyle = ball.color;
        ctx.fillRect(bx - r, by - r, 2 * r, 2 * r);
        // Yarn wrap stripe
        ctx.fillStyle = '#F6E5C6';
        ctx.fillRect(bx - 2 * px, by - px, 4 * px, px);
        ctx.fillRect(bx - px, by - 2 * px, px, 4 * px);
      });
    }
  }

  // Floating Particles (Hearts / Sparks)
  anim.particles.forEach((p) => {
    const alpha = Math.max(0, 1 - p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (p.kind === 'heart') {
      drawHeart(ctx, p.x, p.y, Math.max(1, Math.floor(px * 0.75)), night ? '#F29A86' : '#D95D43');
    } else {
      ctx.fillStyle = p.kind === 'spark' ? '#D95D43' : ink;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2 * px, 2 * px);
    }
    ctx.restore();
  });
}

// ==========================================
// Main Animation & Mini-Game Frame Loop
// ==========================================
let lastFrameTime = performance.now();

function frameLoop(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;
  const timeSec = now / 1000;

  if (!state.adopted) {
    drawOnboardingPreview(timeSec);
  } else {
    // Transient animations
    if (anim.pettingTimer > 0) {
      anim.pettingTimer = Math.max(0, anim.pettingTimer - dt);
    }
    if (anim.friendPetTimer > 0) {
      anim.friendPetTimer = Math.max(0, anim.friendPetTimer - dt);
    }

    // Periodic shared heart burst between your cat and visiting friend
    if (state.friend && !state.lightsOff && !miniGame.active && now - lastFriendHeartTime > 7000) {
      lastFriendHeartTime = now;
      const midX = (anim.catHitbox.x + anim.catHitbox.w * 0.5 + anim.friendHitbox.x + anim.friendHitbox.w * 0.5) / 2;
      const midY = Math.min(anim.catHitbox.y, anim.friendHitbox.y) + 12;
      if (midX > 0 && midY > 0) {
        spawnParticles(midX, midY, 'heart', 2);
      }
    }

    // Park butterfly fluttering
    if (state.scene === 'park' && !state.lightsOff && !miniGame.active) {
      if (!anim.butterfly) {
        if (Math.random() < dt * 0.22) spawnButterfly();
      } else {
        anim.butterfly.x += anim.butterfly.vx * dt;
        anim.butterfly.timer -= dt;
        if (anim.butterfly.timer <= 0 || anim.butterfly.x < -0.05 || anim.butterfly.x > 1.05) {
          anim.butterfly = null;
        }
      }
    }

    if (anim.foodAnim) {
      anim.foodAnim.yRatio = Math.min(0.75, anim.foodAnim.yRatio + dt * 1.4);
      anim.foodAnim.timer -= dt;
      if (anim.foodAnim.timer <= 0) {
        anim.foodAnim = null;
        updateUI();
      }
    }

    if (anim.broomAnim) {
      anim.broomAnim.xRatio += dt * 1.35;
      anim.broomAnim.timer -= dt;
      if (anim.broomAnim.timer <= 0) {
        anim.broomAnim = null;
      }
    }

    // Particles
    for (let i = anim.particles.length - 1; i >= 0; i--) {
      const p = anim.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life += dt;
      if (p.life >= p.maxLife) {
        anim.particles.splice(i, 1);
      }
    }

    // Mini-game physics
    if (miniGame.active) {
      miniGame.timeLeft -= dt;
      if (miniGame.mode === 'laser') {
        const l = miniGame.laser;
        if (l.pauseTimer > 0) {
          l.pauseTimer -= dt;
        } else {
          l.x += l.vx * dt;
          l.y += l.vy * dt;
          if (l.x < 0.1 || l.x > 0.9) {
            l.vx *= -1;
            l.x = Math.max(0.1, Math.min(0.9, l.x));
          }
          if (l.y < 0.16 || l.y > 0.72) {
            l.vy *= -1;
            l.y = Math.max(0.16, Math.min(0.72, l.y));
          }
          if (Math.random() < 0.015) {
            l.pauseTimer = 0.25 + Math.random() * 0.25;
          }
        }
      } else {
        miniGame.yarns.forEach((b) => {
          b.vy += 0.65 * dt; // Gravity
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.x < 0.08 || b.x > 0.92) {
            b.vx *= -1;
            b.x = Math.max(0.08, Math.min(0.92, b.x));
          }
          if (b.y > 0.72) {
            b.y = 0.72;
            b.vy = -Math.max(0.36, Math.abs(b.vy) * 0.92);
          }
          if (b.y < 0.12) {
            b.y = 0.12;
            b.vy = Math.abs(b.vy);
          }
        });
      }

      minigameTimerEl.textContent = `${Math.max(0, miniGame.timeLeft).toFixed(1)}s`;
      if (miniGame.timeLeft <= 0) {
        endMiniGame(false);
      }
    }

    renderMainCanvas(timeSec);
  }

  requestAnimationFrame(frameLoop);
}

// ==========================================
// Canvas Pointer Interaction (Petting, Cleaning, Mini-Games)
// ==========================================
function getCanvasCoords(ev) {
  const rect = petCanvas.getBoundingClientRect();
  const dpr = petCanvas.width / Math.max(1, rect.width);
  return {
    x: (ev.clientX - rect.left) * dpr,
    y: (ev.clientY - rect.top) * dpr,
    normX: (ev.clientX - rect.left) / Math.max(1, rect.width),
    normY: (ev.clientY - rect.top) / Math.max(1, rect.height),
  };
}

function isInsideBox(x, y, box) {
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

petCanvas.addEventListener('pointerdown', (ev) => {
  audio.unlock();
  if (!state.adopted) return;
  const { x, y, normX, normY } = getCanvasCoords(ev);

  // 1. Mini-game hit detection
  if (miniGame.active) {
    if (miniGame.mode === 'laser') {
      const dist = Math.hypot(normX - miniGame.laser.x, normY - miniGame.laser.y);
      if (dist <= 0.16) {
        miniGame.score += 1;
        audio.hit();
        spawnParticles(x, y, 'spark', 5);
        // Zip laser to new random position
        miniGame.laser.x = 0.14 + Math.random() * 0.72;
        miniGame.laser.y = 0.2 + Math.random() * 0.48;
        miniGame.laser.vx = (Math.random() < 0.5 ? -1 : 1) * (0.42 + Math.random() * 0.24);
        miniGame.laser.vy = (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.2);
        miniGame.laser.pauseTimer = 0.12;
        minigameScoreEl.textContent = String(miniGame.score);
      }
    } else {
      for (let i = 0; i < miniGame.yarns.length; i++) {
        const b = miniGame.yarns[i];
        const dist = Math.hypot(normX - b.x, normY - b.y);
        if (dist <= 0.17) {
          miniGame.score += 1;
          audio.hit();
          spawnParticles(x, y, 'spark', 5);
          miniGame.yarns[i] = createYarnBall();
          minigameScoreEl.textContent = String(miniGame.score);
          break;
        }
      }
    }
    return;
  }

  // 2. Direct tap on park butterfly for a cute discovery bonus
  if (anim.butterflyHitbox && isInsideBox(x, y, anim.butterflyHitbox)) {
    anim.butterfly = null;
    anim.butterflyHitbox = null;
    state.stats.happiness = clampStat(state.stats.happiness + 6);
    state.careSeconds += 15;
    audio.hit();
    spawnParticles(x, y, 'heart', 4);
    saveState(state);
    updateUI();
    showToast(PARK_DISCOVERIES[Math.floor(Math.random() * PARK_DISCOVERIES.length)]);
    return;
  }

  // 3. Direct tap on floor mess to tidy individual spot
  for (let i = 0; i < anim.messHitboxes.length; i++) {
    const hb = anim.messHitboxes[i];
    if (isInsideBox(x, y, hb)) {
      state.messes = state.messes.filter((m) => m.id !== hb.id);
      state.stats.cleanliness = clampStat(state.stats.cleanliness + 20);
      audio.clean();
      spawnParticles(x, y, 'dust', 4);
      saveState(state);
      updateUI();
      showToast('Tidied up!');
      return;
    }
  }

  // 4. Direct tap / rub on your cat or visiting friend
  if (isInsideBox(x, y, anim.catHitbox)) {
    isPointerDownOnCat = 'main';
    petCatAt(x, y, false);
  } else if (state.friend && isInsideBox(x, y, anim.friendHitbox)) {
    isPointerDownOnCat = 'friend';
    petCatAt(x, y, true);
  }
});

petCanvas.addEventListener('pointermove', (ev) => {
  if (!isPointerDownOnCat || !state.adopted || miniGame.active) return;
  const { x, y } = getCanvasCoords(ev);
  if (isPointerDownOnCat === 'main' && isInsideBox(x, y, anim.catHitbox)) {
    petCatAt(x, y, false);
  } else if (isPointerDownOnCat === 'friend' && state.friend && isInsideBox(x, y, anim.friendHitbox)) {
    petCatAt(x, y, true);
  }
});

window.addEventListener('pointerup', () => {
  isPointerDownOnCat = false;
});

// ==========================================
// Onboarding & Profile Modals
// ==========================================
coatButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.beep();
    selectedOnboardingCoat = btn.dataset.coat;
    coatButtons.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-selected', active);
      b.setAttribute('aria-checked', String(active));
    });
  });
});

onboardingForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const chosenName = (catNameInput.value || '').trim() || 'Mochi';
  state = {
    ...createDefaultState(),
    adopted: true,
    name: chosenName.slice(0, 12),
    coat: selectedOnboardingCoat,
    muted: state.muted,
    lastUpdated: Date.now(),
  };
  audio.meow();
  saveState(state);
  updateUI();
  showToast(`Welcome home, ${state.name}!`);

  petHint.hidden = false;
  clearTimeout(hintTimeout);
  hintTimeout = setTimeout(() => {
    petHint.hidden = true;
  }, 5500);
});

petIdentityBtn.addEventListener('click', () => {
  audio.beep();
  renameInput.value = state.name;
  petSettingsModal.hidden = false;
  setTimeout(() => renameInput.focus(), 50);
});

settingsCancelBtn.addEventListener('click', () => {
  audio.beep();
  petSettingsModal.hidden = true;
});

renameForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const updated = renameInput.value.trim();
  if (updated) {
    state.name = updated.slice(0, 12);
    saveState(state);
    updateUI();
    showToast(`Renamed to ${state.name}!`);
  }
  audio.beep();
  petSettingsModal.hidden = true;
});

resetPetBtn.addEventListener('click', () => {
  audio.beep();
  const preservedMute = state.muted;
  state = createDefaultState();
  state.muted = preservedMute;
  selectedOnboardingCoat = 'ginger';
  coatButtons.forEach((b) => {
    const active = b.dataset.coat === 'ginger';
    b.classList.toggle('is-selected', active);
    b.setAttribute('aria-checked', String(active));
  });
  catNameInput.value = '';
  saveState(state);
  petSettingsModal.hidden = true;
  updateUI();
});

// ==========================================
// Daily Companion To-Do List (localStorage + JSON Import/Export)
// ==========================================
function loadTodos() {
  try {
    const raw = localStorage.getItem(TODO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sanitizeTodoArray(parsed);
  } catch {
    return [];
  }
}

function saveTodos() {
  try {
    localStorage.setItem(TODO_STORAGE_KEY, JSON.stringify(todos));
  } catch {
    // Ignore storage quota restrictions gracefully
  }
}

function sanitizeTodoArray(arr) {
  const result = [];
  for (const item of arr) {
    if (typeof item === 'string') {
      const text = item.trim().slice(0, 120);
      if (text) {
        result.push({
          id: `todo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          text,
          done: false,
          createdAt: Date.now(),
        });
      }
    } else if (item && typeof item === 'object') {
      const rawText = typeof item.text === 'string' ? item.text : typeof item.title === 'string' ? item.title : '';
      const text = rawText.trim().slice(0, 120);
      if (!text) continue;
      result.push({
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id.trim().slice(0, 64)
            : `todo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        text,
        done: Boolean(item.done || item.completed),
        createdAt: Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : Date.now(),
      });
    }
  }
  return result;
}

let todos = loadTodos();

function renderTodos() {
  const total = todos.length;
  const doneCount = todos.filter((t) => t.done).length;
  const openCount = total - doneCount;

  todoSummary.textContent = `${doneCount}/${total} DONE`;
  if (openCount > 0) {
    todoTabCount.textContent = `· ${openCount}`;
    todoTabCount.hidden = false;
  } else {
    todoTabCount.hidden = true;
  }

  todoList.textContent = '';
  todoEmpty.hidden = total > 0;

  todos.forEach((item) => {
    const li = document.createElement('li');
    li.className = item.done ? 'todo-item is-done' : 'todo-item';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'todo-toggle';
    toggleBtn.setAttribute('aria-pressed', String(item.done));
    toggleBtn.setAttribute('aria-label', item.done ? `Mark "${item.text}" incomplete` : `Complete "${item.text}"`);

    const box = document.createElement('span');
    box.className = 'todo-check';
    box.setAttribute('aria-hidden', 'true');
    box.textContent = item.done ? '✓' : '';

    const label = document.createElement('span');
    label.className = 'todo-text';
    label.textContent = item.text;

    toggleBtn.appendChild(box);
    toggleBtn.appendChild(label);
    toggleBtn.addEventListener('click', () => {
      item.done = !item.done;
      if (item.done) {
        audio.hit();
      } else {
        audio.beep();
      }
      saveTodos();
      renderTodos();
      if (activeTab === 'todo') updateUI();
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'todo-delete';
    delBtn.setAttribute('aria-label', `Delete "${item.text}"`);
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => {
      audio.beep();
      todos = todos.filter((t) => t.id !== item.id);
      saveTodos();
      renderTodos();
      if (activeTab === 'todo') updateUI();
    });

    li.appendChild(toggleBtn);
    li.appendChild(delBtn);
    todoList.appendChild(li);
  });

  btnTodoClear.disabled = doneCount === 0;
  btnTodoExport.disabled = total === 0;
}

function switchTab(nextTab) {
  if (activeTab === nextTab) return;
  if (nextTab === 'todo' && miniGame.active) {
    endMiniGame(true);
  }
  activeTab = nextTab;
  audio.beep();
  updateUI();
  renderTodos();
}

tabPet.addEventListener('click', () => switchTab('pet'));
tabTodo.addEventListener('click', () => switchTab('todo'));

todoForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const text = todoInput.value.trim().slice(0, 120);
  if (!text) return;
  todos.unshift({
    id: `todo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    text,
    done: false,
    createdAt: Date.now(),
  });
  todoInput.value = '';
  audio.beep();
  saveTodos();
  renderTodos();
  updateUI();
});

btnTodoClear.addEventListener('click', () => {
  const before = todos.length;
  todos = todos.filter((t) => !t.done);
  const removed = before - todos.length;
  if (removed > 0) {
    audio.clean();
    saveTodos();
    renderTodos();
    updateUI();
    showToast(`Cleared ${removed} completed`);
  }
});

btnTodoExport.addEventListener('click', () => {
  if (todos.length === 0) {
    audio.nope();
    showToast('No tasks to export');
    return;
  }
  const payload = {
    app: 'KittyPocket',
    version: 1,
    exportedAt: new Date().toISOString(),
    todos,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nekopocket-todos-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  audio.win();
  showToast(`Exported ${todos.length} task${todos.length === 1 ? '' : 's'}!`);
});

btnTodoImport.addEventListener('click', () => {
  audio.beep();
  todoImportFile.value = '';
  todoImportFile.click();
});

todoImportFile.addEventListener('change', async (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  try {
    const raw = await file.text();
    const parsed = JSON.parse(raw);
    const listCandidate = Array.isArray(parsed)
      ? parsed
      : parsed && Array.isArray(parsed.todos)
        ? parsed.todos
        : null;
    if (!listCandidate) {
      throw new Error('Invalid format');
    }
    const incoming = sanitizeTodoArray(listCandidate);
    if (incoming.length === 0) {
      audio.nope();
      showToast('No valid tasks in file');
      return;
    }

    const existingIds = new Set(todos.map((t) => t.id));
    let added = 0;
    incoming.forEach((item) => {
      if (!existingIds.has(item.id)) {
        todos.push(item);
        existingIds.add(item.id);
        added += 1;
      }
    });

    saveTodos();
    renderTodos();
    updateUI();
    audio.win();
    showToast(added > 0 ? `Imported ${added} task${added === 1 ? '' : 's'}!` : 'All tasks already loaded');
  } catch {
    audio.nope();
    showToast('Invalid JSON file');
  }
});

// ==========================================
// Button & Keyboard Wiring
// ==========================================
btnFeed.addEventListener('click', handleFeed);
btnPlay.addEventListener('click', startMiniGame);
btnLights.addEventListener('click', handleLightsToggle);
btnClean.addEventListener('click', handleClean);
btnOuting.addEventListener('click', handleOutingToggle);
btnFriend.addEventListener('click', handleFriendToggle);

muteBtn.addEventListener('click', () => {
  state.muted = !state.muted;
  audio.setMuted(state.muted);
  if (!state.muted) audio.beep();
  saveState(state);
  updateUI();
});

window.addEventListener('keydown', (ev) => {
  if (!petSettingsModal.hidden || !iosInstallModal.hidden) {
    if (ev.key === 'Escape') {
      petSettingsModal.hidden = true;
      iosInstallModal.hidden = true;
    }
    return;
  }
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (!state.adopted || activeTab !== 'pet') return;
  if (ev.key === '1') handleFeed();
  if (ev.key === '2') startMiniGame();
  if (ev.key === '3') handleLightsToggle();
  if (ev.key === '4') handleClean();
  if (ev.key === '5') handleOutingToggle();
  if (ev.key === '6') handleFriendToggle();
});

// ==========================================
// PWA Installation, Service Worker & Offline Status
// ==========================================
let deferredInstallPrompt = null;
const isStandalone =
  window.matchMedia('(display-mode: standalone)').matches ||
  window.navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent);

function refreshInstallButton() {
  if (isStandalone) {
    pwaInstallBtn.hidden = true;
    return;
  }
  pwaInstallBtn.hidden = !(deferredInstallPrompt || isIOS);
}

window.addEventListener('beforeinstallprompt', (ev) => {
  ev.preventDefault();
  deferredInstallPrompt = ev;
  refreshInstallButton();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  pwaInstallBtn.hidden = true;
  showToast('Installed on Home Screen!');
});

pwaInstallBtn.addEventListener('click', async () => {
  audio.beep();
  if (deferredInstallPrompt) {
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      deferredInstallPrompt = null;
      pwaInstallBtn.hidden = true;
    }
  } else if (isIOS) {
    iosInstallModal.hidden = false;
  }
});

iosModalClose.addEventListener('click', () => {
  audio.beep();
  iosInstallModal.hidden = true;
});

function updateOnlineBadge() {
  offlineBanner.hidden = navigator.onLine;
}
window.addEventListener('online', updateOnlineBadge);
window.addEventListener('offline', updateOnlineBadge);

const IS_DEV_PREVIEW =
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1' ||
  window.location.hostname.startsWith('ais-dev-');

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (IS_DEV_PREVIEW) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys.filter((k) => k.startsWith('nekopocket-cache-')).map((k) => caches.delete(k))
            )
          )
          .catch(() => {});
      }
      return;
    }

    navigator.serviceWorker.register('/KittyPocket/sw.js', { updateViaCache: 'none' }).catch(() => {});
  });
}

// ==========================================
// Boot & Real-Time Loop
// ==========================================
if (state.adopted) {
  const initialElapsed = (Date.now() - (state.lastUpdated || Date.now())) / 1000;
  applyElapsedSeconds(initialElapsed, true);
  saveState(state);
}

refreshInstallButton();
updateOnlineBadge();
renderTodos();
updateUI();

setInterval(() => {
  if (!state.adopted || document.visibilityState !== 'visible') return;
  applyElapsedSeconds(1, false);
  saveState(state);
  updateUI();
}, 1000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    handleReturnFromBackground();
  } else if (state.adopted) {
    saveState(state);
  }
});

window.addEventListener('pagehide', () => {
  if (state.adopted) saveState(state);
});

requestAnimationFrame(frameLoop);
