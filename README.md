# CmdTray (MVP)

Storico automatico dei comandi copiati, con pillola in overlay.

## Avvio
1. Prerequisiti: Rust (rustup), Node.js, dipendenze Tauri v2 per il tuo OS (https://tauri.app/start/prerequisites/)
2. `npm install`
3. Genera le icone da un PNG 1024x1024: `npx tauri icon percorso/icona.png`
4. `npm run dev`

## Struttura
- src-tauri/src/lib.rs        setup, tray, comandi Tauri, thread watcher
- src-tauri/src/filter.rs     euristica "e' un comando?", sanitizer, shell guess
- src-tauri/src/db.rs         SQLite (rusqlite)
- src/                        UI pillola + pannello (HTML/CSS/JS, nessun bundler)

## TODO (fase 2)
- Evento nativo clipboard su Windows (AddClipboardFormatListener) al posto del polling
- Ignorare contenuti "concealed" dei password manager (macOS: org.nspasteboard.ConcealedType, Windows: ExcludeClipboardContentFromMonitorProcessing)
- Finestra non attivante (WS_EX_NOACTIVATE / NSPanel) e livello sopra le app a schermo intero
- Drag e snap della pillola, scorciatoia globale, impostazioni, cifratura DB
