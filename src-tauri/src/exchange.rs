//! The small files Claude and the application exchange (PROTOCOLE-IA.md), all under
//! `resources/ai/`: the lock Claude sets while it works, the application's acknowledgement,
//! the proposals Claude leaves, and the decisions of the author. Each file has one author.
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

/// What is in `resources/ai/`: raw texts, parsed and checked by the interface.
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

fn dir(root: &Path) -> PathBuf {
    root.join("resources").join("ai")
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
    let bad = || AppError::new("invalid-name", format!("Nom de fichier d'échange invalide : {rel}"));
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
        let folder = root.join("resources/ai/proposals");
        fs::write(folder.join(".b.yaml.tmp"), "à moitié écrit").unwrap();
        fs::write(folder.join("notes.txt"), "autre chose").unwrap();
        assert_eq!(read_all(root).proposals.len(), 1);
        assert!(!folder.join(".a.yaml.tmp").exists(), "no temporary file is left behind");
    }

    #[test]
    fn a_byte_order_mark_is_dropped() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("resources/ai")).unwrap();
        fs::write(root.join("resources/ai/lock.yaml"), "\u{feff}version: 1").unwrap();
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
    fn a_treated_batch_moves_to_the_archive() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        write(root, "proposals/a.yaml", "un").unwrap();
        archive(root, "a.yaml").unwrap();
        assert!(read_all(root).proposals.is_empty());
        assert_eq!(fs::read_to_string(root.join("resources/ai/archive/a.yaml")).unwrap(), "un");
        archive(root, "a.yaml").unwrap(); // already gone: nothing to do
    }
}
