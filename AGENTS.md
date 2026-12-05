# CmdTray

App Tauri v2 (Windows/macOS) che monitora la clipboard, salva i comandi shell in SQLite e li mostra in una pillola/pannello overlay ancorato al bordo destro dello schermo. Backend Rust in `src-tauri/`, UI plain HTML/CSS/JS in `src/` (nessun bundler, nessun framework).

## Dev environment

- Prerequisiti: Node.js (presente), Rust via rustup (**non installato su questa macchina**: `~/.cargo` non esiste, `cargo` non è in PATH), dipendenze Tauri v2 per OS (su Windows: MSVC Build Tools + WebView2 — https://tauri.app/start/prerequisites/).
- Setup: `npm install` (devDeps: solo `@tauri-apps/cli` ^2).
- Icone: `src-tauri/icons/` **non esiste**; vanno generate da un PNG 1024x1024 prima di buildare: `npx tauri icon percorso/icona.png`.
- La repo **non è un repo git** (nessun `.git`): non ci sono commit né lockfile (`Cargo.lock` assente).

## Build & test

- `npm run dev` → `tauri dev` (sviluppo con hot-reload).
- `npm run build` → `tauri build` (bundle release; fallisce se mancano le icone, vedi `bundle.icon` in `tauri.conf.json`).
- Nessun script di test né di lint. Verifica minima: `npm run build`, oppure `cargo check` dentro `src-tauri/`.

## Architettura

- `src-tauri/src/lib.rs` — setup, tray icon, comandi Tauri, thread watcher clipboard (polling `arboard` ogni 400 ms), costanti `PILL` (44x96) e `PANEL` (320x380).
- `src-tauri/src/filter.rs` — euristica "sembra un comando?" (`looks_like_command`), `sanitize` (oscura password/token/api_key), `shell_guess` (sh/cmd/PS).
- `src-tauri/src/db.rs` — SQLite via `rusqlite` (feature `bundled`); tabella unica `commands` (id, text, shell, ts, pinned, count).
- `src/` — `index.html`, `style.css`, `main.js`: pillola + pannello, serviti come statici (`frontendDist: "../src"`).

## Conventions

- Comandi Tauri: attributo `#[tauri::command]`, firma `Result<T, String>` con `.map_err(|e| e.to_string())`; registrati in `generate_handler!` in `lib.rs`. Nomi snake_case; il frontend li invoca con gli stessi nomi (`invoke('get_history', { query })`).
- State globale: `AppState { db: Mutex<Connection>, last: Mutex<String> }` via `app.manage` + `State<AppState>`.
- Eventi verso il frontend: kebab-case, es. `app.emit("history-updated", ())` → `listen('history-updated', ...)` in `main.js`.
- Frontend: `withGlobalTauri: true`, quindi `window.__TAURI__.core` / `window.__TAURI__.event` senza import; DOM puro con `createElement`, niente innerHTML per dati utente.
- Commenti e testi UI in italiano (menu tray "Esci", placeholder, hint).
- `copy_command` aggiorna `state.last` prima di scrivere sulla clipboard: serve al watcher per non ri-salvare la propria copia — non rimuovere questa riga.
- Dimensioni finestra: `tauri.conf.json` (main 44x96) deve restare allineato a `PILL`/`PANEL` in `lib.rs`; il resize lo fa il comando `set_expanded`.

## Pitfalls

- `npm run dev`/`build` non funzionano finché Rust non è installato (rustup + target MSVC); `cargo check` va avviato solo dopo.
- Senza `src-tauri/icons/` sia `tauri build` che il tray/window icon (`app.default_window_icon()`) falliscono: genera le icone come prima cosa dopo `npm install`.
- Il DB reale sta in `app_data_dir()/history.db` (identifier `dev.cmdtray.app` → su Windows `%APPDATA%/dev.cmdtray.app/history.db`): sviluppando su questa macchina si accumula storico vero; per test "puliti" elimina quel file.
- Il watcher polla la clipboard ogni 400 ms e scarta testi >500 char o >3 righe; se una modifica a `filter.rs` non salva nulla, controlla prima l'euristica `looks_like_command` (prefissi in `PREFIXES`, flag, pipe/`&&`).
- `upsert` incrementa `count` solo se il testo è identico all'ultima riga salvata (non dedup globale): non aspettarti un GROUP BY.
- macOS: `macOSPrivateApi: true` + `ActivationPolicy::Accessory` in setup; niente Dock icon.
- CSP è `null` e non c'è bundler: non aggiungere build step per il frontend senza aggiornare `frontendDist`.