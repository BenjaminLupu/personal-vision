//! The small files Claude, the readers and the application exchange (PROTOCOLE-IA.md), all under
//! `resources/revisions/`: the lock Claude sets while it works, the application's acknowledgement,
//! the proposals (Claude's, those of a Word document, those made in PersonalVision), and the decisions
//! of the author. Each file has one author. (The folder was `resources/ai/` until 0.1.9.)
//! This only reads and writes them; what they mean is the interface's business.

use crate::error::AppError;
use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

const LOCK: &str = "lock.yaml";
const ACK: &str = "lock-ack.yaml";
const DECISIONS: &str = "decisions.yaml";
const PROPOSALS: &str = "proposals";
const ARCHIVE: &str = "archive";

/// What is in `resources/revisions/`: raw texts, parsed and checked by the interface.
#[derive(Debug, Serialize, Default, PartialEq, Eq)]
pub struct Exchange {
    pub lock: Option<String>,
    pub ack: Option<String>,
    pub decisions: Option<String>,
    /// The proposal batches by file name, oldest first (their names start with the date).
    pub proposals: Vec<NamedText>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct NamedText {
    pub name: String,
    pub text: String,
}

const FOLDER: &str = "revisions";
/// The name the folder had before it held the proposals of the readers and of the author too.
const LEGACY_FOLDER: &str = "ai";

fn dir(root: &Path) -> PathBuf {
    root.join("resources").join(FOLDER)
}

/// A project made before the folder was renamed: its `resources/ai/` becomes `resources/revisions/`. When both exist (a skill that
/// still writes in the old one), what is only in the old one is moved over and the old one goes when it is empty. Says whether
/// anything was moved.
pub fn migrate_legacy(root: &Path) -> Result<bool, AppError> {
    let old = root.join("resources").join(LEGACY_FOLDER);
    if !old.is_dir() {
        return Ok(false);
    }
    let new = dir(root);
    if !new.exists() {
        fs::rename(&old, &new)?;
        return Ok(true);
    }
    let mut moved = false;
    let mut stack = vec![PathBuf::new()];
    while let Some(rel) = stack.pop() {
        for entry in fs::read_dir(old.join(&rel))?.flatten() {
            let sub = rel.join(entry.file_name());
            if entry.path().is_dir() {
                stack.push(sub);
                continue;
            }
            let target = new.join(&sub);
            if target.exists() {
                continue; // (the new folder has it: it wins)
            }
            fs::create_dir_all(target.parent().unwrap())?;
            fs::rename(entry.path(), &target)?;
            moved = true;
        }
    }
    // the old folder goes when only empty folders are left in it
    fn prune(path: &Path) -> bool {
        let Ok(entries) = fs::read_dir(path) else { return false };
        let mut empty = true;
        for entry in entries.flatten() {
            if entry.path().is_dir() && prune(&entry.path()) {
                continue;
            }
            empty = false;
        }
        empty && fs::remove_dir(path).is_ok()
    }
    prune(&old);
    Ok(moved)
}

/// A batch file name: plain, `.yaml`, nothing that could leave the folder or be a temporary file.
fn is_valid_batch_name(name: &str) -> bool {
    name.len() <= 120
        && name.ends_with(".yaml")
        && !name.starts_with('.')
        && name.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
}

/// The file a relative name stands for. Only the known files and the batches are allowed.
fn path_of(root: &Path, rel: &str) -> Result<PathBuf, AppError> {
    let base = dir(root);
    let bad = || AppError::new("invalid-name", format!("Invalid exchange file name: {rel}"));
    match rel {
        LOCK | ACK | DECISIONS => Ok(base.join(rel)),
        _ => {
            let (folder, name) = rel.split_once('/').ok_or_else(bad)?;
            if (folder == PROPOSALS || folder == ARCHIVE) && is_valid_batch_name(name) {
                Ok(base.join(folder).join(name))
            } else {
                Err(bad())
            }
        }
    }
}

fn read(path: &Path) -> Option<String> {
    let text = fs::read_to_string(path).ok()?;
    Some(text.strip_prefix('\u{feff}').map(str::to_owned).unwrap_or(text))
}

pub fn read_all(root: &Path) -> Exchange {
    let base = dir(root);
    let mut proposals: Vec<NamedText> = fs::read_dir(base.join(PROPOSALS))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().into_owned();
            if !is_valid_batch_name(&name) {
                return None;
            }
            read(&entry.path()).map(|text| NamedText { name, text })
        })
        .collect();
    proposals.sort_by(|a, b| a.name.cmp(&b.name));
    Exchange { lock: read(&base.join(LOCK)), ack: read(&base.join(ACK)), decisions: read(&base.join(DECISIONS)), proposals }
}

/// Writes a file without ever leaving a half-written one: the text goes to a hidden temporary
/// file in the same folder, which then replaces the original.
pub fn write(root: &Path, rel: &str, text: &str) -> Result<(), AppError> {
    let path = path_of(root, rel)?;
    let folder = path.parent().expect("a file in the exchange folder has a parent");
    fs::create_dir_all(folder)?;
    let tmp = folder.join(format!(".{}.tmp", path.file_name().unwrap().to_string_lossy()));
    {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(text.as_bytes())?;
        file.sync_all()?;
    }
    if let Err(e) = fs::rename(&tmp, &path) {
        let _ = fs::remove_file(&tmp);
        return Err(e.into());
    }
    Ok(())
}

/// Removes a file; one that is already gone is fine.
pub fn delete(root: &Path, rel: &str) -> Result<(), AppError> {
    match fs::remove_file(path_of(root, rel)?) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.into()),
        _ => Ok(()),
    }
}

/// The date a lock expires at (its `expires:` line), when the text of the lock has one that can be read.
fn lock_expiry(text: &str) -> Option<chrono::DateTime<chrono::FixedOffset>> {
    let line = text.lines().find_map(|l| l.trim().strip_prefix("expires:"))?;
    let value = line.split('#').next()?.trim().trim_matches(|c| c == '"' || c == '\'');
    chrono::DateTime::parse_from_rfc3339(value).ok()
}

/// Removes the lock if it has run out (its `expires` is not after `now`): an application that is open is the one place
/// that can always delete the file, while Claude, with only a tool to write files, may not be able to lift its own lock.
/// A lock that is still held, or that cannot be read, is left alone. Says whether a file was removed.
pub fn sweep_lock(root: &Path, now: chrono::DateTime<chrono::Utc>) -> Result<bool, AppError> {
    let path = path_of(root, LOCK)?;
    let Some(text) = read(&path) else { return Ok(false) };
    match lock_expiry(&text) {
        Some(expires) if expires.with_timezone(&chrono::Utc) <= now => {
            delete(root, LOCK)?;
            Ok(true)
        }
        _ => Ok(false),
    }
}

/// Moves a fully treated batch from `proposals/` to `archive/`.
pub fn archive(root: &Path, name: &str) -> Result<(), AppError> {
    let from = path_of(root, &format!("{PROPOSALS}/{name}"))?;
    let to = path_of(root, &format!("{ARCHIVE}/{name}"))?;
    if !from.exists() {
        return Ok(());
    }
    fs::create_dir_all(to.parent().unwrap())?;
    if to.exists() {
        fs::remove_file(&to)?; // the same batch archived twice: the newer copy wins
    }
    fs::rename(&from, &to)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn the_folder_of_an_older_project_is_renamed_and_what_is_only_in_the_old_one_is_moved_over() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        // no old folder: nothing to do
        assert!(!migrate_legacy(root).unwrap());
        // an old folder alone: renamed
        let old = root.join("resources/ai");
        fs::create_dir_all(old.join("proposals")).unwrap();
        fs::write(old.join("proposals/a.yaml"), "un").unwrap();
        fs::write(old.join("lock.yaml"), "verrou").unwrap();
        assert!(migrate_legacy(root).unwrap());
        assert!(!old.exists());
        assert_eq!(read_all(root).lock.as_deref(), Some("verrou"));
        assert_eq!(read_all(root).proposals.len(), 1);
        // both: the new one wins, the rest of the old one is moved
        fs::create_dir_all(old.join("proposals")).unwrap();
        fs::write(old.join("proposals/a.yaml"), "ancien").unwrap();
        fs::write(old.join("proposals/b.yaml"), "deux").unwrap();
        assert!(migrate_legacy(root).unwrap());
        assert!(!old.exists() || fs::read_dir(&old).unwrap().next().is_some()); // (a.yaml of the old one stays where it is, so it stays)
        let names: Vec<String> = read_all(root).proposals.into_iter().map(|p| p.name).collect();
        assert_eq!(names, ["a.yaml", "b.yaml"]);
        assert_eq!(read_all(root).proposals[0].text, "un");
    }

    #[test]
    fn nothing_in_the_folder_is_an_empty_exchange() {
        let dir = tempdir().unwrap();
        assert_eq!(read_all(dir.path()), Exchange::default());
    }

    #[test]
    fn what_is_written_is_read_back_and_batches_come_oldest_first() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        write(root, "proposals/2026-10-03-1500-b2.yaml", "deux").unwrap();
        write(root, "proposals/2026-10-03-1402-a1.yaml", "un").unwrap();
        write(root, "lock.yaml", "verrou").unwrap();
        write(root, "lock-ack.yaml", "accusé").unwrap();
        write(root, "decisions.yaml", "décisions").unwrap();

        let all = read_all(root);
        assert_eq!(all.lock.as_deref(), Some("verrou"));
        assert_eq!(all.ack.as_deref(), Some("accusé"));
        assert_eq!(all.decisions.as_deref(), Some("décisions"));
        assert_eq!(all.proposals.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["2026-10-03-1402-a1.yaml", "2026-10-03-1500-b2.yaml"]);
        assert_eq!(all.proposals[0].text, "un");
    }

    #[test]
    fn a_temporary_or_foreign_file_is_not_a_batch() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        write(root, "proposals/a.yaml", "ok").unwrap();
        let folder = root.join("resources/revisions/proposals");
        fs::write(folder.join(".b.yaml.tmp"), "à moitié écrit").unwrap();
        fs::write(folder.join("notes.txt"), "autre chose").unwrap();
        assert_eq!(read_all(root).proposals.len(), 1);
        assert!(!folder.join(".a.yaml.tmp").exists(), "no temporary file is left behind");
    }

    #[test]
    fn a_byte_order_mark_is_dropped() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("resources/revisions")).unwrap();
        fs::write(root.join("resources/revisions/lock.yaml"), "\u{feff}version: 1").unwrap();
        assert_eq!(read_all(root).lock.as_deref(), Some("version: 1"));
    }

    #[test]
    fn names_that_could_leave_the_folder_are_refused() {
        let dir = tempdir().unwrap();
        for bad in ["../x.yaml", "proposals/../x.yaml", "proposals/a/b.yaml", "proposals/.a.yaml", "proposals/a.txt", "other/a.yaml", "a.yaml", "proposals\\a.yaml", "proposals/é.yaml"] {
            assert!(write(dir.path(), bad, "x").is_err(), "{bad} should be refused");
        }
    }

    #[test]
    fn deleting_a_file_that_is_gone_is_fine() {
        let dir = tempdir().unwrap();
        write(dir.path(), "lock.yaml", "x").unwrap();
        delete(dir.path(), "lock.yaml").unwrap();
        delete(dir.path(), "lock.yaml").unwrap();
        assert_eq!(read_all(dir.path()).lock, None);
    }

    #[test]
    fn a_lock_that_has_run_out_is_removed_and_one_that_is_held_is_not() {
        use chrono::{TimeZone, Utc};
        let now = Utc.with_ymd_and_hms(2026, 10, 10, 8, 50, 0).unwrap(); // 10:50 in Paris
        let lock = |expires: &str| format!("version: 1\nsession: a1f3\nby: Claude\ntask: x\nstarted: 2026-10-10T10:40:00+02:00\nexpires: {expires}\n");
        for (expires, removed) in [
            ("2026-10-10T10:41:45+02:00", true),
            ("\"2026-10-10T10:50:00+02:00\"", true), // (exactly now: it has run out)
            ("2026-10-10T08:49:59Z", true),
            ("2026-10-10T10:50:01+02:00", false),
            ("2026-10-10T08:51:00Z # in a minute", false),
            ("not a date", false),
        ] {
            let dir = tempdir().unwrap();
            write(dir.path(), "lock.yaml", &lock(expires)).unwrap();
            assert_eq!(sweep_lock(dir.path(), now).unwrap(), removed, "{expires}");
            assert_eq!(read_all(dir.path()).lock.is_none(), removed, "{expires}");
        }
        // no lock: nothing to do
        assert!(!sweep_lock(tempdir().unwrap().path(), now).unwrap());
    }

    #[test]
    fn a_treated_batch_moves_to_the_archive() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        write(root, "proposals/a.yaml", "un").unwrap();
        archive(root, "a.yaml").unwrap();
        assert!(read_all(root).proposals.is_empty());
        assert_eq!(fs::read_to_string(root.join("resources/revisions/archive/a.yaml")).unwrap(), "un");
        archive(root, "a.yaml").unwrap(); // already gone: nothing to do
    }
}
