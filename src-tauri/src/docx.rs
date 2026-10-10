//! Writing a `.docx` (GUIDE.md, F1). The interface works out what goes in the document — titles, paragraphs,
//! the emphasis in them — as a list of blocks; this turns that list into the file. The styles are Word's
//! own default ones (Normal, Title, Heading 1 to 6), defined here so that Word shows them under their usual
//! names; the author's styles of the editor are not used. No template, no images.

use crate::error::AppError;
use serde::Deserialize;
use std::fmt::Write as _;
use std::fs;
use std::io::{Cursor, Write};
use std::path::Path;
use zip::write::SimpleFileOptions;

#[derive(Debug, Deserialize, Default)]
pub struct Run {
    pub text: String,
    #[serde(default)]
    pub em: bool,
    #[serde(default)]
    pub strong: bool,
    /// A hard line break (the text is then empty).
    #[serde(default)]
    pub br: bool,
    /// The call of a footnote (B11): the id of the note in `Export::notes` (the run has no text).
    #[serde(default)]
    pub note: Option<u32>,
    /// A tracked change: the run is text that is put in or taken out (a proposal waiting for the author).
    #[serde(default)]
    pub rev: Option<Rev>,
    /// The start or the end of the range of a comment (the run has no text).
    #[serde(default)]
    pub comment: Option<CommentMark>,
}

/// Who put the text in or took it out, and when (`date` is as Word writes it: `2026-10-10T08:04:05Z`).
#[derive(Debug, Deserialize, Default, Clone)]
pub struct Rev {
    /// `ins` or `del`.
    pub kind: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub date: String,
}

/// One end of the range of a comment, by its id in `Export::comments`.
#[derive(Debug, Deserialize, Default, Clone)]
pub struct CommentMark {
    pub id: u32,
    #[serde(default)]
    pub end: bool,
}

/// A comment of the margin: the reason of a proposal.
#[derive(Debug, Deserialize)]
pub struct Comment {
    pub id: u32,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub date: String,
    pub text: String,
}

/// A footnote: the paragraphs of its text, as runs. Word numbers the notes itself, in the order of their calls.
#[derive(Debug, Deserialize)]
pub struct Note {
    pub id: u32,
    pub paragraphs: Vec<Vec<Run>>,
    /// A tracked change: the note is put in by a proposal that is waiting (its number and its text are written as put in).
    #[serde(default)]
    pub rev: Option<Rev>,
}

#[derive(Debug, Deserialize)]
pub struct Block {
    /// `Normal`, `Title`, or `Heading1` to `Heading6`.
    pub style: String,
    #[serde(default)]
    pub center: bool,
    #[serde(default, rename = "pageBreakBefore")]
    pub page_break_before: bool,
    /// An item of a list of bullets (B34): a Word list, not a character at the start of the line.
    #[serde(default)]
    pub bullet: bool,
    /// A tracked change of the mark that ends the paragraph: the paragraph is put in (`ins`) or taken out (`del`) whole.
    #[serde(default)]
    pub mark: Option<Rev>,
    pub runs: Vec<Run>,
}

#[derive(Debug, Deserialize)]
pub struct Export {
    /// The title of the document, for the file's properties (empty: none).
    #[serde(default)]
    pub title: String,
    /// Who wrote it, for the file's properties (empty: none).
    #[serde(default)]
    pub author: String,
    /// The language the text is in, for Word's proofing (`fr-FR`).
    #[serde(default = "default_language")]
    pub language: String,
    pub blocks: Vec<Block>,
    /// The footnotes of the novel (B11), in the order of their calls.
    #[serde(default)]
    pub notes: Vec<Note>,
    /// The comments of the margin (the reasons of the proposals); their ranges are marked in the runs.
    #[serde(default)]
    pub comments: Vec<Comment>,
}

fn default_language() -> String {
    "fr-FR".into()
}

const STYLES: [&str; 9] = ["Normal", "Title", "Heading1", "Heading2", "Heading3", "Heading4", "Heading5", "Heading6", "ListParagraph"];

fn escape(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            // characters XML 1.0 cannot hold are dropped
            c if (c as u32) < 0x20 && !matches!(c, '\t' | '\n' | '\r') => {}
            c => out.push(c),
        }
    }
    out
}

/// The runs of a paragraph: text with its emphasis, a hard break, or the call of a footnote. A run that is a tracked change
/// is wrapped in `w:ins` (text put in) or `w:del` (text taken out, written as `w:delText`); `revision` gives the next id of a
/// change. The ends of the range of a comment are marks between the runs, the end followed by the reference to the comment.
fn runs_xml(runs: &[Run], revision: &mut u32) -> String {
    let mut xml = String::new();
    for run in runs {
        if let Some(mark) = &run.comment {
            if mark.end {
                let _ = write!(xml, "<w:commentRangeEnd w:id=\"{id}\"/><w:r><w:commentReference w:id=\"{id}\"/></w:r>", id = mark.id);
            } else {
                let _ = write!(xml, "<w:commentRangeStart w:id=\"{}\"/>", mark.id);
            }
            continue;
        }
        let tracked = run.rev.as_ref().filter(|r| r.kind == "ins" || r.kind == "del");
        if let Some(rev) = tracked {
            *revision += 1;
            let _ = write!(xml, "<w:{} w:id=\"{}\" w:author=\"{}\" w:date=\"{}\">", rev.kind, *revision, escape(&rev.author), escape(&rev.date));
        }
        let deleted = tracked.is_some_and(|r| r.kind == "del");
        xml.push_str("<w:r>");
        if let Some(id) = run.note {
            let _ = write!(xml, "<w:rPr><w:rStyle w:val=\"FootnoteReference\"/></w:rPr><w:footnoteReference w:id=\"{id}\"/></w:r>");
        } else {
            if run.em || run.strong {
                xml.push_str("<w:rPr>");
                if run.strong {
                    xml.push_str("<w:b/>");
                }
                if run.em {
                    xml.push_str("<w:i/>");
                }
                xml.push_str("</w:rPr>");
            }
            if run.br {
                xml.push_str("<w:br/>");
            } else if deleted {
                let _ = write!(xml, "<w:delText xml:space=\"preserve\">{}</w:delText>", escape(&run.text));
            } else {
                let _ = write!(xml, "<w:t xml:space=\"preserve\">{}</w:t>", escape(&run.text));
            }
            xml.push_str("</w:r>");
        }
        if let Some(rev) = tracked {
            let _ = write!(xml, "</w:{}>", rev.kind);
        }
    }
    xml
}

fn paragraph(block: &Block, revision: &mut u32) -> Result<String, AppError> {
    if !STYLES.contains(&block.style.as_str()) {
        return Err(AppError::new("invalid-export", format!("Style inconnu dans l'export : {}", block.style)));
    }
    let mut xml = String::from("<w:p><w:pPr>");
    if block.bullet {
        xml.push_str("<w:pStyle w:val=\"ListParagraph\"/>");
    } else if block.style != "Normal" {
        let _ = write!(xml, "<w:pStyle w:val=\"{}\"/>", block.style);
    }
    if block.page_break_before {
        xml.push_str("<w:pageBreakBefore/>");
    }
    if block.bullet {
        xml.push_str("<w:numPr><w:ilvl w:val=\"0\"/><w:numId w:val=\"1\"/></w:numPr>"); // the one list of bullets of the file
    }
    if block.center {
        xml.push_str("<w:jc w:val=\"center\"/>");
    }
    if let Some(rev) = block.mark.as_ref().filter(|r| r.kind == "ins" || r.kind == "del") {
        // (the mark of the paragraph is a change of its own: `rPr` comes last in `pPr`)
        *revision += 1;
        let _ = write!(xml, "<w:rPr><w:{} w:id=\"{}\" w:author=\"{}\" w:date=\"{}\"/></w:rPr>", rev.kind, *revision, escape(&rev.author), escape(&rev.date));
    }
    xml.push_str("</w:pPr>");
    xml.push_str(&runs_xml(&block.runs, revision));
    xml.push_str("</w:p>");
    Ok(xml)
}

fn document_xml(export: &Export, revision: &mut u32) -> Result<String, AppError> {
    let mut body = String::new();
    for block in &export.blocks {
        body.push_str(&paragraph(block, revision)?);
    }
    Ok(format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n\
<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><w:body>{body}\
<w:sectPr><w:footerReference w:type=\"default\" r:id=\"rId5\"/><w:pgSz w:w=\"11906\" w:h=\"16838\"/><w:pgMar w:top=\"1417\" w:right=\"1417\" w:bottom=\"1417\" w:left=\"1417\" w:header=\"708\" w:footer=\"708\" w:gutter=\"0\"/></w:sectPr>\
</w:body></w:document>"
    ))
}

/// The footnotes (B11): the two separators that Word itself writes, then one note per call. The first paragraph of a note
/// starts with its number (`footnoteRef`, which Word fills in) and a space; a note without text is that mark alone.
fn footnotes_xml(notes: &[Note], revision: &mut u32) -> String {
    let separator = |kind: &str, id: i32, mark: &str| {
        format!("<w:footnote w:type=\"{kind}\" w:id=\"{id}\"><w:p><w:pPr><w:spacing w:after=\"0\" w:line=\"240\" w:lineRule=\"auto\"/></w:pPr><w:r><w:{mark}/></w:r></w:p></w:footnote>")
    };
    let mut body = separator("separator", -1, "separator") + &separator("continuationSeparator", 0, "continuationSeparator");
    let mark = "<w:r><w:rPr><w:rStyle w:val=\"FootnoteReference\"/></w:rPr><w:footnoteRef/></w:r>";
    for note in notes {
        // a note that is put in by a proposal: its number and the space after it are put in too
        let lead_text = format!("{mark}<w:r><w:t xml:space=\"preserve\"> </w:t></w:r>");
        let put = note.rev.as_ref().filter(|r| r.kind == "ins" || r.kind == "del").map(|r| {
            *revision += 1;
            (format!("<w:{} w:id=\"{}\" w:author=\"{}\" w:date=\"{}\">", r.kind, *revision, escape(&r.author), escape(&r.date)), r.kind.clone())
        });
        let lead_text = match &put {
            Some((open, kind)) => format!("{open}{lead_text}</w:{kind}>"),
            None => lead_text,
        };
        let _ = write!(body, "<w:footnote w:id=\"{}\">", note.id);
        if note.paragraphs.is_empty() {
            let _ = write!(body, "<w:p><w:pPr><w:pStyle w:val=\"FootnoteText\"/></w:pPr>{mark}</w:p>");
        }
        for (i, runs) in note.paragraphs.iter().enumerate() {
            let lead = if i == 0 { lead_text.clone() } else { String::new() };
            let _ = write!(body, "<w:p><w:pPr><w:pStyle w:val=\"FootnoteText\"/></w:pPr>{lead}{}</w:p>", runs_xml(runs, revision));
        }
        body.push_str("</w:footnote>");
    }
    format!("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n<w:footnotes xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\">{body}</w:footnotes>")
}

/// The comments of the margin (the reasons of the proposals), one paragraph each.
fn comments_xml(comments: &[Comment]) -> String {
    let mut body = String::new();
    for c in comments {
        let _ = write!(
            body,
            "<w:comment w:id=\"{}\" w:author=\"{}\" w:date=\"{}\"><w:p><w:r><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p></w:comment>",
            c.id,
            escape(&c.author),
            escape(&c.date),
            escape(&c.text)
        );
    }
    format!("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n<w:comments xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\">{body}</w:comments>")
}

/// The settings: only which notes are the separators (Word wants them named).
const SETTINGS: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n\
<w:settings xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\">\
<w:footnotePr><w:footnote w:id=\"-1\"/><w:footnote w:id=\"0\"/></w:footnotePr></w:settings>";

/// Word's default styles (the classic Office look): Normal, Title and the six heading levels.
fn styles_xml(language: &str) -> String {
    let lang = escape(language);
    let heading = |n: u8, id: &str, name: &str, size: u32, color: &str, before: u32| {
        format!(
            "<w:style w:type=\"paragraph\" w:styleId=\"{id}\"><w:name w:val=\"{name}\"/><w:basedOn w:val=\"Normal\"/><w:next w:val=\"Normal\"/><w:uiPriority w:val=\"9\"/><w:qFormat/>\
<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before=\"{before}\" w:after=\"0\"/><w:outlineLvl w:val=\"{}\"/></w:pPr>\
<w:rPr><w:rFonts w:ascii=\"Calibri Light\" w:hAnsi=\"Calibri Light\" w:cs=\"Calibri Light\"/><w:color w:val=\"{color}\"/><w:sz w:val=\"{size}\"/><w:szCs w:val=\"{size}\"/></w:rPr></w:style>",
            n - 1
        )
    };
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n\
<w:styles xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\">\
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\" w:eastAsia=\"Calibri\" w:cs=\"Calibri\"/><w:sz w:val=\"22\"/><w:szCs w:val=\"22\"/><w:lang w:val=\"{lang}\" w:eastAsia=\"en-US\" w:bidi=\"ar-SA\"/></w:rPr></w:rPrDefault>\
<w:pPrDefault><w:pPr><w:spacing w:after=\"160\" w:line=\"259\" w:lineRule=\"auto\"/></w:pPr></w:pPrDefault></w:docDefaults>\
<w:style w:type=\"paragraph\" w:default=\"1\" w:styleId=\"Normal\"><w:name w:val=\"Normal\"/><w:qFormat/></w:style>\
<w:style w:type=\"paragraph\" w:styleId=\"ListParagraph\"><w:name w:val=\"List Paragraph\"/><w:basedOn w:val=\"Normal\"/><w:uiPriority w:val=\"34\"/><w:qFormat/><w:pPr><w:ind w:left=\"720\"/><w:contextualSpacing/></w:pPr></w:style>\
<w:style w:type=\"paragraph\" w:styleId=\"FootnoteText\"><w:name w:val=\"footnote text\"/><w:basedOn w:val=\"Normal\"/><w:uiPriority w:val=\"99\"/><w:pPr><w:spacing w:after=\"0\" w:line=\"240\" w:lineRule=\"auto\"/></w:pPr><w:rPr><w:sz w:val=\"20\"/><w:szCs w:val=\"20\"/></w:rPr></w:style>\
<w:style w:type=\"character\" w:styleId=\"FootnoteReference\"><w:name w:val=\"footnote reference\"/><w:uiPriority w:val=\"99\"/><w:rPr><w:vertAlign w:val=\"superscript\"/></w:rPr></w:style>\
<w:style w:type=\"paragraph\" w:styleId=\"Title\"><w:name w:val=\"Title\"/><w:basedOn w:val=\"Normal\"/><w:next w:val=\"Normal\"/><w:uiPriority w:val=\"10\"/><w:qFormat/>\
<w:pPr><w:spacing w:after=\"0\" w:line=\"240\" w:lineRule=\"auto\"/><w:contextualSpacing/></w:pPr>\
<w:rPr><w:rFonts w:ascii=\"Calibri Light\" w:hAnsi=\"Calibri Light\" w:cs=\"Calibri Light\"/><w:spacing w:val=\"-10\"/><w:kern w:val=\"28\"/><w:sz w:val=\"56\"/><w:szCs w:val=\"56\"/></w:rPr></w:style>\
{}{}{}{}{}{}</w:styles>",
        heading(1, "Heading1", "heading 1", 32, "2F5496", 240),
        heading(2, "Heading2", "heading 2", 26, "2F5496", 40),
        heading(3, "Heading3", "heading 3", 24, "1F3763", 40),
        heading(4, "Heading4", "heading 4", 22, "2F5496", 40),
        heading(5, "Heading5", "heading 5", 22, "2F5496", 40),
        heading(6, "Heading6", "heading 6", 22, "1F3763", 40)
    )
}

/// The foot of every page (GUIDE.md, F1): the number of the page, centred. `PAGE` is a field that Word fills in and keeps up to date.
const FOOTER: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n\
<w:ftr xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\">\
<w:p><w:pPr><w:spacing w:after=\"0\"/><w:jc w:val=\"center\"/></w:pPr>\
<w:r><w:fldChar w:fldCharType=\"begin\"/></w:r><w:r><w:instrText xml:space=\"preserve\"> PAGE </w:instrText></w:r>\
<w:r><w:fldChar w:fldCharType=\"separate\"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType=\"end\"/></w:r></w:p></w:ftr>";

const CONTENT_TYPES: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n\
<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">\
<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>\
<Default Extension=\"xml\" ContentType=\"application/xml\"/>\
<Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/>\
<Override PartName=\"/word/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml\"/>\
<Override PartName=\"/word/footer1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml\"/>\
<Override PartName=\"/word/footnotes.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml\"/>\
<Override PartName=\"/word/settings.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml\"/>\
<Override PartName=\"/word/numbering.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml\"/>\
<Override PartName=\"/docProps/core.xml\" ContentType=\"application/vnd.openxmlformats-package.core-properties+xml\"/>\
</Types>";

const ROOT_RELS: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n\
<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">\
<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/>\
<Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties\" Target=\"docProps/core.xml\"/>\
</Relationships>";

const DOCUMENT_RELS: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n\
<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">\
<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/>\
<Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering\" Target=\"numbering.xml\"/>\
<Relationship Id=\"rId3\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes\" Target=\"footnotes.xml\"/>\
<Relationship Id=\"rId4\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings\" Target=\"settings.xml\"/>\
<Relationship Id=\"rId5\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer\" Target=\"footer1.xml\"/>\
</Relationships>";

/// The list of bullets (B34): one level, a round bullet, the item indented with its bullet hanging.
const NUMBERING: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n\
<w:numbering xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\">\
<w:abstractNum w:abstractNumId=\"0\"><w:multiLevelType w:val=\"hybridMultilevel\"/>\
<w:lvl w:ilvl=\"0\"><w:start w:val=\"1\"/><w:numFmt w:val=\"bullet\"/><w:lvlText w:val=\"\u{2022}\"/><w:lvlJc w:val=\"left\"/>\
<w:pPr><w:ind w:left=\"720\" w:hanging=\"360\"/></w:pPr><w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\" w:hint=\"default\"/></w:rPr></w:lvl>\
</w:abstractNum><w:num w:numId=\"1\"><w:abstractNumId w:val=\"0\"/></w:num></w:numbering>";

fn core_xml(title: &str, author: &str) -> String {
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n\
<cp:coreProperties xmlns:cp=\"http://schemas.openxmlformats.org/package/2006/metadata/core-properties\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" xmlns:dcterms=\"http://purl.org/dc/terms/\" xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\">\
<dc:title>{}</dc:title><dc:creator>{}</dc:creator></cp:coreProperties>",
        escape(title),
        escape(author)
    )
}

/// The file, as bytes.
pub fn build(export: &Export) -> Result<Vec<u8>, AppError> {
    let comments = !export.comments.is_empty();
    let mut content_types = CONTENT_TYPES.to_string();
    let mut document_rels = DOCUMENT_RELS.to_string();
    if comments {
        content_types = content_types.replace("</Types>", "<Override PartName=\"/word/comments.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml\"/></Types>");
        document_rels = document_rels.replace(
            "</Relationships>",
            "<Relationship Id=\"rId6\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments\" Target=\"comments.xml\"/></Relationships>",
        );
    }
    // (the ids of the changes do not meet the ids of the comments; the text of the notes goes on from the document's)
    let mut revision = export.comments.iter().map(|c| c.id).max().map_or(0, |m| m + 1) + 100;
    let document = document_xml(export, &mut revision)?;
    let mut parts = vec![
        ("[Content_Types].xml", content_types),
        ("_rels/.rels", ROOT_RELS.to_string()),
        ("word/document.xml", document),
        ("word/_rels/document.xml.rels", document_rels),
        ("word/styles.xml", styles_xml(&export.language)),
        ("word/numbering.xml", NUMBERING.to_string()),
        ("word/footnotes.xml", footnotes_xml(&export.notes, &mut revision)),
        ("word/settings.xml", SETTINGS.to_string()),
        ("word/footer1.xml", FOOTER.to_string()),
        ("docProps/core.xml", core_xml(&export.title, &export.author)),
    ];
    if comments {
        parts.push(("word/comments.xml", comments_xml(&export.comments)));
    }
    let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    let io = |e: zip::result::ZipError| AppError::new("io", e.to_string());
    for (name, xml) in parts {
        zip.start_file(name, options).map_err(io)?;
        zip.write_all(xml.as_bytes())?;
    }
    Ok(zip.finish().map_err(io)?.into_inner())
}

/// Writes the document at `path`, replacing a file that is already there. Nothing is left half-written:
/// the bytes go to a hidden file next to it, which then takes its place.
pub fn write(path: &Path, export: &Export) -> Result<(), AppError> {
    let bytes = build(export)?;
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let tmp = path.with_file_name(format!(".{name}.tmp"));
    fs::write(&tmp, bytes)?;
    if let Err(e) = fs::rename(&tmp, path) {
        let _ = fs::remove_file(&tmp);
        return Err(e.into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    fn run(text: &str) -> Run {
        Run { text: text.into(), ..Default::default() }
    }
    fn block(style: &str, runs: Vec<Run>) -> Block {
        Block { style: style.into(), center: false, page_break_before: false, bullet: false, mark: None, runs }
    }
    fn part(bytes: &[u8], name: &str) -> String {
        let mut zip = zip::ZipArchive::new(Cursor::new(bytes)).unwrap();
        let mut s = String::new();
        zip.by_name(name).unwrap().read_to_string(&mut s).unwrap();
        s
    }

    #[test]
    fn the_file_has_every_part_a_word_document_needs() {
        let bytes = build(&Export { title: "Le Grand Jeu".into(), author: "Benjamin".into(), language: "fr-FR".into(), comments: vec![], notes: vec![], blocks: vec![block("Normal", vec![run("Bonjour")])] }).unwrap();
        let zip = zip::ZipArchive::new(Cursor::new(&bytes[..])).unwrap();
        let mut names: Vec<_> = zip.file_names().map(str::to_owned).collect();
        names.sort();
        assert_eq!(names, ["[Content_Types].xml", "_rels/.rels", "docProps/core.xml", "word/_rels/document.xml.rels", "word/document.xml", "word/footer1.xml", "word/footnotes.xml", "word/numbering.xml", "word/settings.xml", "word/styles.xml"]);
        assert!(part(&bytes, "docProps/core.xml").contains("<dc:title>Le Grand Jeu</dc:title><dc:creator>Benjamin</dc:creator>"));
        assert!(part(&bytes, "word/styles.xml").contains("w:lang w:val=\"fr-FR\""));
    }

    #[test]
    fn styles_emphasis_centering_and_page_breaks_are_written() {
        let blocks = vec![
            Block { style: "Heading1".into(), center: false, page_break_before: true, bullet: false, mark: None, runs: vec![run("Chapitre 1 – L’arrivée")] },
            block("Heading2", vec![run("-1- Le port")]),
            block("Normal", vec![run("Il dit "), Run { text: "non".into(), em: true, ..Default::default() }, run(" et "), Run { text: "oui".into(), strong: true, ..Default::default() }]),
            Block { style: "Normal".into(), center: true, page_break_before: false, bullet: false, mark: None, runs: vec![run("*")] },
            block("Normal", vec![run("ligne"), Run { br: true, ..Default::default() }, run("suite")]),
        ];
        let xml = part(&build(&Export { title: String::new(), author: String::new(), language: "fr-FR".into(), comments: vec![], blocks, notes: vec![] }).unwrap(), "word/document.xml");
        assert!(xml.contains("<w:pStyle w:val=\"Heading1\"/><w:pageBreakBefore/>"));
        assert!(xml.contains("<w:pStyle w:val=\"Heading2\"/>"));
        assert!(xml.contains("<w:r><w:rPr><w:i/></w:rPr><w:t xml:space=\"preserve\">non</w:t></w:r>"));
        assert!(xml.contains("<w:r><w:rPr><w:b/></w:rPr><w:t xml:space=\"preserve\">oui</w:t></w:r>"));
        assert!(xml.contains("<w:jc w:val=\"center\"/></w:pPr><w:r><w:t xml:space=\"preserve\">*</w:t></w:r>"));
        assert!(xml.contains("<w:br/>"));
        assert!(xml.contains("<w:sectPr>"));
    }

    #[test]
    fn text_is_escaped_and_spaces_are_kept() {
        let xml = part(&build(&Export { title: "A & B".into(), author: String::new(), language: "fr-FR".into(), comments: vec![], notes: vec![], blocks: vec![block("Normal", vec![run("« a < b & c » \u{1} ")])] }).unwrap(), "word/document.xml");
        assert!(xml.contains("« a &lt; b &amp; c »  </w:t>"), "{xml}");
    }

    #[test]
    fn the_items_of_a_list_are_word_bullets() {
        let item = Block { style: "Normal".into(), center: false, page_break_before: false, bullet: true, mark: None, runs: vec![run("un")] };
        let bytes = build(&Export { title: String::new(), author: String::new(), language: "fr-FR".into(), comments: vec![], notes: vec![], blocks: vec![block("Normal", vec![run("Avant")]), item] }).unwrap();
        let xml = part(&bytes, "word/document.xml");
        assert!(xml.contains("<w:pStyle w:val=\"ListParagraph\"/><w:numPr><w:ilvl w:val=\"0\"/><w:numId w:val=\"1\"/></w:numPr>"));
        assert_eq!(xml.matches("<w:numPr>").count(), 1); // (the paragraph before is not in the list)
        assert!(part(&bytes, "word/numbering.xml").contains("<w:numFmt w:val=\"bullet\"/>"));
        assert!(part(&bytes, "word/_rels/document.xml.rels").contains("numbering.xml"));
        assert!(part(&bytes, "[Content_Types].xml").contains("numbering+xml"));
    }

    #[test]
    fn every_part_is_well_formed_xml() {
        use quick_xml::events::Event;
        let call = Run { note: Some(1), ..Default::default() };
        let export = Export {
            title: "A & B".into(),
            author: "C".into(),
            language: "fr-FR".into(), comments: vec![],
            blocks: vec![block("Normal", vec![run("a"), call])],
            notes: vec![Note { rev: None, id: 1, paragraphs: vec![vec![run("<note> & co")]] }],
        };
        let bytes = build(&export).unwrap();
        let mut zip = zip::ZipArchive::new(Cursor::new(&bytes[..])).unwrap();
        for i in 0..zip.len() {
            let mut text = String::new();
            let mut file = zip.by_index(i).unwrap();
            let name = file.name().to_string();
            file.read_to_string(&mut text).unwrap();
            let mut reader = quick_xml::Reader::from_str(&text);
            reader.config_mut().check_end_names = true;
            loop {
                match reader.read_event() {
                    Ok(Event::Eof) => break,
                    Ok(_) => {}
                    Err(e) => panic!("{name} is not well-formed: {e}"),
                }
            }
        }
    }

    #[test]
    fn footnotes_are_real_word_footnotes() {
        let call = Run { note: Some(1), ..Default::default() };
        let export = Export {
            title: String::new(),
            author: String::new(),
            language: "fr-FR".into(), comments: vec![],
            blocks: vec![block("Normal", vec![run("Un mot"), call, run(" suite")])],
            notes: vec![
                Note { rev: None, id: 1, paragraphs: vec![vec![run("Premier "), Run { text: "paragraphe".into(), em: true, ..Default::default() }], vec![run("Second.")]] },
                Note { rev: None, id: 2, paragraphs: vec![] },
            ],
        };
        let bytes = build(&export).unwrap();
        let doc = part(&bytes, "word/document.xml");
        assert!(doc.contains("<w:r><w:rPr><w:rStyle w:val=\"FootnoteReference\"/></w:rPr><w:footnoteReference w:id=\"1\"/></w:r>"), "{doc}");
        let notes = part(&bytes, "word/footnotes.xml");
        // the two separators, then the notes in order; the number is Word's (footnoteRef), followed by a space
        assert!(notes.contains("w:type=\"separator\" w:id=\"-1\"") && notes.contains("w:type=\"continuationSeparator\" w:id=\"0\""));
        assert!(notes.contains("<w:footnote w:id=\"1\"><w:p><w:pPr><w:pStyle w:val=\"FootnoteText\"/></w:pPr><w:r><w:rPr><w:rStyle w:val=\"FootnoteReference\"/></w:rPr><w:footnoteRef/></w:r><w:r><w:t xml:space=\"preserve\"> </w:t></w:r><w:r><w:t xml:space=\"preserve\">Premier </w:t></w:r>"), "{notes}");
        assert!(notes.contains("<w:i/></w:rPr><w:t xml:space=\"preserve\">paragraphe</w:t>"));
        assert_eq!(notes.matches("<w:footnoteRef/>").count(), 2); // the second paragraph of a note has no mark of its own
        assert!(notes.contains("<w:footnote w:id=\"2\"><w:p><w:pPr><w:pStyle w:val=\"FootnoteText\"/></w:pPr><w:r><w:rPr><w:rStyle w:val=\"FootnoteReference\"/></w:rPr><w:footnoteRef/></w:r></w:p></w:footnote>"));
        assert!(part(&bytes, "word/styles.xml").contains("w:styleId=\"FootnoteReference\"") && part(&bytes, "word/styles.xml").contains("w:styleId=\"FootnoteText\""));
        assert!(part(&bytes, "word/_rels/document.xml.rels").contains("footnotes.xml"));
        assert!(part(&bytes, "[Content_Types].xml").contains("footnotes+xml"));
        assert!(part(&bytes, "word/settings.xml").contains("<w:footnote w:id=\"-1\"/>"));
    }

    #[test]
    fn the_footnotes_we_write_are_the_ones_the_import_reads() {
        let export = Export {
            title: String::new(),
            author: String::new(),
            language: "fr-FR".into(), comments: vec![],
            blocks: vec![block("Normal", vec![run("Un mot"), Run { note: Some(1), ..Default::default() }, run(".")])],
            notes: vec![Note { rev: None, id: 1, paragraphs: vec![vec![run("Premier "), Run { text: "texte".into(), em: true, ..Default::default() }], vec![run("Second.")]] }],
        };
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("n.docx");
        write(&path, &export).unwrap();
        let model = crate::import::read_docx(&path).unwrap();
        assert_eq!(model.paragraphs[0].runs.iter().filter_map(|r| r.note.clone()).collect::<Vec<_>>(), ["1"]);
        let note = &model.notes["1"];
        assert_eq!(note.len(), 2);
        assert_eq!(note[0].runs.iter().map(|r| r.text.as_str()).collect::<String>().trim(), "Premier texte");
        assert!(note[0].runs.iter().any(|r| r.em && r.text == "texte"));
        assert_eq!(note[1].runs[0].text, "Second.");
    }

    #[test]
    fn every_page_has_its_number_centred_at_the_foot() {
        let bytes = build(&Export { title: String::new(), author: String::new(), language: "fr-FR".into(), comments: vec![], notes: vec![], blocks: vec![block("Normal", vec![run("Bonjour")])] }).unwrap();
        let footer = part(&bytes, "word/footer1.xml");
        assert!(footer.contains("<w:jc w:val=\"center\"/>") && footer.contains("<w:instrText xml:space=\"preserve\"> PAGE </w:instrText>"), "{footer}");
        assert!(part(&bytes, "word/document.xml").contains("<w:sectPr><w:footerReference w:type=\"default\" r:id=\"rId5\"/>"));
        let rels = part(&bytes, "word/_rels/document.xml.rels");
        assert!(rels.contains("Id=\"rId5\"") && rels.contains("relationships/footer\" Target=\"footer1.xml\""));
        assert!(part(&bytes, "[Content_Types].xml").contains("footer+xml"));
    }

    #[test]
    fn an_unknown_style_is_refused() {
        assert!(build(&Export { title: String::new(), author: String::new(), language: "fr-FR".into(), comments: vec![], notes: vec![], blocks: vec![block("Heading9", vec![run("x")])] }).is_err());
    }

    #[test]
    fn writing_replaces_the_file_and_leaves_nothing_behind() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("roman.docx");
        fs::write(&path, "ancien").unwrap();
        write(&path, &Export { title: String::new(), author: String::new(), language: "fr-FR".into(), comments: vec![], blocks: vec![], notes: vec![] }).unwrap();
        assert!(zip::ZipArchive::new(fs::File::open(&path).unwrap()).is_ok());
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn a_proposal_is_a_tracked_change_with_its_author_and_date() {
        let rev = |kind: &str| Some(Rev { kind: kind.into(), author: "Claude & Cie".into(), date: "2026-10-10T08:04:05Z".into() });
        let runs = vec![
            run("Il dit "),
            Run { text: "non".into(), rev: rev("del"), ..Default::default() },
            Run { text: "oui".into(), em: true, rev: rev("ins"), ..Default::default() },
            run("."),
        ];
        let bytes = build(&Export { title: String::new(), author: String::new(), language: "fr-FR".into(), comments: vec![], notes: vec![], blocks: vec![block("Normal", runs)] }).unwrap();
        let xml = part(&bytes, "word/document.xml");
        assert!(xml.contains("<w:del w:id=\"101\" w:author=\"Claude &amp; Cie\" w:date=\"2026-10-10T08:04:05Z\"><w:r><w:delText xml:space=\"preserve\">non</w:delText></w:r></w:del>"), "{xml}");
        assert!(xml.contains("<w:ins w:id=\"102\" w:author=\"Claude &amp; Cie\" w:date=\"2026-10-10T08:04:05Z\"><w:r><w:rPr><w:i/></w:rPr><w:t xml:space=\"preserve\">oui</w:t></w:r></w:ins>"), "{xml}");
        // no comments: no part for them
        assert!(!part(&bytes, "[Content_Types].xml").contains("comments"));
    }

    #[test]
    fn a_comment_has_its_part_its_range_and_its_reference() {
        let mark = |end: bool| Run { comment: Some(CommentMark { id: 0, end }), ..Default::default() };
        let runs = vec![run("Avant "), mark(false), run("mot"), mark(true), run(" après")];
        let comments = vec![Comment { id: 0, author: "Claude".into(), date: "2026-10-10T08:04:05Z".into(), text: "Plus simple <ainsi>".into() }];
        let export = Export { title: String::new(), author: String::new(), language: "fr-FR".into(), comments, notes: vec![], blocks: vec![block("Normal", runs)] };
        let bytes = build(&export).unwrap();
        let xml = part(&bytes, "word/document.xml");
        assert!(xml.contains("<w:commentRangeStart w:id=\"0\"/><w:r><w:t xml:space=\"preserve\">mot</w:t></w:r><w:commentRangeEnd w:id=\"0\"/><w:r><w:commentReference w:id=\"0\"/></w:r>"), "{xml}");
        let comments = part(&bytes, "word/comments.xml");
        assert!(comments.contains("<w:comment w:id=\"0\" w:author=\"Claude\" w:date=\"2026-10-10T08:04:05Z\"><w:p><w:r><w:t xml:space=\"preserve\">Plus simple &lt;ainsi&gt;</w:t></w:r></w:p></w:comment>"), "{comments}");
        assert!(part(&bytes, "word/_rels/document.xml.rels").contains("comments.xml"));
        assert!(part(&bytes, "[Content_Types].xml").contains("comments+xml"));
    }

    #[test]
    fn the_changes_we_write_are_the_ones_the_import_reads() {
        let rev = |kind: &str| Some(Rev { kind: kind.into(), author: "Claude".into(), date: "2026-10-10T08:04:05Z".into() });
        let runs = vec![run("Il dit "), Run { text: "non".into(), rev: rev("del"), ..Default::default() }, Run { text: "oui".into(), rev: rev("ins"), ..Default::default() }, run(".")];
        let export = Export { title: String::new(), author: String::new(), language: "fr-FR".into(), comments: vec![], notes: vec![], blocks: vec![block("Normal", runs)] };
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("r.docx");
        write(&path, &export).unwrap();
        let model = crate::import::read_docx_revisions(&path).unwrap();
        let seen: Vec<(String, Option<String>, Option<String>)> =
            model.paragraphs[0].runs.iter().map(|r| (r.text.clone(), r.rev.as_ref().map(|x| x.kind.clone()), r.rev.as_ref().map(|x| x.author.clone()))).collect();
        assert_eq!(
            seen,
            [
                ("Il dit ".to_string(), None, None),
                ("non".to_string(), Some("del".to_string()), Some("Claude".to_string())),
                ("oui".to_string(), Some("ins".to_string()), Some("Claude".to_string())),
                (".".to_string(), None, None)
            ]
        );
    }

    #[test]
    fn a_paragraph_put_in_or_taken_out_whole_has_the_change_on_its_mark_too() {
        let rev = |kind: &str| Some(Rev { kind: kind.into(), author: "Claude".into(), date: "2026-10-10T08:04:05Z".into() });
        let taken = Block { mark: rev("del"), ..block("Normal", vec![Run { text: "Partie.".into(), rev: rev("del"), ..Default::default() }]) };
        let put = Block { mark: rev("ins"), ..block("Normal", vec![Run { text: "Venue.".into(), rev: rev("ins"), ..Default::default() }]) };
        let empty = Block { mark: rev("ins"), ..block("Normal", vec![]) };
        let blocks = vec![block("Normal", vec![run("Reste.")]), taken, put, empty];
        let bytes = build(&Export { title: String::new(), author: String::new(), language: "fr-FR".into(), comments: vec![], notes: vec![], blocks }).unwrap();
        let xml = part(&bytes, "word/document.xml");
        assert!(xml.contains("<w:p><w:pPr><w:rPr><w:del w:id=\"101\" w:author=\"Claude\" w:date=\"2026-10-10T08:04:05Z\"/></w:rPr></w:pPr><w:del w:id=\"102\""), "{xml}");
        assert!(xml.contains("<w:p><w:pPr><w:rPr><w:ins w:id=\"103\" w:author=\"Claude\" w:date=\"2026-10-10T08:04:05Z\"/></w:rPr></w:pPr><w:ins w:id=\"104\""), "{xml}");
        assert!(xml.contains("<w:p><w:pPr><w:rPr><w:ins w:id=\"105\"") && xml.contains("</w:pPr></w:p>"), "{xml}");
    }

    #[test]
    fn the_paragraphs_we_put_in_or_take_out_are_read_back_as_such() {
        let rev = |kind: &str| Some(Rev { kind: kind.into(), author: "Claude".into(), date: "2026-10-10T08:04:05Z".into() });
        let blocks = vec![
            block("Normal", vec![run("Avant.")]),
            Block { mark: rev("del"), ..block("Normal", vec![Run { text: "Partie.".into(), rev: rev("del"), ..Default::default() }]) },
            Block { mark: rev("ins"), ..block("Normal", vec![Run { text: "Venue.".into(), rev: rev("ins"), ..Default::default() }]) },
            block("Normal", vec![run("Après.")]),
        ];
        let export = Export { title: String::new(), author: String::new(), language: "fr-FR".into(), comments: vec![], notes: vec![], blocks };
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("p.docx");
        write(&path, &export).unwrap();
        let model = crate::import::read_docx_revisions(&path).unwrap();
        let seen: Vec<(String, Option<String>)> = model.paragraphs.iter().map(|p| (p.runs.iter().map(|r| r.text.as_str()).collect::<String>(), p.mark_rev.clone())).collect();
        assert_eq!(
            seen,
            [
                ("Avant.".to_string(), None),
                ("Partie.".to_string(), Some("del".to_string())),
                ("Venue.".to_string(), Some("ins".to_string())),
                ("Après.".to_string(), None)
            ]
        );
        assert_eq!(model.paragraphs[1].mark_by.as_deref(), Some("Claude"));
    }

    #[test]
    fn a_note_that_a_proposal_puts_in_is_put_in_whole_and_its_changes_have_their_own_ids() {
        let rev = |kind: &str| Some(Rev { kind: kind.into(), author: "Claude".into(), date: "2026-10-10T08:04:05Z".into() });
        let call = Run { note: Some(7), rev: rev("ins"), ..Default::default() };
        let note = Note { id: 7, rev: rev("ins"), paragraphs: vec![vec![Run { text: "Voir plus loin.".into(), rev: rev("ins"), ..Default::default() }]] };
        let export = Export {
            title: String::new(),
            author: String::new(),
            language: "fr-FR".into(),
            comments: vec![],
            blocks: vec![block("Normal", vec![run("Il partit"), call, run(" sans un mot.")])],
            notes: vec![note],
        };
        let bytes = build(&export).unwrap();
        let doc = part(&bytes, "word/document.xml");
        assert!(doc.contains("<w:ins w:id=\"101\" w:author=\"Claude\" w:date=\"2026-10-10T08:04:05Z\"><w:r><w:rPr><w:rStyle w:val=\"FootnoteReference\"/></w:rPr><w:footnoteReference w:id=\"7\"/></w:r></w:ins>"), "{doc}");
        let notes = part(&bytes, "word/footnotes.xml");
        // the number and its space, then the text, are put in, with the next ids
        assert!(notes.contains("<w:ins w:id=\"102\" w:author=\"Claude\" w:date=\"2026-10-10T08:04:05Z\"><w:r><w:rPr><w:rStyle w:val=\"FootnoteReference\"/></w:rPr><w:footnoteRef/></w:r><w:r><w:t xml:space=\"preserve\"> </w:t></w:r></w:ins><w:ins w:id=\"103\""), "{notes}");
    }
}
