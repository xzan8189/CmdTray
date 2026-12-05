use rusqlite::{params, Connection, Result};
use serde::Serialize;
use std::path::Path;

#[derive(Serialize)]
pub struct Cmd {
    pub id: i64,
    pub text: String,
    pub shell: String,
    pub ts: i64,
    pub pinned: bool,
    pub count: i64,
}

pub fn open(path: &Path) -> Result<Connection> {
    let conn = Connection::open(path)?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS commands (
            id     INTEGER PRIMARY KEY AUTOINCREMENT,
            text   TEXT NOT NULL,
            shell  TEXT NOT NULL,
            ts     INTEGER NOT NULL,
            pinned INTEGER NOT NULL DEFAULT 0,
            count  INTEGER NOT NULL DEFAULT 1
        );
        CREATE INDEX IF NOT EXISTS idx_commands_ts ON commands(ts);",
    )?;
    Ok(conn)
}

fn now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// Inserisce un comando; se identico all'ultimo salvato incrementa il contatore.
pub fn upsert(conn: &Connection, text: &str, shell: &str) -> Result<()> {
    let last: Option<(i64, String)> = conn
        .query_row(
            "SELECT id, text FROM commands ORDER BY ts DESC, id DESC LIMIT 1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .ok();
    match last {
        Some((id, t)) if t == text => {
            conn.execute(
                "UPDATE commands SET count = count + 1, ts = ?1 WHERE id = ?2",
                params![now(), id],
            )?;
        }
        _ => {
            conn.execute(
                "INSERT INTO commands (text, shell, ts) VALUES (?1, ?2, ?3)",
                params![text, shell, now()],
            )?;
        }
    }
    Ok(())
}

pub fn list(conn: &Connection, query: &str, limit: i64) -> Result<Vec<Cmd>> {
    let like = format!("%{}%", query);
    let mut stmt = conn.prepare(
        "SELECT id, text, shell, ts, pinned, count FROM commands
         WHERE text LIKE ?1
         ORDER BY pinned DESC, ts DESC, id DESC LIMIT ?2",
    )?;
    let rows = stmt.query_map(params![like, limit], |r| {
        Ok(Cmd {
            id: r.get(0)?,
            text: r.get(1)?,
            shell: r.get(2)?,
            ts: r.get(3)?,
            pinned: r.get::<_, i64>(4)? != 0,
            count: r.get(5)?,
        })
    })?;
    rows.collect()
}

pub fn toggle_pin(conn: &Connection, id: i64) -> Result<()> {
    conn.execute("UPDATE commands SET pinned = 1 - pinned WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn delete(conn: &Connection, id: i64) -> Result<()> {
    conn.execute("DELETE FROM commands WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn count(conn: &Connection) -> Result<i64> {
    conn.query_row("SELECT COUNT(*) FROM commands", [], |r| r.get(0))
}
