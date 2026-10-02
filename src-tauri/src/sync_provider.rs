//! Decoupling point for file-synchronisation services (GUIDE.md, D1 and
//! journal entry 85). The rest of the application only reads and writes plain
//! files; anything specific to one sync service lives behind this trait, as an
//! optional capability a provider may or may not offer.

use serde::Serialize;
use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum FileState {
    /// Content is on this machine.
    Local,
    /// Placeholder only: opening it would trigger a download (OneDrive
    /// "fichier en ligne uniquement").
    OnlineOnly,
}

pub trait SyncProvider: Send + Sync {
    fn name(&self) -> &'static str;

    /// Capability: online-only detection. A provider without that notion
    /// (a file is simply present or absent) reports everything as `Local`.
    fn file_state(&self, path: &Path) -> FileState;
}

/// Any folder that is not managed by a provider we know: every file is local.
pub struct PlainProvider;

impl SyncProvider for PlainProvider {
    fn name(&self) -> &'static str {
        "plain"
    }
    fn file_state(&self, _path: &Path) -> FileState {
        FileState::Local
    }
}

pub struct OneDriveProvider;

const FILE_ATTRIBUTE_OFFLINE: u32 = 0x0000_1000;
const FILE_ATTRIBUTE_RECALL_ON_OPEN: u32 = 0x0004_0000;
const FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS: u32 = 0x0040_0000;

/// Windows file attributes of a OneDrive placeholder that has not been
/// downloaded. Kept separate from the filesystem call so it is testable
/// everywhere.
pub fn attributes_mean_online_only(attributes: u32) -> bool {
    attributes & (FILE_ATTRIBUTE_OFFLINE | FILE_ATTRIBUTE_RECALL_ON_OPEN | FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS) != 0
}

impl SyncProvider for OneDriveProvider {
    fn name(&self) -> &'static str {
        "onedrive"
    }

    #[cfg(windows)]
    fn file_state(&self, path: &Path) -> FileState {
        use std::os::windows::fs::MetadataExt;
        match std::fs::symlink_metadata(path) {
            Ok(meta) if attributes_mean_online_only(meta.file_attributes()) => FileState::OnlineOnly,
            _ => FileState::Local,
        }
    }

    #[cfg(not(windows))]
    fn file_state(&self, _path: &Path) -> FileState {
        FileState::Local
    }
}

fn lowercase_dir(p: &Path) -> String {
    let mut s = p.to_string_lossy().to_lowercase().replace('/', "\\");
    if !s.ends_with('\\') {
        s.push('\\');
    }
    s
}

/// Picks the provider for a project folder: OneDrive when the folder sits
/// inside one of the OneDrive roots Windows exposes through the environment,
/// otherwise the plain provider.
pub fn detect(root: &Path) -> Box<dyn SyncProvider> {
    let root_s = lowercase_dir(root);
    let inside_onedrive = ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"]
        .iter()
        .filter_map(std::env::var_os)
        .any(|base| root_s.starts_with(&lowercase_dir(Path::new(&base))));
    if inside_onedrive {
        Box::new(OneDriveProvider)
    } else {
        Box::new(PlainProvider)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn placeholder_attributes_are_online_only() {
        assert!(attributes_mean_online_only(FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS | 0x20));
        assert!(attributes_mean_online_only(FILE_ATTRIBUTE_RECALL_ON_OPEN));
        assert!(attributes_mean_online_only(FILE_ATTRIBUTE_OFFLINE));
    }

    #[test]
    fn ordinary_attributes_are_local() {
        assert!(!attributes_mean_online_only(0x20)); // ARCHIVE
        assert!(!attributes_mean_online_only(0x80)); // NORMAL
        assert!(!attributes_mean_online_only(0x0008_0000)); // PINNED alone: still local
    }

    #[test]
    fn plain_provider_reports_everything_local() {
        assert_eq!(PlainProvider.file_state(Path::new("whatever.md")), FileState::Local);
    }

    #[test]
    fn detects_onedrive_roots_case_insensitively() {
        std::env::set_var("OneDrive", r"C:\Users\someone\OneDrive");
        assert_eq!(detect(Path::new(r"c:\users\someone\onedrive\Écriture\roman")).name(), "onedrive");
        assert_eq!(detect(Path::new(r"C:\Users\someone\Documents\roman")).name(), "plain");
        // a sibling folder that merely shares the prefix is not inside OneDrive
        assert_eq!(detect(Path::new(r"C:\Users\someone\OneDriveBackup\roman")).name(), "plain");
    }
}
