const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const pill = document.getElementById('pill');
const countEl = document.getElementById('count');
const search = document.getElementById('search');
const list = document.getElementById('list');

const CLOSE_ANIM_MS = 160; // deve coincidere con la durata di panel-out in style.css
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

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
  await sleep(reduceMotion.matches ? 0 : CLOSE_ANIM_MS);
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
  openTimer = setTimeout(() => setExpanded(true), 150);
});
root.addEventListener('mouseleave', () => {
  clearTimeout(openTimer);
  closeTimer = setTimeout(() => {
    if (document.activeElement === search && search.value) return; // ricerca attiva
    setExpanded(false);
  }, 400);
});

search.addEventListener('input', refresh);

listen('history-updated', () => {
  refreshCount();
  if (expanded) refresh();
  pill.classList.remove('pulse', 'restore');
  void pill.offsetWidth;
  pill.classList.add('pulse');
});

refreshCount();
