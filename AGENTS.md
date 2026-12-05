# CmdTray

App Tauri v2 (Windows/macOS) che monitora la clipboard, salva i comandi shell in SQLite e li mostra in una pillola/pannello overlay ancorato al bordo destro dello schermo. Backend Rust in `src-tauri/`, UI plain HTML/CSS/JS in `src/` (nessun bundler, nessun framework).

## Dev environment

- Prerequisiti installati su questa macchina: Node.js, MSVC Build Tools, WebView2, Rust via rustup (toolchain `stable-msvc`, cargo 1.100.1 in `~/.cargo/bin`; nelle shell aperte prima dell'installazione serve `export PATH="$HOME/.cargo/bin:$PATH"`).
- Setup: `npm install` (devDeps: solo `@tauri-apps/cli` 2.13.0; `node_modules/` già presente).
- Icone: generate e committate in `src-tauri/icons/` da `scripts/make_icon.py` (PNG 1024x1024 → `icon-src.png` → `npx tauri icon icon-src.png`); per rifarle è sufficiente rieseguire lo script.
- La repo è git (branch `main`); `Cargo.lock` e `package-lock.json` sono committati (lockfile di app: non cancellarli).

## Build & test

- `npm run dev` → `tauri dev` (sviluppo con hot-reload; prima build debug ~40s).
- `npm run build` → `tauri build` (release; produce MSI + NSIS in `src-tauri/target/release/bundle/`; WiX/NSIS vengono scaricati da Tauri al primo build).
- Nessun framework di test né lint. Verifica minima: `cargo check` dentro `src-tauri/` (verde, zero warning) oppure `npm run build`.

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

## Branching strategy (gitflow)

- `main` = produzione: accetta solo merge da `release/*` o `hotfix/*`; a ogni merge in `main` la pipeline crea la release su GitHub (sezione successiva).
- `develop` = integrazione: i `feature/*` si diramano da `develop` e vi tornano dentro; `main` non riceve mai merge diretti da `feature/*`.
- `release/<versione>` (es. `release/0.2.0`): si dirama da `develop` per stabilizzare una release; ammessi solo bugfix minimi; bump di versione qui dentro; merge in `main` e in `develop`.
- `hotfix/<descrizione>`: si dirama da `main`, bump di patch qui dentro, merge in `main` e `develop`.
- Il bump di versione (`version` in `src-tauri/tauri.conf.json` E `package.json`, stessi valori) avviene sulla `release/*` o `hotfix/*`: al merge in `main` è il bump a far scattare la nuova release `v<version>`.
- Tag semver con prefisso `v`: `vMAJOR.MINOR.PATCH` (i tag li crea la pipeline, non a mano).
- Mai force-push su `main`/`develop`; mai commit diretti su `main`.

## Release automatiche su GitHub (pipeline, non manuale)

Le release NON si creano a mano: la workflow `.github/workflows/release.yml` gira a ogni push/merge su `main` e ha due job:

1. legge la versione dal campo `version` di `src-tauri/tauri.conf.json`;
2. job `release` (ubuntu): se la release `v<version>` non esiste ancora, la crea con tag sul commit di `main`; le release notes sono generate dai commit dal tag precedente (`git log --no-merges`, passate via `--notes-file`); se la release esiste già (versione non bumpata), esce senza fare nulla;
3. job `build` (windows, `needs: release`): **sempre** esegue `tauri build` e allega MSI + NSIS alla release della versione corrente (`gh release upload --clobber`) — l'eseguibile è prodotto sempre dalla pipeline, mai buildato a mano;
4. push multipli su `main` senza bump non generano release duplicate, ma il job `build` ricompila e rinfresca gli asset della release esistente.

Regole collegate:

- Il bump di versione avviene sulla `release/*`/`hotfix/*` PRIMA del merge in `main` (vedi gitflow sopra).
- L'eseguibile (MSI/NSIS) è generato solo dalla CI: non committare i bundle in git (stanno in `src-tauri/target/`, gitignored).
- Verifica esito: tab Actions e Releases del repo (https://github.com/xzan8189/CmdTray/actions).
- Non usare `gh release create` a mano per lo stesso tag: la pipeline è l'unica fonte delle release.
- La workflow richiede `permissions: contents: write` (già configurata nel file).

## Pitfalls

- Il watcher salta testi identici al precedente (`state.last`): il `count` in DB sale solo se lo stesso comando riappare **dopo** un testo intermedio non salvato; copie consecutive identiche non producono righe né incrementi.
- I verbi cmd senza flag (`copy a b`, `del x`) e i verbi PS fuori da `Get-/Set-/New-/Invoke-/Remove-` senza flag (`Stop-Process` nudo) NON passano `looks_like_command`: non è un bug del watcher, è l'euristica.
- Il DB reale sta in `app_data_dir()/history.db` (identifier `dev.cmdtray.app` → su Windows `%APPDATA%/dev.cmdtray.app/history.db`): sviluppando su questa macchina si accumula storico vero; per test "puliti" elimina quel file.
- Il watcher polla la clipboard ogni 400 ms e scarta testi >500 char o >3 righe; se una modifica a `filter.rs` non salva nulla, controlla prima l'euristica `looks_like_command` (prefissi in `PREFIXES`, flag, pipe/`&&`).
- `upsert` incrementa `count` solo se il testo è identico all'ultima riga salvata (non dedup globale): non aspettarti un GROUP BY.
- macOS: `macOSPrivateApi: true` + `ActivationPolicy::Accessory` in setup; niente Dock icon.
- CSP è `null` e non c'è bundler: non aggiungere build step per il frontend senza aggiornare `frontendDist`.