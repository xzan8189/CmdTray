const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const pill = document.getElementById('pill');
const countEl = document.getElementById('count');
const search = document.getElementById('search');
const list = document.getElementById('list');

let expanded = false;
let openTimer = null;
let closeTimer = null;

async function setExpanded(v) {
  if (expanded === v) return;
  expanded = v;
  document.body.classList.toggle('open', v);
  await invoke('set_expanded', { expanded: v });
  if (v) refresh();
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
  pill.classList.remove('pulse');
  void pill.offsetWidth;
  pill.classList.add('pulse');
});

refreshCount();
