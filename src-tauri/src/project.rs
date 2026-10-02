//! Reading and writing a project folder: one `.md` file per chapter at the
//! root, everything else under `resources/` (GUIDE.md, section 4).

use crate::error::AppError;
use crate::sync_provider::{FileState, SyncProvider};
use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct ChapterFile {
    pub filename: String,
    pub state: FileState,
}

/// A chapter name comes from the interface, so it must stay a plain file name
/// at the project root: no folders, no `..`, only `.md`.
pub fn is_valid_chapter_name(name: &str) -> bool {
    !name.is_empty()
        && name.to_lowercase().ends_with(".md")
        && !name.starts_with('.')
        && !name.contains(['/', '\\', '\0', ':'])
        && name != ".."
}

fn chapter_path(root: &Path, name: &str) -> Result<PathBuf, AppError> {
    if !is_valid_chapter_name(name) {
        return Err(AppError::new("invalid-name", format!("Nom de chapitre invalide : {name}")));
    }
    Ok(root.join(name))
}

pub fn list_chapters(root: &Path, provider: &dyn SyncProvider) -> Result<Vec<ChapterFile>, AppError> {
    let mut chapters = Vec::new();
    for entry in fs::read_dir(root)? {
        let entry = entry?;
        if !entry.file_type()?.is_file() {
            continue;
        }
        let Some(filename) = entry.file_name().to_str().map(str::to_owned) else { continue };
        // Word lock files (`~$…`) and our own temporary files start with `~` or `.`
        if filename.starts_with('~') || !is_valid_chapter_name(&filename) {
            continue;
        }
        let state = provider.file_state(&entry.path());
        chapters.push(ChapterFile { filename, state });
    }
    // Chapter order is the file-name order (no structure file in v1).
    chapters.sort_by_key(|c| c.filename.to_lowercase());
    Ok(chapters)
}

/// Reads a chapter. An online-only file is refused unless `force` is set:
/// opening it would silently download it, and the guide wants the user asked
/// first (GUIDE.md, D1).
pub fn read_chapter(root: &Path, provider: &dyn SyncProvider, name: &str, force: bool) -> Result<String, AppError> {
    let path = chapter_path(root, name)?;
    if !force && provider.file_state(&path) == FileState::OnlineOnly {
        return Err(AppError::new("online-only", format!("« {name} » n'est disponible qu'en ligne.")));
    }
    let bytes = fs::read(&path)?;
    let text = String::from_utf8(bytes)
        .map_err(|_| AppError::new("not-utf8", format!("« {name} » n'est pas un fichier UTF-8.")))?;
    Ok(text.strip_prefix('\u{feff}').map(str::to_owned).unwrap_or(text))
}

/// Writes a chapter without ever leaving a half-written file: the text goes to
/// a temporary file in the same folder, which then replaces the original.
pub fn write_chapter(root: &Path, name: &str, text: &str) -> Result<(), AppError> {
    let path = chapter_path(root, name)?;
    let tmp = root.join(format!(".{name}.tmp"));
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

pub fn read_styles(root: &Path) -> Option<String> {
    fs::read_to_string(root.join("resources").join("styles.yaml")).ok()
}

/// Windows returns `\\?\C:\…` from `canonicalize`; the interface and the user
/// expect the plain form.
pub fn clean_path(p: PathBuf) -> PathBuf {
    let s = p.to_string_lossy();
    match s.strip_prefix(r"\\?\") {
        Some(rest) if !rest.starts_with("UNC\\") => PathBuf::from(rest),
        _ => p,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sync_provider::PlainProvider;
    use tempfile::tempdir;

    struct Fake;
    impl SyncProvider for Fake {
        fn name(&self) -> &'static str {
            "fake"
        }
        fn file_state(&self, path: &Path) -> FileState {
            if path.file_name().is_some_and(|n| n == "03-cloud.md") {
                FileState::OnlineOnly
            } else {
                FileState::Local
            }
        }
    }

    #[test]
    fn lists_only_chapter_files_in_name_order() {
        let dir = tempdir().unwrap();
        for f in ["02-b.md", "01-a.md", "10-c.MD", "notes.txt", "~$01-a.md", ".02-b.md.tmp"] {
            fs::write(dir.path().join(f), "x").unwrap();
        }
        fs::create_dir(dir.path().join("resources")).unwrap();
        fs::create_dir(dir.path().join("sub.md")).unwrap();
        let names: Vec<_> = list_chapters(dir.path(), &PlainProvider).unwrap().into_iter().map(|c| c.filename).collect();
        assert_eq!(names, ["01-a.md", "02-b.md", "10-c.MD"]);
    }

    #[test]
    fn rejects_names_that_could_escape_the_project() {
        for bad in ["", "..", "../x.md", "a/b.md", r"a\b.md", ".hidden.md", "x.txt", "c:evil.md", "a\0.md"] {
            assert!(!is_valid_chapter_name(bad), "{bad:?} should be refused");
        }
        assert!(is_valid_chapter_name("01-Le départ.md"));
    }

    #[test]
    fn online_only_chapters_are_flagged_and_not_read_by_default() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("03-cloud.md"), "# Chapitre 3 – …\n").unwrap();
        let listed = list_chapters(dir.path(), &Fake).unwrap();
        assert_eq!(listed[0].state, FileState::OnlineOnly);
        let err = read_chapter(dir.path(), &Fake, "03-cloud.md", false).unwrap_err();
        assert_eq!(err.code, "online-only");
        assert_eq!(read_chapter(dir.path(), &Fake, "03-cloud.md", true).unwrap(), "# Chapitre 3 – …\n");
    }

    #[test]
    fn read_strips_a_byte_order_mark_and_refuses_non_utf8() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("a.md"), "\u{feff}# Titre\n").unwrap();
        assert_eq!(read_chapter(dir.path(), &PlainProvider, "a.md", false).unwrap(), "# Titre\n");
        fs::write(dir.path().join("b.md"), [0xff, 0xfe, 0x41]).unwrap();
        assert_eq!(read_chapter(dir.path(), &PlainProvider, "b.md", false).unwrap_err().code, "not-utf8");
        assert_eq!(read_chapter(dir.path(), &PlainProvider, "missing.md", false).unwrap_err().code, "not-found");
    }

    #[test]
    fn write_replaces_the_file_and_leaves_no_temporary_file() {
        let dir = tempdir().unwrap();
        write_chapter(dir.path(), "a.md", "premier").unwrap();
        write_chapter(dir.path(), "a.md", "second « — »").unwrap();
        assert_eq!(fs::read_to_string(dir.path().join("a.md")).unwrap(), "second « — »");
        let leftovers: Vec<_> = fs::read_dir(dir.path()).unwrap().map(|e| e.unwrap().file_name()).collect();
        assert_eq!(leftovers.len(), 1);
        assert!(write_chapter(dir.path(), "../evil.md", "x").is_err());
    }

    #[test]
    fn styles_are_optional() {
        let dir = tempdir().unwrap();
        assert_eq!(read_styles(dir.path()), None);
        fs::create_dir(dir.path().join("resources")).unwrap();
        fs::write(dir.path().join("resources").join("styles.yaml"), "heading1: {}\n").unwrap();
        assert_eq!(read_styles(dir.path()).as_deref(), Some("heading1: {}\n"));
    }

    #[test]
    fn clean_path_strips_the_verbatim_prefix_only_for_drive_paths() {
        assert_eq!(clean_path(PathBuf::from(r"\\?\C:\Users\x")), PathBuf::from(r"C:\Users\x"));
        assert_eq!(clean_path(PathBuf::from(r"\\?\UNC\srv\share")), PathBuf::from(r"\\?\UNC\srv\share"));
        assert_eq!(clean_path(PathBuf::from(r"C:\Users\x")), PathBuf::from(r"C:\Users\x"));
    }
}
