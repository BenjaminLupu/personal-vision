//! The skill that teaches Claude to work on a PersonalVision project (see PROTOCOLE-IA.md). Its files
//! live in `src-tauri/skill/personalvision/` and are built into the application, which hands them over
//! as a zip to import in Claude Desktop (Customize › Skills).

use crate::error::AppError;
use std::fs;
use std::io::{Cursor, Write};
use std::path::Path;
use zip::write::SimpleFileOptions;

/// Folder name inside the zip; it is also the skill's name.
const FOLDER: &str = "personalvision";

const FILES: [(&str, &str); 2] = [
    ("SKILL.md", include_str!("../skill/personalvision/SKILL.md")),
    ("FORMATS.md", include_str!("../skill/personalvision/FORMATS.md")),
];

fn zip_bytes() -> Result<Vec<u8>, zip::result::ZipError> {
    let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    for (name, text) in FILES {
        // forward slashes, as the zip format wants (Claude unzips it on another system)
        zip.start_file(format!("{FOLDER}/{name}"), options)?;
        // the files may have been checked out with Windows line endings (Git's autocrlf): the skill always goes out with plain ones
        zip.write_all(text.replace("\r\n", "\n").as_bytes())?;
    }
    Ok(zip.finish()?.into_inner())
}

/// Writes the zip at `path`, replacing a file that is already there.
pub fn write_zip(path: &Path) -> Result<(), AppError> {
    let bytes = zip_bytes().map_err(|e| AppError::new("io", e.to_string()))?;
    fs::write(path, bytes)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;
    use tempfile::tempdir;

    #[test]
    fn the_zip_holds_the_skill_in_a_folder_named_after_it() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("personalvision-skill.zip");
        write_zip(&path).unwrap();

        let mut zip = zip::ZipArchive::new(fs::File::open(&path).unwrap()).unwrap();
        let mut names: Vec<_> = zip.file_names().map(str::to_owned).collect();
        names.sort();
        assert_eq!(names, ["personalvision/FORMATS.md", "personalvision/SKILL.md"]);

        let mut skill = String::new();
        zip.by_name("personalvision/SKILL.md").unwrap().read_to_string(&mut skill).unwrap();
        assert!(skill.starts_with("---\nname: personalvision\n"), "Claude reads the name from the first lines");
        assert!(!skill.contains('\r'), "the skill goes out with plain line endings, whatever the checkout");
    }

    #[test]
    fn the_skill_teaches_that_comments_are_added_through_the_batch_and_the_file_never_written() {
        let (skill, formats) = (FILES[0].1, FILES[1].1);
        assert!(skill.contains("## The comments"));
        assert!(skill.contains("## Doubts and repetitions (comments)"));
        assert!(skill.contains("Never write in `resources/comments.yaml`"));
        assert!(skill.contains("never answer, change, close or delete a comment"));
        assert!(skill.contains("nothing in `resources/comments.yaml`"));
        assert!(skill.contains("## The lock covers the whole request"));
        assert!(formats.contains("## Comments (doubts and repetitions)"));
        assert!(formats.contains("## comments.yaml (read only)"));
    }

    #[test]
    fn the_skill_name_is_valid_for_claude() {
        // lowercase letters, digits and hyphens only, and not the reserved words
        assert!(FOLDER.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-'));
        assert!(!FOLDER.contains("claude") && !FOLDER.contains("anthropic"));
    }

    #[test]
    fn the_header_is_valid_yaml_and_the_description_fits_the_limit() {
        // Claude Desktop reads the header with a YAML reader, and takes 200 characters of description at most
        let text = FILES[0].1.replace('\r', "");
        let header = text.strip_prefix("---\n").and_then(|t| t.split_once("\n---\n")).unwrap().0;
        let header: serde_yaml::Value = serde_yaml::from_str(header).expect("the header of the skill is YAML");
        assert_eq!(header.get("name").and_then(serde_yaml::Value::as_str), Some(FOLDER));
        let description = header.get("description").and_then(serde_yaml::Value::as_str).unwrap();
        assert!(description.chars().count() <= 200, "{} characters", description.chars().count());
        assert!(!description.contains(['<', '>']));
    }
}
