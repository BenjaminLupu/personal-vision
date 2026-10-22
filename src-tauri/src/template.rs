//! The Word template of the export (BACKLOG.md): a `.docx` that the author chooses, kept in the project
//! (`resources/export-template.docx`) so that it travels with it. Only its **styles** are used (with the numbering
//! and the theme they refer to): the export writes the novel with the styles of the template instead of Word's
//! default ones; the page, the footer and the notes are still the export's own.

use crate::error::AppError;
use crate::import::{attr, local, read_part};
use quick_xml::events::Event;
use quick_xml::Reader;
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

/// The name of the copy of the template in `resources/`.
pub const FILE: &str = "export-template.docx";

/// A style of the template, as the interface needs it to find the one of each role.
#[derive(Debug, Serialize, Clone, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TemplateStyle {
    pub id: String,
    /// The name Word keeps (`heading 1`, `Title`, or the author's own: `Chapitre`).
    pub name: String,
    /// `paragraph`, `character`, `table` or `numbering`.
    pub kind: String,
    pub based_on: Option<String>,
    /// The style numbers its paragraphs by itself (it carries a list): the number is Word's, not text.
    pub numbered: bool,
}

#[derive(Debug)]
pub struct Template {
    pub styles_xml: String,
    pub numbering_xml: Option<String>,
    pub theme: Option<Vec<u8>>,
    pub styles: Vec<TemplateStyle>,
    ids: HashSet<String>,
    /// The size of the text (in half-points) that Word gives when nothing says, and the size and the parent of each style.
    default_size: u32,
    sizes: HashMap<String, (Option<u32>, Option<String>)>,
}

impl Template {
    pub fn has(&self, id: &str) -> bool {
        self.ids.contains(id)
    }

    /// The size of the text of a style, in half-points: its own, or that of the style it is based on, or the default one.
    pub fn base_size(&self, style: &str) -> u32 {
        let mut next = Some(style.to_string());
        for _ in 0..12 {
            let Some(id) = next else { break };
            let Some((size, based_on)) = self.sizes.get(&id) else { break };
            if let Some(size) = size {
                return *size;
            }
            next = based_on.clone();
        }
        self.default_size
    }
}

/// The sizes that a `styles.xml` gives: the default one (`docDefaults`), and for each style its own and its parent.
#[allow(clippy::type_complexity)]
fn sizes_of(xml: &str) -> (u32, HashMap<String, (Option<u32>, Option<String>)>) {
    let mut reader = Reader::from_str(xml);
    let mut default = 22;
    let mut styles: HashMap<String, (Option<u32>, Option<String>)> = HashMap::new();
    let mut current: Option<String> = None;
    let (mut in_defaults, mut in_ppr) = (false, false);
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) | Ok(Event::Empty(e)) => match local(e.name()).as_str() {
                "docDefaults" => in_defaults = true,
                "style" => {
                    current = attr(&e, "styleId");
                    if let Some(id) = &current {
                        styles.insert(id.clone(), (None, None));
                    }
                }
                "pPr" => in_ppr = true,
                "basedOn" => {
                    if let Some(entry) = current.as_ref().and_then(|id| styles.get_mut(id)) {
                        entry.1 = attr(&e, "val");
                    }
                }
                "sz" if !in_ppr => {
                    let size = attr(&e, "val").and_then(|v| v.parse::<u32>().ok());
                    if in_defaults {
                        if let Some(size) = size {
                            default = size;
                        }
                    } else if let Some(entry) = current.as_ref().and_then(|id| styles.get_mut(id)) {
                        entry.0 = size;
                    }
                }
                _ => {}
            },
            Ok(Event::End(e)) => match local(e.name()).as_str() {
                "docDefaults" => in_defaults = false,
                "style" => current = None,
                "pPr" => in_ppr = false,
                _ => {}
            },
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    (default, styles)
}

pub fn path_in(root: &Path) -> PathBuf {
    root.join("resources").join(FILE)
}

/// The styles that a `styles.xml` defines.
pub fn styles_of(xml: &str) -> Vec<TemplateStyle> {
    let mut reader = Reader::from_str(xml);
    let mut out = Vec::new();
    let mut current: Option<TemplateStyle> = None;
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) | Ok(Event::Empty(e)) => match local(e.name()).as_str() {
                "style" => {
                    if let Some(done) = current.take() {
                        out.push(done);
                    }
                    current = Some(TemplateStyle {
                        id: attr(&e, "styleId").unwrap_or_default(),
                        name: String::new(),
                        kind: attr(&e, "type").unwrap_or_else(|| "paragraph".into()),
                        based_on: None,
                        numbered: false,
                    });
                }
                "name" => {
                    if let Some(s) = current.as_mut() {
                        s.name = attr(&e, "val").unwrap_or_default();
                    }
                }
                "basedOn" => {
                    if let Some(s) = current.as_mut() {
                        s.based_on = attr(&e, "val");
                    }
                }
                // (a style that has a list of its own: `numPr` with a `numId` that is not 0)
                "numId" => {
                    if let Some(s) = current.as_mut() {
                        s.numbered = attr(&e, "val").is_some_and(|v| v != "0");
                    }
                }
                _ => {}
            },
            Ok(Event::End(e)) if local(e.name()) == "style" => {
                if let Some(done) = current.take() {
                    out.push(done);
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    if let Some(done) = current.take() {
        out.push(done);
    }
    out.into_iter().filter(|s| !s.id.is_empty()).collect()
}

/// Reads a template: its styles, its numbering and its theme.
pub fn read(path: &Path) -> Result<Template, AppError> {
    let not_docx = || AppError::new("not-docx", "This file is not a Word document (.docx). An older .doc file must be saved as .docx first.");
    let file = File::open(path)?;
    let mut zip = zip::ZipArchive::new(file).map_err(|_| not_docx())?;
    let styles_xml = read_part(&mut zip, "word/styles.xml").ok_or_else(|| AppError::new("not-template", "This Word document has no styles to use as a template."))?;
    let numbering_xml = read_part(&mut zip, "word/numbering.xml");
    let theme = zip.by_name("word/theme/theme1.xml").ok().and_then(|mut f| {
        let mut bytes = Vec::new();
        f.read_to_end(&mut bytes).ok().map(|_| bytes)
    });
    let styles = styles_of(&styles_xml);
    let ids = styles.iter().map(|s| s.id.clone()).collect();
    let (default_size, sizes) = sizes_of(&styles_xml);
    Ok(Template { styles_xml, numbering_xml, theme, styles, ids, default_size, sizes })
}

/// The template of the project, when it has one.
pub fn load(root: &Path) -> Result<Option<Template>, AppError> {
    let path = path_in(root);
    if !path.exists() {
        return Ok(None);
    }
    read(&path).map(Some)
}

/// Keeps a copy of `source` in the project as its template (the one that was there is replaced). Nothing is left half-written.
pub fn install(root: &Path, source: &Path) -> Result<Template, AppError> {
    read(source)?; // (refuses what is not a Word document with styles, before anything is written)
    let target = path_in(root);
    fs::create_dir_all(target.parent().expect("a file of resources has a parent"))?;
    let tmp = target.with_file_name(format!(".{FILE}.tmp"));
    {
        let mut from = File::open(source)?;
        let mut to = File::create(&tmp)?;
        std::io::copy(&mut from, &mut to)?;
        to.flush()?;
        to.sync_all()?;
    }
    if let Err(e) = fs::rename(&tmp, &target) {
        let _ = fs::remove_file(&tmp);
        return Err(e.into());
    }
    read(&target)
}

/// Takes the template out of the project; no template is fine.
pub fn remove(root: &Path) -> Result<(), AppError> {
    match fs::remove_file(path_in(root)) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.into()),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const STYLES: &str = r#"<?xml version="1.0"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/></w:pPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="Chapitre"><w:name w:val="Chapitre"/><w:basedOn w:val="Titre1"/><w:pPr><w:numPr><w:numId w:val="5"/></w:numPr></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Sous-titre"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:ilvl w:val="1"/></w:numPr></w:pPr></w:style>
<w:style w:type="character" w:styleId="Appel"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>
</w:styles>"#;

    #[test]
    fn the_styles_of_a_template_are_listed_with_their_names_and_whether_they_number_by_themselves() {
        let styles = styles_of(STYLES);
        let names: Vec<_> = styles.iter().map(|s| (s.id.as_str(), s.name.as_str(), s.based_on.as_deref(), s.numbered, s.kind.as_str())).collect();
        assert_eq!(
            names,
            [
                ("Normal", "Normal", None, false, "paragraph"),
                ("Titre1", "heading 1", Some("Normal"), false, "paragraph"),
                ("Chapitre", "Chapitre", Some("Titre1"), true, "paragraph"),
                ("Sous-titre", "Subtitle", Some("Normal"), false, "paragraph"), // (a level without a list is not a list)
                ("Appel", "footnote reference", None, false, "character"),
            ]
        );
    }

    #[test]
    fn a_file_that_is_not_a_template_is_refused_before_anything_is_written() {
        let dir = tempfile::tempdir().unwrap();
        let bad = dir.path().join("x.docx");
        fs::write(&bad, "not a zip").unwrap();
        assert_eq!(install(dir.path(), &bad).unwrap_err().code, "not-docx");
        assert!(!path_in(dir.path()).exists());
    }

    #[test]
    fn a_template_is_kept_in_the_project_and_can_be_taken_out() {
        let dir = tempfile::tempdir().unwrap();
        // (a document written by the export is a template too: it has styles)
        let docx = dir.path().join("modele.docx");
        crate::docx::write(&docx, &crate::docx::Export { language: "fr-FR".into(), ..Default::default() }, None).unwrap();
        let project = tempfile::tempdir().unwrap();
        let installed = install(project.path(), &docx).unwrap();
        assert!(installed.has("Heading1") && installed.has("Title") && installed.has("FootnoteText"));
        assert!(load(project.path()).unwrap().is_some());
        remove(project.path()).unwrap();
        remove(project.path()).unwrap(); // (already gone: fine)
        assert!(load(project.path()).unwrap().is_none());
    }
}
