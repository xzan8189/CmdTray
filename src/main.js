const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const pill = document.getElementById('pill');
const countEl = document.getElementById('count');
const search = document.getElementById('search');
const list = document.getElementById('list');

const CLOSE_ANIM_MS = 160; // deve coincidere con la durata di panel-out in style.css
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Velocità animazioni scelta dall'utente (0.5x = lenta, 2x = doppia più veloce):
// il CSS usa --anim-speed = 1 / velocità come moltiplicatore di tutte le durate.
const ANIM_SPEED_KEY = 'cmdtr.anim.speed';
const SPEED_MIN = 0.5;
const SPEED_MAX = 2;
const clampSpeed = (v) => (Number.isFinite(v) ? Math.min(SPEED_MAX, Math.max(SPEED_MIN, v)) : 1);
let animSpeed = clampSpeed(parseFloat(localStorage.getItem(ANIM_SPEED_KEY)));

function applyAnimSpeed() {
  document.documentElement.style.setProperty('--anim-speed', (1 / animSpeed).toFixed(4));
}

// Tempo di chiusura automatica del pannello quando il mouse esce (ms).
const CLOSE_DELAY_KEY = 'cmdtr.panel.closeDelayMs';
const DELAY_MIN = 200;
const DELAY_MAX = 2000;
const DELAY_DEFAULT = 400;
const clampDelay = (v) => (Number.isFinite(v) ? Math.min(DELAY_MAX, Math.max(DELAY_MIN, v)) : DELAY_DEFAULT);
let closeDelayMs = clampDelay(parseInt(localStorage.getItem(CLOSE_DELAY_KEY), 10));

// Delay di apertura del pannello al passaggio del mouse (ms).
const OPEN_DELAY_KEY = 'cmdtr.panel.openDelayMs';
const OPEN_MIN = 0;
const OPEN_MAX = 1000;
const OPEN_DEFAULT = 150;
const clampOpen = (v) => (Number.isFinite(v) ? Math.min(OPEN_MAX, Math.max(OPEN_MIN, v)) : OPEN_DEFAULT);
let openDelayMs = clampOpen(parseInt(localStorage.getItem(OPEN_DELAY_KEY), 10));

let expanded = false;
let openTimer = null;
let closeTimer = null;
let expandGen = 0; // generazione espansione: invalida i percorsi di chiusura in corso

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function setExpanded(v) {
  if (expanded === v) return;
  expanded = v;
  const gen = ++expandGen;
  if (v) {
    showView(false); // si riapre sempre dallo storico, non dalle impostazioni
    document.body.classList.remove('closing');
    document.body.classList.add('open');
    await invoke('set_expanded', { expanded: true });
    if (gen === expandGen) refresh();
    return;
  }
  // Chiusura: il pannello scivola verso il bordo destro sfumando, poi la finestra
  // torna a dimensione pillola (resize su contenuto già invisibile) e la pillola
  // riappare con un piccolo scale-in.
  document.body.classList.add('closing');
  await sleep(reduceMotion.matches ? 0 : Math.round(CLOSE_ANIM_MS / animSpeed));
  if (gen !== expandGen) return; // nel frattempo si è riaperti: lasciate perdere
  await invoke('set_expanded', { expanded: false });
  if (gen !== expandGen) return;
  document.body.classList.remove('closing', 'open');
  pill.classList.remove('restore', 'pulse');
  void pill.offsetWidth; // force reflow: fa ripartire l'animazione
  pill.classList.add('restore');
}

async function refreshCount() {
  countEl.textContent = await invoke('get_count');
}

async function refresh() {
  const items = await invoke('get_history', { query: search.value });
  list.replaceChildren(...items.map(renderRow));
}

function renderRow(it) {
  const row = document.createElement('div');
  row.className = 'row';

  const pin = document.createElement('span');
  pin.className = 'pin';
  pin.textContent = it.pinned ? '\u2022' : '';

  const txt = document.createElement('span');
  txt.className = 'txt';
  txt.textContent = it.text;
  txt.title = it.text;

  const badge = document.createElement('span');
  badge.className = 'badge ' + it.shell;
  badge.textContent = it.shell;

  const del = document.createElement('span');
  del.className = 'del';
  del.textContent = '\u00d7';
  del.onclick = async (e) => {
    e.stopPropagation();
    await invoke('delete_command', { id: it.id });
    refresh(); refreshCount();
  };

  row.onclick = async () => {
    await invoke('copy_command', { text: it.text });
    row.classList.add('flash');
    setTimeout(() => row.classList.remove('flash'), 400);
  };
  row.oncontextmenu = async (e) => {
    e.preventDefault();
    await invoke('toggle_pin', { id: it.id });
    refresh();
  };

  row.append(pin, txt, badge, del);
  return row;
}

const root = document.getElementById('root');
root.addEventListener('mouseenter', () => {
  clearTimeout(closeTimer);
  openTimer = setTimeout(() => setExpanded(true), openDelayMs);
});
root.addEventListener('mouseleave', () => {
  clearTimeout(openTimer);
  closeTimer = setTimeout(() => {
    if (document.activeElement === search && search.value) return; // ricerca attiva
    setExpanded(false);
  }, closeDelayMs);
});

search.addEventListener('input', refresh);

// Pannello impostazioni: si apre dall'ingranaggio, si torna al storico con la freccia.
const gear = document.getElementById('gear');
const back = document.getElementById('back');
const viewMain = document.getElementById('view-main');
const viewSettings = document.getElementById('view-settings');
const speedEl = document.getElementById('speed');
const speedVal = document.getElementById('speed-val');
const speedReset = document.getElementById('speed-reset');

function showView(settings) {
  viewMain.hidden = settings;
  viewSettings.hidden = !settings;
}

function renderSpeed() {
  speedEl.value = String(animSpeed);
  speedVal.textContent = animSpeed.toFixed(1) + '\u00d7';
}

function saveSpeed() {
  applyAnimSpeed();
  localStorage.setItem(ANIM_SPEED_KEY, String(animSpeed));
  renderSpeed();
}

gear.addEventListener('click', () => showView(true));
back.addEventListener('click', () => showView(false));
speedEl.addEventListener('input', () => {
  animSpeed = clampSpeed(parseFloat(speedEl.value));
  saveSpeed();
});
speedReset.addEventListener('click', () => {
  animSpeed = 1;
  saveSpeed();
});

applyAnimSpeed(); // applica la velocità salvata all'avvio
renderSpeed();

// Slider "chiusura automatica": quanto il pannello resta aperto col mouse fuori.
const delayEl = document.getElementById('close-delay');
const delayVal = document.getElementById('close-delay-val');
const delayReset = document.getElementById('close-delay-reset');

function renderDelay() {
  delayEl.value = String(closeDelayMs / 1000);
  delayVal.textContent = (closeDelayMs / 1000).toFixed(1) + 's';
}

delayEl.addEventListener('input', () => {
  closeDelayMs = clampDelay(Math.round(parseFloat(delayEl.value) * 1000));
  localStorage.setItem(CLOSE_DELAY_KEY, String(closeDelayMs));
  renderDelay();
});
delayReset.addEventListener('click', () => {
  closeDelayMs = DELAY_DEFAULT;
  localStorage.setItem(CLOSE_DELAY_KEY, String(closeDelayMs));
  renderDelay();
});

renderDelay();

// Slider "apertura automatica": attesa dall'hover prima di aprire il pannello.
const openDelayEl = document.getElementById('open-delay');
const openDelayVal = document.getElementById('open-delay-val');
const openDelayReset = document.getElementById('open-delay-reset');

function renderOpenDelay() {
  openDelayEl.value = String(openDelayMs / 1000);
  openDelayVal.textContent = (openDelayMs / 1000).toFixed(2) + 's';
}

openDelayEl.addEventListener('input', () => {
  openDelayMs = clampOpen(Math.round(parseFloat(openDelayEl.value) * 1000));
  localStorage.setItem(OPEN_DELAY_KEY, String(openDelayMs));
  renderOpenDelay();
});
openDelayReset.addEventListener('click', () => {
  openDelayMs = OPEN_DEFAULT;
  localStorage.setItem(OPEN_DELAY_KEY, String(openDelayMs));
  renderOpenDelay();
});

renderOpenDelay();

listen('history-updated', () => {
  refreshCount();
  if (expanded) refresh();
  pill.classList.remove('pulse', 'restore');
  void pill.offsetWidth;
  pill.classList.add('pulse');
});

refreshCount();
