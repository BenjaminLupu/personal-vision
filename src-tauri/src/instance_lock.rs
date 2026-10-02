//! "Un projet = une instance", local to this machine (GUIDE.md, section D).
//! The lock file lives in the application's own data folder, never inside the
//! project (OneDrive would sync it and wrongly block other devices). The
//! operating system releases the lock when the process ends, so a crash can
//! never leave a project stuck.

use crate::error::AppError;
use std::fs::{self, File, OpenOptions, TryLockError};
use std::path::Path;

pub struct InstanceLock {
    _file: File,
}

/// FNV-1a: tiny, and unlike `DefaultHasher` its result never changes between
/// builds, so two versions of the app agree on the lock name.
fn fnv1a(s: &str) -> u64 {
    s.bytes().fold(0xcbf2_9ce4_8422_2325, |h, b| (h ^ u64::from(b)).wrapping_mul(0x0000_0100_0000_01b3))
}

pub fn acquire(lock_dir: &Path, project_root: &Path) -> Result<InstanceLock, AppError> {
    fs::create_dir_all(lock_dir)?;
    let key = fnv1a(&project_root.to_string_lossy().to_lowercase());
    let file = OpenOptions::new().create(true).write(true).truncate(false).open(lock_dir.join(format!("{key:016x}.lock")))?;
    match file.try_lock() {
        Ok(()) => Ok(InstanceLock { _file: file }),
        Err(TryLockError::WouldBlock) => {
            Err(AppError::new("locked", "Ce projet est déjà ouvert dans une autre fenêtre de PersonalVision."))
        }
        Err(TryLockError::Error(e)) => Err(e.into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn a_project_cannot_be_opened_twice_and_is_free_again_once_released() {
        let locks = tempdir().unwrap();
        let project = Path::new(r"C:\Romans\Le Grand Jeu");
        let first = acquire(locks.path(), project).unwrap();
        assert_eq!(acquire(locks.path(), project).err().unwrap().code, "locked");
        // another project is unaffected, and the path comparison ignores case
        assert!(acquire(locks.path(), Path::new(r"C:\Romans\Autre")).is_ok());
        assert_eq!(acquire(locks.path(), Path::new(r"c:\romans\le grand jeu")).err().unwrap().code, "locked");
        drop(first);
        assert!(acquire(locks.path(), project).is_ok());
    }
}
