mod db;
mod filter;

use rusqlite::Connection;
use std::{sync::Mutex, thread, time::Duration};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, LogicalPosition, LogicalSize, Manager, State, WebviewWindow,
};

const PILL: (f64, f64) = (44.0, 96.0);
const PANEL: (f64, f64) = (320.0, 380.0);

struct AppState {
    db: Mutex<Connection>,
    last: Mutex<String>, // ultimo testo visto in clipboard
}

/// Ancora la finestra al bordo destro dello schermo, centrata in verticale.
fn place(win: &WebviewWindow, w: f64, h: f64) -> tauri::Result<()> {
    let m = match win.current_monitor()? {
        Some(m) => m,
        None => match win.primary_monitor()? {
            Some(m) => m,
            None => return Ok(()),
        },
    };
    let sf = m.scale_factor();
    let size = m.size().to_logical::<f64>(sf);
    let pos = m.position().to_logical::<f64>(sf);
    win.set_size(LogicalSize::new(w, h))?;
    win.set_position(LogicalPosition::new(
        pos.x + size.width - w,
        pos.y + (size.height - h) / 2.0,
    ))?;
    Ok(())
}

#[tauri::command]
fn set_expanded(window: WebviewWindow, expanded: bool) -> Result<(), String> {
    let (w, h) = if expanded { PANEL } else { PILL };
    place(&window, w, h).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_history(state: State<AppState>, query: String) -> Result<Vec<db::Cmd>, String> {
    let conn = state.db.lock().unwrap();
    db::list(&conn, &query, 10).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_count(state: State<AppState>) -> Result<i64, String> {
    let conn = state.db.lock().unwrap();
    db::count(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
fn copy_command(state: State<AppState>, text: String) -> Result<(), String> {
    // aggiorno "last" cosi' il watcher non ri-salva la copia fatta da noi
    *state.last.lock().unwrap() = text.clone();
    arboard::Clipboard::new()
        .and_then(|mut c| c.set_text(text))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn toggle_pin(state: State<AppState>, id: i64) -> Result<(), String> {
    db::toggle_pin(&state.db.lock().unwrap(), id).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_command(state: State<AppState>, id: i64) -> Result<(), String> {
    db::delete(&state.db.lock().unwrap(), id).map_err(|e| e.to_string())
}

fn spawn_clipboard_watcher(app: tauri::AppHandle) {
    thread::spawn(move || {
        let mut clipboard = match arboard::Clipboard::new() {
            Ok(c) => c,
            Err(_) => return,
        };
        loop {
            thread::sleep(Duration::from_millis(400));
            let Ok(text) = clipboard.get_text() else { continue };
            let state = app.state::<AppState>();
            {
                let mut last = state.last.lock().unwrap();
                if *last == text {
                    continue;
                }
                *last = text.clone();
            }
            if !filter::looks_like_command(&text) {
                continue;
            }
            let clean = filter::sanitize(text.trim());
            let shell = filter::shell_guess(&clean);
            if db::upsert(&state.db.lock().unwrap(), &clean, shell).is_ok() {
                let _ = app.emit("history-updated", ());
            }
        }
    });
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            set_expanded,
            get_history,
            get_count,
            copy_command,
            toggle_pin,
            delete_command
        ])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let conn = db::open(&dir.join("history.db"))?;
            app.manage(AppState {
                db: Mutex::new(conn),
                last: Mutex::new(String::new()),
            });

            if let Some(win) = app.get_webview_window("main") {
                place(&win, PILL.0, PILL.1)?;
            }

            let quit = MenuItem::with_id(app, "quit", "Esci", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .on_menu_event(|app, event| {
                    if event.id.as_ref() == "quit" {
                        app.exit(0);
                    }
                })
                .build(app)?;

            spawn_clipboard_watcher(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("errore avvio CmdTray");
}
