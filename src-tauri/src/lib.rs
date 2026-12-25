mod cli;
mod dictionary;
mod docx;
mod error;
mod exchange;
mod import;
mod instance_lock;
mod project;
mod skill;
mod sync_provider;
mod template;
mod watcher;

use error::AppError;
use instance_lock::InstanceLock;
use notify::RecommendedWatcher;
use project::ChapterFile;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Mutex;
use sync_provider::SyncProvider;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;

/// The project currently open in this window. Dropping it releases the
/// instance lock and stops the file watcher.
struct OpenProject {
    root: PathBuf,
    provider: Box<dyn SyncProvider>,
    _lock: InstanceLock,
    _watcher: Option<RecommendedWatcher>,
}

#[derive(Default)]
struct AppState {
    project: Mutex<Option<OpenProject>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ProjectInfo {
    path: String,
    name: String,
    provider: &'static str,
    chapters: Vec<ChapterFile>,
    /// Raw `resources/styles.yaml`, if the project has one.
    styles: Option<String>,
    /// Raw `resources/project.yaml` (the project's title), if the project has one.
    meta: Option<String>,
}

fn no_project() -> AppError {
    AppError::new("no-project", "No project is open.")
}

/// Folder passed on the command line (`personal-vision.exe <folder>`), if any.
#[tauri::command]
fn startup_project() -> Option<String> {
    std::env::args().skip(1).find(|a| !a.starts_with('-') && std::path::Path::new(a).is_dir())
}

#[tauri::command]
fn open_project(path: String, app: AppHandle, state: State<AppState>) -> Result<ProjectInfo, AppError> {
    let root = project::clean_path(std::fs::canonicalize(&path)?);
    if !root.is_dir() {
        return Err(AppError::new("not-a-folder", format!("“{}” is not a folder.", root.display())));
    }

    let mut guard = state.project.lock().unwrap();
    // Re-opening the project already open here just re-reads it.
    let already_open = guard.as_ref().is_some_and(|p| p.root == root);
    if !already_open {
        let _ = exchange::migrate_legacy(&root); // (a project made before the folder of the exchange was renamed)
        let lock_dir = app
            .path()
            .app_local_data_dir()
            .map_err(|e| AppError::new("io", e.to_string()))?
            .join("locks");
        let lock = instance_lock::acquire(&lock_dir, &root)?;
        let events = app.clone();
        let watcher = watcher::start(root.clone(), move |paths| {
            let _ = events.emit("project-changed", paths);
        })
        .map_err(|e| eprintln!("file watcher unavailable: {e}"))
        .ok();
        // Replacing the previous project drops it, releasing its lock and watcher.
        *guard = Some(OpenProject { provider: sync_provider::detect(&root), root: root.clone(), _lock: lock, _watcher: watcher });
    }

    let open = guard.as_ref().unwrap();
    Ok(ProjectInfo {
        path: root.to_string_lossy().into_owned(),
        name: root.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
        provider: open.provider.name(),
        chapters: project::list_chapters(&root, open.provider.as_ref())?,
        styles: project::read_styles(&root),
        meta: project::read_meta(&root),
    })
}

#[tauri::command]
fn read_chapter(filename: String, force: Option<bool>, state: State<AppState>) -> Result<String, AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    project::read_chapter(&open.root, open.provider.as_ref(), &filename, force.unwrap_or(false))
}

#[tauri::command]
fn write_chapter(filename: String, text: String, state: State<AppState>) -> Result<(), AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    project::write_chapter(&open.root, &filename, &text)
}

/// Reads a Word document (B28): its paragraphs, their styles and their text; the interface works out the rest.
#[tauri::command]
async fn import_docx(path: String) -> Result<import::DocxModel, AppError> {
    import::read_docx(std::path::Path::new(&path))
}

/// Reads a Word document with its tracked changes (review mode): who inserted or deleted what, and when.
#[tauri::command]
async fn import_docx_revisions(path: String) -> Result<import::DocxModel, AppError> {
    import::read_docx_revisions(std::path::Path::new(&path))
}

/// Creates the first chapter of a new project in an empty folder (the interface then opens it).
#[tauri::command]
fn create_project(path: String, filename: String, text: String, meta: Option<String>, styles: Option<String>, more: Option<Vec<ChapterOut>>, report: Option<String>) -> Result<(), AppError> {
    let root = std::path::Path::new(&path);
    project::create_project(root, &filename, &text, meta.as_deref(), styles.as_deref())?;
    // the other chapter files of a project made from a Word document (B28)
    for chapter in more.unwrap_or_default() {
        project::write_chapter(root, &chapter.filename, &chapter.text)?;
    }
    if let Some(report) = report {
        project::write_resource(root, "import.md", &report)?; // what the import did (B31)
    }
    Ok(())
}

/// A chapter file to write when a project is created.
#[derive(serde::Deserialize)]
struct ChapterOut {
    filename: String,
    text: String,
}

#[tauri::command]
fn write_project_meta(text: String, state: State<AppState>) -> Result<(), AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    project::write_meta(&open.root, &text)
}

#[tauri::command]
fn apply_changes(changes: project::Changes, state: State<AppState>) -> Result<(), AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    project::apply_changes(&open.root, &changes)
}

/// Everything in `resources/revisions/` (PROTOCOLE-IA.md): the lock, its acknowledgement, the proposals, the decisions.
#[tauri::command]
fn read_exchange(state: State<AppState>) -> Result<exchange::Exchange, AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    Ok(exchange::read_all(&open.root))
}

#[tauri::command]
fn write_exchange(name: String, text: String, state: State<AppState>) -> Result<(), AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    exchange::write(&open.root, &name, &text)
}

/// Makes the chapters read-only while Claude holds its lock, and writable again afterwards (see `project::set_chapters_readonly`).
#[tauri::command]
fn set_chapters_readonly(names: Vec<String>, readonly: bool, state: State<AppState>) -> Result<usize, AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    project::set_chapters_readonly(&open.root, &names, readonly)
}

#[tauri::command]
fn delete_exchange(name: String, state: State<AppState>) -> Result<(), AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    exchange::delete(&open.root, &name)
}

/// Removes the lock of Claude when it has run out (it is ignored anyway): Claude may have no way to delete it.
#[tauri::command]
fn sweep_lock(state: State<AppState>) -> Result<bool, AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    exchange::sweep_lock(&open.root, chrono::Utc::now())
}

#[tauri::command]
fn archive_batch(name: String, state: State<AppState>) -> Result<(), AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    exchange::archive(&open.root, &name)
}

/// Writes the novel as a `.docx` at `path` (what goes in it is worked out by the interface). When the export asks for the
/// styles of the template of the project, they are those of its copy in `resources/`.
#[tauri::command]
fn export_docx(path: String, export: docx::Export, state: State<AppState>) -> Result<(), AppError> {
    let template = if export.template.is_some() {
        let guard = state.project.lock().unwrap();
        let open = guard.as_ref().ok_or_else(no_project)?;
        template::load(&open.root)?
    } else {
        None
    };
    docx::write(std::path::Path::new(&path), &export, template.as_ref())
}

/// Where the dialog of the Word export opens: the file `name` in the folder `exports/` of the project (made if it is not there).
#[tauri::command]
fn export_default_path(name: String, state: State<AppState>) -> Result<String, AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    Ok(project::export_default_path(&open.root, &name)?.to_string_lossy().into_owned())
}

/// What the interface needs to know of the Word template of the project (null: there is none): the file's styles and the
/// text of the file that says which style is used for each role of the novel.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TemplateInfo {
    styles: Vec<template::TemplateStyle>,
    /// The text of `resources/export-styles.yaml`, when there is one.
    roles: Option<String>,
}

fn template_info(root: &std::path::Path) -> Result<Option<TemplateInfo>, AppError> {
    Ok(template::load(root)?.map(|t| TemplateInfo { styles: t.styles, roles: project::read_resource(root, "export-styles.yaml") }))
}

#[tauri::command]
fn export_template(state: State<AppState>) -> Result<Option<TemplateInfo>, AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    template_info(&open.root)
}

/// The comments of the project (BACKLOG.md, B32): the text of `resources/comments.yaml`, when it is there.
#[tauri::command]
fn read_comments(state: State<AppState>) -> Result<Option<String>, AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    Ok(project::read_resource(&open.root, "comments.yaml"))
}

/// The French dictionary of the Dictionary tab (it is read from the program the first time, which takes a moment: not on the main thread).
#[tauri::command]
async fn dictionary_lookup(word: String) -> Result<dictionary::Lookup, AppError> {
    tauri::async_runtime::spawn_blocking(move || dictionary::look_up(&word)).await.map_err(|e| AppError::new("dictionary", e.to_string()))?
}

/// The marker "where I am" (BACKLOG.md, B45): the text of `resources/bookmark.yaml`, when it is there.
#[tauri::command]
fn read_bookmark(state: State<AppState>) -> Result<Option<String>, AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    Ok(project::read_resource(&open.root, "bookmark.yaml"))
}

#[tauri::command]
fn write_bookmark(text: String, state: State<AppState>) -> Result<(), AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    project::write_resource(&open.root, "bookmark.yaml", &text)
}

#[tauri::command]
fn write_comments(text: String, state: State<AppState>) -> Result<(), AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    project::write_resource(&open.root, "comments.yaml", &text)
}

/// Keeps a copy of a Word document in the project as its template for the export.
#[tauri::command]
fn choose_export_template(source: String, state: State<AppState>) -> Result<Option<TemplateInfo>, AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    template::install(&open.root, std::path::Path::new(&source))?;
    template_info(&open.root)
}

/// Takes the template (and the file of its styles) out of the project.
#[tauri::command]
fn remove_export_template(state: State<AppState>) -> Result<(), AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    template::remove(&open.root)?;
    project::remove_resource(&open.root, "export-styles.yaml")
}

/// Writes the file that says which style of the template each role of the novel uses.
#[tauri::command]
fn write_export_styles(text: String, state: State<AppState>) -> Result<(), AppError> {
    let guard = state.project.lock().unwrap();
    let open = guard.as_ref().ok_or_else(no_project)?;
    project::write_resource(&open.root, "export-styles.yaml", &text)
}

/// Writes the skill for Claude Desktop (a zip to import in Claude's settings) at `path`.
#[tauri::command]
fn export_skill(path: String) -> Result<(), AppError> {
    skill::write_zip(std::path::Path::new(&path))
}

/// Shows the folder of the project that is open in the file manager (Explorer, Finder).
#[tauri::command]
fn open_project_folder(app: AppHandle, state: State<AppState>) -> Result<(), AppError> {
    let root = {
        let guard = state.project.lock().unwrap();
        guard.as_ref().ok_or_else(no_project)?.root.clone()
    };
    app.opener()
        .open_path(root.to_string_lossy(), None::<&str>)
        .map_err(|e| AppError::new("open-folder-failed", e.to_string()))
}

/// Opens a Word document with the program the system has for it (the file that an export has just written).
#[tauri::command]
fn open_document(app: AppHandle, path: String) -> Result<(), AppError> {
    if !path.to_lowercase().ends_with(".docx") {
        return Err(AppError::new("open-document-refused", "only a .docx document can be opened from here".to_string()));
    }
    app.opener().open_path(path, None::<&str>).map_err(|e| AppError::new("open-document-failed", e.to_string()))
}

#[tauri::command]
fn close_project(state: State<AppState>) {
    *state.project.lock().unwrap() = None;
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // started as `personal-vision --cli …` (by Claude, through the skill): no window, just the command
    if let Some(code) = cli::try_run() {
        std::process::exit(code);
    }
    tauri::Builder::default()
        .setup(|app| {
            // where the program is, for the skill to find it (it runs the commands of `cli.rs`)
            if let (Ok(dir), Ok(exe)) = (app.path().app_local_data_dir(), std::env::current_exe()) {
                let _ = std::fs::create_dir_all(&dir);
                let _ = std::fs::write(dir.join("cli.txt"), exe.to_string_lossy().as_bytes());
            }
            Ok(())
        })
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![startup_project, open_project, read_chapter, write_chapter, create_project, write_project_meta, apply_changes, read_exchange, write_exchange, delete_exchange, sweep_lock, set_chapters_readonly, export_template, read_comments, write_comments, read_bookmark, write_bookmark, dictionary_lookup, choose_export_template, remove_export_template, write_export_styles, archive_batch, export_skill, export_docx, export_default_path, import_docx, import_docx_revisions, open_project_folder, open_document, close_project])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
