//! Reading and writing a project folder: one `.md` file per chapter at the
//! root, everything else under `resources/` (GUIDE.md, section 4).

use crate::error::AppError;
use crate::sync_provider::{FileState, SyncProvider};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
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
        return Err(AppError::new("online-only", format!("“{name}” is only available online.")));
    }
    let bytes = fs::read(&path)?;
    let text = String::from_utf8(bytes)
        .map_err(|_| AppError::new("not-utf8", format!("“{name}” is not a UTF-8 file.")))?;
    Ok(text.strip_prefix('\u{feff}').map(str::to_owned).unwrap_or(text))
}

/// Makes a file writable again when it is read-only (the application made its chapters read-only while Claude held its
/// lock): the application is the one that is always allowed to write them, and a rename over a read-only file is refused.
fn make_writable(path: &Path) {
    if let Ok(meta) = fs::metadata(path) {
        let mut permissions = meta.permissions();
        if permissions.readonly() {
            #[allow(clippy::permissions_set_readonly_false)]
            permissions.set_readonly(false);
            let _ = fs::set_permissions(path, permissions);
        }
    }
}

/// Makes chapter files read-only, or writable again. While Claude holds its lock the text is not to be changed behind the
/// proposals: a write by anything else is then refused by the system, and Claude sees it at once. Names that are not
/// chapters are refused; a file that is not there is passed over. Says how many files were changed.
pub fn set_chapters_readonly(root: &Path, names: &[String], readonly: bool) -> Result<usize, AppError> {
    let mut changed = 0;
    for name in names {
        let path = chapter_path(root, name)?;
        let Ok(meta) = fs::metadata(&path) else { continue };
        let mut permissions = meta.permissions();
        if permissions.readonly() == readonly {
            continue;
        }
        #[allow(clippy::permissions_set_readonly_false)]
        permissions.set_readonly(readonly);
        if fs::set_permissions(&path, permissions).is_ok() {
            changed += 1;
        }
    }
    Ok(changed)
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
    make_writable(&path);
    if let Err(e) = fs::rename(&tmp, &path) {
        let _ = fs::remove_file(&tmp);
        return Err(e.into());
    }
    Ok(())
}

/// A structure operation (insert, move, delete…) expressed as the files to write.
/// The interface works out the new files and their contents; this applies them.
#[derive(Debug, Deserialize, Default)]
pub struct Changes {
    /// Chapters to write, under their final names (renumbered, renamed, new).
    #[serde(default)]
    pub write: Vec<FileWrite>,
    /// Old chapter files that no longer exist under that name.
    #[serde(default)]
    pub remove: Vec<String>,
    /// Text cut out of the project (a deleted scene or chapter), kept in
    /// `resources/little-darlings/` (GUIDE.md, B5).
    #[serde(default)]
    pub archive: Vec<Archive>,
}

#[derive(Debug, Deserialize)]
pub struct FileWrite {
    pub filename: String,
    pub text: String,
}

#[derive(Debug, Deserialize)]
pub struct Archive {
    pub name: String,
    pub text: String,
}

fn is_valid_archive_name(name: &str) -> bool {
    name.len() <= 200 && !name.starts_with('.') && !name.contains(['/', '\\', '\0', ':', '*', '?', '"', '<', '>', '|']) && name.to_lowercase().ends_with(".md")
}

/// `name.md` → `name (2).md`, `name (3).md`… until it is free.
fn free_name(dir: &Path, name: &str) -> PathBuf {
    let first = dir.join(name);
    if !first.exists() {
        return first;
    }
    let stem = name.strip_suffix(".md").unwrap_or(name);
    (2..).map(|n| dir.join(format!("{stem} ({n}).md"))).find(|p| !p.exists()).expect("an unused name exists")
}

/// Applies a structure operation. Every new text is first written to a hidden
/// temporary file, and nothing existing is touched until all of them are on
/// disk: a failure while writing leaves the project as it was. Only then are
/// the old files removed and the temporary files renamed to their final names
/// (which may be the old names of other chapters, hence that order).
pub fn apply_changes(root: &Path, changes: &Changes) -> Result<(), AppError> {
    for w in &changes.write {
        chapter_path(root, &w.filename)?;
    }
    for r in &changes.remove {
        chapter_path(root, r)?;
    }
    for a in &changes.archive {
        if !is_valid_archive_name(&a.name) {
            return Err(AppError::new("invalid-name", format!("Nom de fichier invalide : {}", a.name)));
        }
    }

    if !changes.archive.is_empty() {
        let dir = root.join("resources").join("little-darlings");
        fs::create_dir_all(&dir)?;
        for a in &changes.archive {
            fs::write(free_name(&dir, &a.name), a.text.as_bytes())?;
        }
    }

    let mut temps: Vec<(PathBuf, PathBuf)> = Vec::new();
    for (i, w) in changes.write.iter().enumerate() {
        let tmp = root.join(format!(".{i}.pvtmp"));
        let written = fs::File::create(&tmp).and_then(|mut f| {
            f.write_all(w.text.as_bytes())?;
            f.sync_all()
        });
        if let Err(e) = written {
            let _ = fs::remove_file(&tmp);
            for (t, _) in &temps {
                let _ = fs::remove_file(t);
            }
            return Err(e.into());
        }
        temps.push((tmp, root.join(&w.filename)));
    }

    // renaming over an existing file replaces it, so chapters can swap names
    let mut first_error = None;
    for (tmp, target) in temps {
        make_writable(&target);
        if let Err(e) = fs::rename(&tmp, &target) {
            let _ = fs::remove_file(&tmp);
            first_error.get_or_insert(e);
        }
    }
    if let Some(e) = first_error {
        return Err(e.into()); // the old files are still there: nothing is lost
    }

    let targets: HashSet<&str> = changes.write.iter().map(|w| w.filename.as_str()).collect();
    for r in changes.remove.iter().filter(|r| !targets.contains(r.as_str())) {
        make_writable(&root.join(r));
        match fs::remove_file(root.join(r)) {
            Ok(()) => {}
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(e.into()),
        }
    }
    Ok(())
}

/// Creates a project in an empty folder: its first chapter file, written the same
/// careful way as any other. A folder that already holds anything is refused, so a
/// new project can never be mixed with other files.
/// `meta` and `styles` are the contents of `resources/project.yaml` and `resources/styles.yaml` when the project has
/// to start with them (an English project: its language and the words of its headings).
pub fn create_project(root: &Path, filename: &str, text: &str, meta: Option<&str>, styles: Option<&str>) -> Result<(), AppError> {
    if !root.is_dir() {
        return Err(AppError::new("not-a-folder", format!("“{}” is not a folder.", root.display())));
    }
    if fs::read_dir(root)?.next().is_some() {
        return Err(AppError::new(
            "not-empty",
            "This folder is not empty: choose an empty folder (the box lets you create one), or use “Open” for an existing project.",
        ));
    }
    write_chapter(root, filename, text)?;
    if let Some(meta) = meta {
        write_meta(root, meta)?;
    }
    if let Some(styles) = styles {
        write_resource(root, "styles.yaml", styles)?;
    }
    Ok(())
}

/// The project's own settings (its title), `resources/project.yaml`; none if the file is not there.
pub fn read_meta(root: &Path) -> Option<String> {
    fs::read_to_string(root.join("resources").join("project.yaml")).ok()
}

/// Writes `resources/project.yaml` the same careful way as a chapter.
pub fn write_meta(root: &Path, text: &str) -> Result<(), AppError> {
    write_resource(root, "project.yaml", text)
}

/// The folder where the Word exports go by default: `exports/` in the project (made when it is not there). Chapters are only
/// looked for at the root, so nothing in it is taken for text.
pub const EXPORTS_DIR: &str = "exports";

/// Where the export dialog opens: `exports/<name>` in the project, the folder being made if need be.
pub fn export_default_path(root: &Path, name: &str) -> Result<PathBuf, AppError> {
    if name.is_empty() || name.contains(['/', '\\', '\0']) || name.starts_with('.') {
        return Err(AppError::new("invalid-name", format!("Nom de fichier invalide : {name}")));
    }
    let dir = root.join(EXPORTS_DIR);
    fs::create_dir_all(&dir)?;
    Ok(dir.join(name))
}

/// Writes a file of `resources/` (a temporary file first, then a rename).
pub fn write_resource(root: &Path, name: &str, text: &str) -> Result<(), AppError> {
    let dir = root.join("resources");
    fs::create_dir_all(&dir)?;
    let tmp = dir.join(format!(".{name}.tmp"));
    {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(text.as_bytes())?;
        file.sync_all()?;
    }
    if let Err(e) = fs::rename(&tmp, dir.join(name)) {
        let _ = fs::remove_file(&tmp);
        return Err(e.into());
    }
    Ok(())
}

/// The text of a file of `resources/` (a plain name, no folder), when it is there.
pub fn read_resource(root: &Path, name: &str) -> Option<String> {
    if name.contains(['/', '\\', '\0']) || name.starts_with('.') {
        return None;
    }
    let text = fs::read_to_string(root.join("resources").join(name)).ok()?;
    Some(text.strip_prefix('\u{feff}').map(str::to_owned).unwrap_or(text))
}

/// Removes a file of `resources/`; one that is not there is fine.
pub fn remove_resource(root: &Path, name: &str) -> Result<(), AppError> {
    if name.contains(['/', '\\', '\0']) || name.starts_with('.') {
        return Err(AppError::new("invalid-name", format!("Nom de fichier invalide : {name}")));
    }
    match fs::remove_file(root.join("resources").join(name)) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.into()),
        _ => Ok(()),
    }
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

    #[test]
    fn the_export_dialog_opens_in_the_exports_folder_of_the_project() {
        let dir = tempdir().unwrap();
        let path = export_default_path(dir.path(), "Roman - 2026-12-25.docx").unwrap();
        assert_eq!(path, dir.path().join("exports").join("Roman - 2026-12-25.docx"));
        assert!(dir.path().join("exports").is_dir(), "the folder is made");
        assert!(list_chapters(dir.path(), &PlainProvider).unwrap().is_empty(), "nothing in it is taken for a chapter");
        assert!(export_default_path(dir.path(), "../x.docx").is_err());
    }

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
    fn a_renumbering_shifts_files_without_losing_any() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("01-a.md"), "A").unwrap();
        fs::write(dir.path().join("02-b.md"), "B").unwrap();
        // a chapter is inserted in second place: b moves to 03
        apply_changes(
            dir.path(),
            &Changes {
                write: vec![
                    FileWrite { filename: "02-new.md".into(), text: "N".into() },
                    FileWrite { filename: "03-b.md".into(), text: "B2".into() },
                ],
                remove: vec!["02-b.md".into()],
                archive: vec![],
            },
        )
        .unwrap();
        assert_eq!(fs::read_to_string(dir.path().join("01-a.md")).unwrap(), "A");
        assert_eq!(fs::read_to_string(dir.path().join("02-new.md")).unwrap(), "N");
        assert_eq!(fs::read_to_string(dir.path().join("03-b.md")).unwrap(), "B2");
        assert!(!dir.path().join("02-b.md").exists());
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 3, "no temporary file is left");
    }

    #[test]
    fn two_chapters_can_swap_names() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("01-a.md"), "A").unwrap();
        fs::write(dir.path().join("02-b.md"), "B").unwrap();
        apply_changes(
            dir.path(),
            &Changes {
                write: vec![
                    FileWrite { filename: "01-a.md".into(), text: "B".into() },
                    FileWrite { filename: "02-b.md".into(), text: "A".into() },
                ],
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(fs::read_to_string(dir.path().join("01-a.md")).unwrap(), "B");
        assert_eq!(fs::read_to_string(dir.path().join("02-b.md")).unwrap(), "A");
    }

    #[test]
    fn cut_out_text_goes_to_little_darlings_without_overwriting_earlier_cuts() {
        let dir = tempdir().unwrap();
        let cut = |text: &str| Changes {
            archive: vec![Archive { name: "03-10-2026 14-32 - scène - La tempête.md".into(), text: text.into() }],
            ..Default::default()
        };
        apply_changes(dir.path(), &cut("première")).unwrap();
        apply_changes(dir.path(), &cut("seconde")).unwrap();
        let folder = dir.path().join("resources").join("little-darlings");
        assert_eq!(fs::read_to_string(folder.join("03-10-2026 14-32 - scène - La tempête.md")).unwrap(), "première");
        assert_eq!(fs::read_to_string(folder.join("03-10-2026 14-32 - scène - La tempête (2).md")).unwrap(), "seconde");
    }

    #[test]
    fn bad_names_are_refused_before_anything_is_touched() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("01-a.md"), "A").unwrap();
        let bad = Changes {
            write: vec![
                FileWrite { filename: "01-a.md".into(), text: "CHANGED".into() },
                FileWrite { filename: "../evil.md".into(), text: "x".into() },
            ],
            ..Default::default()
        };
        assert_eq!(apply_changes(dir.path(), &bad).unwrap_err().code, "invalid-name");
        assert_eq!(fs::read_to_string(dir.path().join("01-a.md")).unwrap(), "A");
        let bad_archive = Changes { archive: vec![Archive { name: "../x.md".into(), text: "x".into() }], ..Default::default() };
        assert_eq!(apply_changes(dir.path(), &bad_archive).unwrap_err().code, "invalid-name");
        assert!(!dir.path().join("resources").exists());
    }

    #[test]
    fn removing_a_file_that_is_already_gone_is_not_an_error() {
        let dir = tempdir().unwrap();
        apply_changes(dir.path(), &Changes { remove: vec!["09-gone.md".into()], ..Default::default() }).unwrap();
    }

    #[test]
    fn a_project_can_start_with_its_settings_and_its_heading_words() {
        let dir = tempdir().unwrap();
        create_project(dir.path(), "01-untitled.md", "# Chapter 1 – …
", Some("language: en
"), Some("heading1:
  numbering:
    format: \"Chapter {n} – \"
")).unwrap();
        assert_eq!(read_meta(dir.path()).unwrap(), "language: en
");
        assert!(read_styles(dir.path()).unwrap().contains("Chapter {n}"));
        let resources: Vec<_> = fs::read_dir(dir.path().join("resources")).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
        assert_eq!(resources.len(), 2, "no temporary file is left: {resources:?}");
    }

    #[test]
    fn a_project_is_created_only_in_an_empty_folder() {
        let dir = tempdir().unwrap();
        create_project(dir.path(), "01-sans-titre.md", "# Chapitre 1 – …
", None, None).unwrap();
        assert_eq!(fs::read_to_string(dir.path().join("01-sans-titre.md")).unwrap(), "# Chapitre 1 – …
");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1, "no temporary file is left");
        // now it holds a file: a second project is refused and the file is untouched
        assert_eq!(create_project(dir.path(), "02-x.md", "autre", None, None).unwrap_err().code, "not-empty");
        assert_eq!(fs::read_to_string(dir.path().join("01-sans-titre.md")).unwrap(), "# Chapitre 1 – …
");
        // any file counts, even one that is not a chapter
        let other = tempdir().unwrap();
        fs::write(other.path().join("notes.txt"), "x").unwrap();
        assert_eq!(create_project(other.path(), "01-a.md", "x", None, None).unwrap_err().code, "not-empty");
        assert_eq!(create_project(&dir.path().join("missing"), "01-a.md", "x", None, None).unwrap_err().code, "not-a-folder");
        assert_eq!(create_project(tempdir().unwrap().path(), "../evil.md", "x", None, None).unwrap_err().code, "invalid-name");
    }

    #[test]
    fn the_project_settings_are_optional_and_written_without_leftovers() {
        let dir = tempdir().unwrap();
        assert_eq!(read_meta(dir.path()), None);
        write_meta(dir.path(), "title: Un titre
").unwrap();
        write_meta(dir.path(), "title: Un autre « titre »
").unwrap();
        assert_eq!(read_meta(dir.path()).as_deref(), Some("title: Un autre « titre »
"));
        assert_eq!(fs::read_dir(dir.path().join("resources")).unwrap().count(), 1, "no temporary file is left");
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

    #[test]
    fn chapters_are_made_read_only_and_writable_again_and_only_chapters() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::write(root.join("01-a.md"), "un").unwrap();
        fs::write(root.join("02-b.md"), "deux").unwrap();
        let names = vec!["01-a.md".to_string(), "02-b.md".to_string(), "03-absent.md".to_string()];
        assert_eq!(set_chapters_readonly(root, &names, true).unwrap(), 2);
        assert!(fs::metadata(root.join("01-a.md")).unwrap().permissions().readonly());
        // a write by something else is refused
        assert!(fs::write(root.join("01-a.md"), "autre").is_err());
        // the application's own write goes through
        write_chapter(root, "01-a.md", "nouveau").unwrap();
        assert_eq!(fs::read_to_string(root.join("01-a.md")).unwrap(), "nouveau");
        // already as asked: nothing to do
        assert_eq!(set_chapters_readonly(root, &names, true).unwrap(), 1);
        assert_eq!(set_chapters_readonly(root, &names, false).unwrap(), 2);
        assert!(!fs::metadata(root.join("02-b.md")).unwrap().permissions().readonly());
        // what is not a chapter name is refused
        assert!(set_chapters_readonly(root, &["../x.md".to_string()], true).is_err());
        assert!(set_chapters_readonly(root, &["notes.txt".to_string()], true).is_err());
    }

    #[test]
    fn a_structure_change_goes_through_over_read_only_chapters() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::write(root.join("01-a.md"), "un").unwrap();
        fs::write(root.join("02-b.md"), "deux").unwrap();
        let names = vec!["01-a.md".to_string(), "02-b.md".to_string()];
        set_chapters_readonly(root, &names, true).unwrap();
        let changes = Changes { write: vec![FileWrite { filename: "01-a.md".into(), text: "changé".into() }], remove: vec!["02-b.md".into()], archive: vec![] };
        apply_changes(root, &changes).unwrap();
        assert_eq!(fs::read_to_string(root.join("01-a.md")).unwrap(), "changé");
        assert!(!root.join("02-b.md").exists());
    }

    #[test]
    fn a_file_of_resources_is_read_written_and_removed_by_its_plain_name() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        assert_eq!(read_resource(root, "comments.yaml"), None);
        write_resource(root, "comments.yaml", "\u{feff}version: 1\n").unwrap();
        assert_eq!(read_resource(root, "comments.yaml").as_deref(), Some("version: 1\n")); // (the byte order mark is dropped)
        // (a name that is not a plain file of resources/ is not read, and not removed)
        assert_eq!(read_resource(root, "../project.yaml"), None);
        assert_eq!(read_resource(root, ".hidden"), None);
        assert!(remove_resource(root, "../x").is_err());
        remove_resource(root, "comments.yaml").unwrap();
        remove_resource(root, "comments.yaml").unwrap(); // (already gone: fine)
        assert_eq!(read_resource(root, "comments.yaml"), None);
    }
}
