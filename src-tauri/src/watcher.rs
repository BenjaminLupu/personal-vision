//! Watches the project folder for changes made outside the application
//! (another device through the sync service, another program). Events are
//! debounced: a save or a sync burst touches a file several times in a row.

use notify::{recommended_watcher, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

const DEBOUNCE: Duration = Duration::from_millis(300);

/// Project-relative path (with `/`) if the change concerns something the
/// application reads: a chapter at the root, the project's styles or its settings, the exchange files with Claude.
fn relevant(root: &Path, path: &Path) -> Option<String> {
    let rel = path.strip_prefix(root).ok()?;
    let parts: Vec<_> = rel.components().map(|c| c.as_os_str().to_string_lossy().into_owned()).collect();
    match parts.as_slice() {
        [name] if crate::project::is_valid_chapter_name(name) && !name.starts_with('~') => Some(name.clone()),
        [dir, file] if dir == "resources" && (file == "styles.yaml" || file == "project.yaml") => Some(format!("resources/{file}")),
        // what Claude and the application exchange (see exchange.rs); temporary files are not reported
        [dir, folder, file] if dir == "resources" && folder == "revisions" && matches!(file.as_str(), "lock.yaml" | "lock-ack.yaml" | "decisions.yaml") => {
            Some(format!("resources/revisions/{file}"))
        }
        [dir, folder, sub, file] if dir == "resources" && folder == "revisions" && sub == "proposals" && file.ends_with(".yaml") && !file.starts_with('.') => {
            Some(format!("resources/revisions/proposals/{file}"))
        }
        _ => None,
    }
}

/// Starts watching `root`. `on_change` receives the sorted, de-duplicated list
/// of relevant relative paths after each quiet period. The returned watcher
/// stops everything when dropped.
pub fn start(root: PathBuf, on_change: impl Fn(Vec<String>) + Send + 'static) -> notify::Result<RecommendedWatcher> {
    let (tx, rx) = mpsc::channel::<PathBuf>();
    let mut watcher = recommended_watcher(move |res: notify::Result<notify::Event>| {
        if let Ok(event) = res {
            if matches!(event.kind, EventKind::Create(_) | EventKind::Modify(_) | EventKind::Remove(_)) {
                for p in event.paths {
                    let _ = tx.send(p);
                }
            }
        }
    })?;
    watcher.watch(&root, RecursiveMode::Recursive)?;

    thread::spawn(move || {
        // Ends by itself once the watcher (and with it `tx`) is dropped.
        while let Ok(first) = rx.recv() {
            let mut paths = BTreeSet::new();
            let mut batch = vec![first];
            while let Ok(more) = rx.recv_timeout(DEBOUNCE) {
                batch.push(more);
            }
            for p in batch {
                if let Some(rel) = relevant(&root, &p) {
                    paths.insert(rel);
                }
            }
            if !paths.is_empty() {
                on_change(paths.into_iter().collect());
            }
        }
    });
    Ok(watcher)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn only_chapters_at_the_root_and_the_styles_file_are_relevant() {
        let root = Path::new("/p");
        assert_eq!(relevant(root, Path::new("/p/01-a.md")).as_deref(), Some("01-a.md"));
        assert_eq!(relevant(root, Path::new("/p/resources/styles.yaml")).as_deref(), Some("resources/styles.yaml"));
        assert_eq!(relevant(root, Path::new("/p/resources/snapshots/x.md")), None);
        assert_eq!(relevant(root, Path::new("/p/.01-a.md.tmp")), None);
        assert_eq!(relevant(root, Path::new("/p/~$01-a.md")), None);
        assert_eq!(relevant(root, Path::new("/p/notes.txt")), None);
        assert_eq!(relevant(root, Path::new("/p/resources/revisions/lock.yaml")).as_deref(), Some("resources/revisions/lock.yaml"));
        assert_eq!(relevant(root, Path::new("/p/resources/revisions/proposals/a.yaml")).as_deref(), Some("resources/revisions/proposals/a.yaml"));
        assert_eq!(relevant(root, Path::new("/p/resources/revisions/proposals/.a.yaml.tmp")), None);
        assert_eq!(relevant(root, Path::new("/p/resources/revisions/archive/a.yaml")), None);
        assert_eq!(relevant(root, Path::new("/elsewhere/01-a.md")), None);
    }

    #[test]
    fn external_edits_are_reported_once_after_a_quiet_period() {
        let dir = tempdir().unwrap();
        let root = fs::canonicalize(dir.path()).unwrap();
        let (tx, rx) = mpsc::channel();
        let _watcher = start(root.clone(), move |paths| {
            let _ = tx.send(paths);
        })
        .unwrap();

        fs::write(root.join("01-a.md"), "un").unwrap();
        fs::write(root.join("01-a.md"), "deux").unwrap();
        fs::write(root.join("ignored.txt"), "x").unwrap();

        let reported = rx.recv_timeout(Duration::from_secs(5)).expect("a change should be reported");
        assert_eq!(reported, ["01-a.md"]);
        assert!(rx.recv_timeout(Duration::from_millis(800)).is_err(), "one burst, one report");
    }
}
