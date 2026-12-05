<div align="center">
  <img src="src-tauri/icons/icon.png" alt="Icona CmdTray" width="110" height="110">
  <h1>CmdTray</h1>
  <p>Storico automatico dei comandi copiati, con pillola in overlay.</p>
</div>

---

## ✨ Feature

- 📋 **Monitoraggio automatico della clipboard** — un thread in Rust polla gli appunti (`arboard`, ogni 400 ms) e riconosce i testi che "sembra un comando" shell.
- 🧹 **Sanitizzazione automatica** — password, token e `api_key` vengono oscurati prima del salvataggio.
- 🖥️ **Riconoscimento della shell** — guess automatico sh / cmd / PowerShell sul comando salvato.
- 💾 **Storico persistente in SQLite** — tabella unica `commands` con testo, shell, timestamp, pin e contatore di riutilizzo (`count`).
- 💊 **Pillola in overlay** — finestra compatta (44×96) ancorata al bordo destro dello schermo, sempre in primo piano, senza decorazioni.
- 🗂️ **Pannello espandibile** — storico con ricerca, copia con un click e pin dei comandi.
- 📎 **Copia intelligente** — il comando viene scritto negli appunti e memorizzato in `state.last` perché il watcher non lo ri-salvi.
- 🖱️ **Tray icon** — accesso rapido dalla barra delle applicazioni (menu in italiano, "Esci").
- 🪶 **Leggero e senza bundler** — UI plain HTML/CSS/JS servita come statici (`frontendDist: ../src`), nessun framework.
- 🍎 **Windows e macOS** — su macOS senza icona nel Dock (`ActivationPolicy::Accessory`).

## 🏗️ Architettura

![Architettura di CmdTray](docs/architettura.svg)

Il flusso è tutto locale: il watcher legge la clipboard, la filter decide cosa salvare (oscurando i segreti), `db.rs` persiste in SQLite. La UI legge lo storico tramite i comandi Tauri (`get_history`) e riceve gli aggiornamenti via evento `history-updated`; la copia passa da `copy_command`, che aggiorna `state.last` prima di scrivere sulla clipboard per non ri-innescare il watcher.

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
