mod ai;
mod error;
mod instance_lock;
mod project;
mod sync_provider;
mod watcher;

use error::AppError;
use instance_lock::InstanceLock;
use notify::RecommendedWatcher;
use project::ChapterFile;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Mutex;
use sync_provider::SyncProvider;
use tauri::ipc::Channel;
use tauri::{AppHandle, Emitter, Manager, State};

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
    /// Stops the answer being received from the AI, if there is one.
    ai_abort: Mutex<Option<futures_util::future::AbortHandle>>,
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
    AppError::new("no-project", "Aucun projet n'est ouvert.")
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
        return Err(AppError::new("not-a-folder", format!("« {} » n'est pas un dossier.", root.display())));
    }

    let mut guard = state.project.lock().unwrap();
    // Re-opening the project already open here just re-reads it.
    let already_open = guard.as_ref().is_some_and(|p| p.root == root);
    if !already_open {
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

/// Creates the first chapter of a new project in an empty folder (the interface then opens it).
#[tauri::command]
fn create_project(path: String, filename: String, text: String) -> Result<(), AppError> {
    project::create_project(std::path::Path::new(&path), &filename, &text)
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

#[tauri::command]
fn ai_has_key() -> bool {
    ai::has_key()
}

#[tauri::command]
fn ai_set_key(key: String) -> Result<(), AppError> {
    ai::set_key(&key)
}

#[tauri::command]
fn ai_delete_key() -> Result<(), AppError> {
    ai::delete_key()
}

#[tauri::command]
async fn ai_list_models() -> Result<Vec<ai::ModelInfo>, AppError> {
    ai::list_models().await
}

#[tauri::command]
async fn ai_count_tokens(model: String, system: String, messages: Vec<ai::Message>) -> Result<u64, AppError> {
    ai::count_tokens(model, system, messages).await
}

/// Sends a conversation to the AI; the answer comes back piece by piece through `on_event`.
#[tauri::command]
async fn ai_chat(req: ai::ChatRequest, on_event: Channel<ai::ChatEvent>, state: State<'_, AppState>) -> Result<(), AppError> {
    let (handle, registration) = futures_util::future::AbortHandle::new_pair();
    *state.ai_abort.lock().unwrap() = Some(handle);
    let outcome = futures_util::future::Abortable::new(ai::chat(req, on_event.clone()), registration).await;
    *state.ai_abort.lock().unwrap() = None;
    match outcome {
        Ok(result) => result,
        Err(_) => {
            let _ = on_event.send(ai::ChatEvent::Done { stop: "cancelled".into() });
            Ok(())
        }
    }
}

#[tauri::command]
fn ai_cancel(state: State<AppState>) {
    if let Some(handle) = state.ai_abort.lock().unwrap().take() {
        handle.abort();
    }
}

#[tauri::command]
fn close_project(state: State<AppState>) {
    *state.project.lock().unwrap() = None;
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![startup_project, open_project, read_chapter, write_chapter, create_project, write_project_meta, apply_changes, close_project, ai_has_key, ai_set_key, ai_delete_key, ai_list_models, ai_count_tokens, ai_chat, ai_cancel])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
