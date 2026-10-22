//! Reading a `.docx` (BACKLOG.md, B28). The interface decides what the document means — which paragraphs are titles,
//! which are the text; this only reads the file: the paragraphs of the body with the names of their styles, their
//! text with its bold and italic, and a count of what the import leaves aside (images, tables, comments, notes,
//! tracked changes…). The text is the text as it reads once the tracked changes are accepted: what was inserted is
//! there, what was deleted is not.

use crate::error::AppError;
use quick_xml::events::{BytesStart, Event};
use quick_xml::XmlVersion;
use quick_xml::name::QName;
use quick_xml::Reader;
use serde::Serialize;
use std::collections::HashMap;
use std::fs::File;
use std::io::Read;
use std::path::Path;

/// A piece of text of a paragraph with the same emphasis, or the call of a note (`note`: its key in `DocxModel::notes`; the
/// text is then empty).
/// A tracked change (Word's review mode): who inserted or deleted what, and when. Only read for the revisions (`read_docx_revisions`).
#[derive(Debug, Serialize, Default, Clone, PartialEq, Eq)]
pub struct Rev {
    /// `ins` (inserted text) or `del` (deleted text).
    pub kind: String,
    pub author: String,
    pub date: String,
}

#[derive(Debug, Serialize, Default, Clone, PartialEq, Eq)]
pub struct Run {
    pub text: String,
    pub em: bool,
    pub strong: bool,
    /// Superscript (a `vertAlign` of the run, of its character style or of the style of its paragraph).
    pub sup: bool,
    /// Someone shouts: "All caps" on the run or on its character style (in a line of dialogue only).
    pub scream: bool,
    /// How many steps the voice is lowered, 0 to 3: a size smaller than that of the paragraph (in a line of dialogue only).
    pub small: u8,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    /// The run was inserted or deleted in review mode (only when the revisions are read).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rev: Option<Rev>,
}

/// The start or the end of the range of a comment (B32): `at` is where it is in the paragraph, counted in UTF-16 units of the text
/// of the runs as they are (what an inserted run holds is counted: the one who reads this knows which runs are put in).
#[derive(Debug, Serialize, Default, Clone, PartialEq, Eq)]
pub struct CommentMark {
    pub id: String,
    pub end: bool,
    pub at: usize,
}

/// A comment of the margin, as `word/comments.xml` and `word/commentsExtended.xml` say it.
#[derive(Debug, Serialize, Default, Clone, PartialEq, Eq)]
pub struct WordComment {
    pub id: String,
    pub author: String,
    /// `2026-10-10T08:04:05Z`, or empty.
    pub date: String,
    /// The text; the paragraphs of a comment are lines.
    pub text: String,
    /// The comment it answers (a reply is a comment of its own, with the same range).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent: Option<String>,
    /// The thread is resolved.
    pub done: bool,
}

/// A paragraph of the body.
#[derive(Debug, Serialize, Default, Clone)]
pub struct Para {
    /// The names of its style, then of the style it is based on, and so on (`["Prologue/Épilogue", "heading 2", "Normal"]`).
    pub styles: Vec<String>,
    pub runs: Vec<Run>,
    /// The paragraph is an item of a list of bullets (B34); a numbered list is not one.
    pub bullet: bool,
    /// The mark that ends the paragraph was inserted (`ins`) or deleted (`del`) in review mode: paragraphs were split, merged or added.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mark_rev: Option<String>,
    /// Who made that change of the mark, and when.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mark_by: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mark_at: Option<String>,
    /// The starts and the ends of the ranges of comments that are in the paragraph, in order.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub comments: Vec<CommentMark>,
}

/// What the import does not take, counted.
#[derive(Debug, Serialize, Default, Clone)]
pub struct Ignored {
    pub images: usize,
    pub tables: usize,
    /// Paragraphs of a list (the text is kept, the bullet or the number is not).
    pub list_paragraphs: usize,
    /// Paragraphs of a table of contents.
    pub toc_paragraphs: usize,
    pub comments: usize,
    pub footnotes: usize,
    pub endnotes: usize,
    pub insertions: usize,
    pub deletions: usize,
    /// Changes of formatting tracked in review mode (bold, styles…): not read.
    pub format_changes: usize,
    pub headers_and_footers: usize,
    /// Runs in capitals or in a smaller size outside a line of dialogue (a line that starts with a dash): they are plain text.
    pub screams_outside_dialogue: usize,
    pub lowered_outside_dialogue: usize,
}

#[derive(Debug, Serialize, Clone)]
pub struct StyleCount {
    pub name: String,
    pub count: usize,
}

#[derive(Debug, Serialize)]
pub struct DocxModel {
    /// The language of the document (`fr-FR`), when it says one.
    pub language: Option<String>,
    pub paragraphs: Vec<Para>,
    /// The footnotes and the endnotes: for each key (the number of a footnote, `e` and the number of an endnote) the
    /// paragraphs of the note. Both are footnotes for the application.
    pub notes: HashMap<String, Vec<Para>>,
    /// The styles the paragraphs use, with how many paragraphs each has (the more used first).
    pub styles: Vec<StyleCount>,
    pub ignored: Ignored,
    /// The comments of the margin, with their threads (B32).
    pub comments: Vec<WordComment>,
}

#[derive(Debug, Default, Clone)]
struct Style {
    name: String,
    based_on: Option<String>,
    bold: Option<bool>,
    italic: Option<bool>,
    superscript: Option<bool>,
    caps: Option<bool>,
    /// The size of the text of the style, in half-points.
    size: Option<u32>,
    /// The list that the style puts its paragraphs in (a "List Bullet" style), and its level.
    num_id: Option<String>,
    ilvl: Option<String>,
}

type Styles = HashMap<String, Style>;

pub(crate) fn local(name: QName) -> String {
    name.local_name().as_ref().to_string()
}

/// The value of an attribute (`w:val`), by its local name.
pub(crate) fn attr(e: &BytesStart, key: &str) -> Option<String> {
    e.attributes().flatten().find(|a| a.key.local_name().as_ref() == key).and_then(|a| a.normalized_value(XmlVersion::Implicit1_0).ok().map(|v| v.into_owned()))
}

/// An on/off property (`<w:b/>`, `<w:b w:val="0"/>`): on unless it says it is off.
fn on(e: &BytesStart) -> bool {
    !matches!(attr(e, "val").as_deref(), Some("0" | "false" | "off"))
}

pub(crate) fn read_part(zip: &mut zip::ZipArchive<File>, name: &str) -> Option<String> {
    let mut file = zip.by_name(name).ok()?;
    let mut text = String::new();
    file.read_to_string(&mut text).ok()?;
    Some(text)
}

/// The styles of `word/styles.xml`, and the language of its defaults.
fn read_styles(xml: &str) -> (Styles, Option<String>) {
    let mut styles = Styles::new();
    let mut language = None;
    let mut reader = Reader::from_str(xml);
    let mut current: Option<(String, Style)> = None;
    let mut in_ppr = false;
    let mut in_defaults = false;
    let mut default_size: Option<u32> = None;
    while let Ok(event) = reader.read_event() {
        match event {
            Event::Start(ref e) | Event::Empty(ref e) => match local(e.name()).as_str() {
                "style" => current = Some((attr(e, "styleId").unwrap_or_default(), Style::default())),
                "docDefaults" => in_defaults = true,
                "pPr" => in_ppr = true,
                "name" => {
                    if let Some((_, s)) = current.as_mut() {
                        s.name = attr(e, "val").unwrap_or_default();
                    }
                }
                "basedOn" => {
                    if let Some((_, s)) = current.as_mut() {
                        s.based_on = attr(e, "val");
                    }
                }
                "numId" if in_ppr => {
                    if let Some((_, s)) = current.as_mut() {
                        s.num_id = attr(e, "val");
                    }
                }
                "ilvl" if in_ppr => {
                    if let Some((_, s)) = current.as_mut() {
                        s.ilvl = attr(e, "val");
                    }
                }
                "b" if !in_ppr => {
                    if let Some((_, s)) = current.as_mut() {
                        s.bold = Some(on(e));
                    }
                }
                "i" if !in_ppr => {
                    if let Some((_, s)) = current.as_mut() {
                        s.italic = Some(on(e));
                    }
                }
                "vertAlign" if !in_ppr => {
                    if let Some((_, s)) = current.as_mut() {
                        s.superscript = Some(attr(e, "val").as_deref() == Some("superscript"));
                    }
                }
                "caps" if !in_ppr => {
                    if let Some((_, s)) = current.as_mut() {
                        s.caps = Some(on(e));
                    }
                }
                "sz" if !in_ppr => {
                    let size = attr(e, "val").and_then(|v| v.parse::<u32>().ok());
                    if in_defaults {
                        default_size = size;
                    } else if let Some((_, s)) = current.as_mut() {
                        s.size = size;
                    }
                }
                "lang" if in_defaults && language.is_none() => language = attr(e, "val"),
                _ => {}
            },
            Event::End(ref e) => match local(e.name()).as_str() {
                "style" => {
                    if let Some((id, s)) = current.take() {
                        styles.insert(id, s);
                    }
                }
                "docDefaults" => in_defaults = false,
                "pPr" => in_ppr = false,
                _ => {}
            },
            Event::Eof => break,
            _ => {}
        }
    }
    if let Some(size) = default_size {
        styles.insert(DEFAULT_STYLE.into(), Style { size: Some(size), ..Default::default() });
    }
    (styles, language)
}

/// The key under which the size of the text that Word gives when nothing says is kept among the styles (no style has this id).
const DEFAULT_STYLE: &str = "\u{1}defaults";

/// The size of the text of a style, looking in the styles it is based on, then at the default one (half-points; Word's own is 22).
fn text_size(styles: &Styles, id: Option<&str>) -> u32 {
    let mut next = id.map(str::to_string);
    for _ in 0..12 {
        let Some(id) = next else { break };
        let Some(style) = styles.get(&id) else { break };
        if let Some(size) = style.size {
            return size;
        }
        next = style.based_on.clone();
    }
    styles.get(DEFAULT_STYLE).and_then(|s| s.size).unwrap_or(22)
}

/// How many steps of a lowered voice (the editor's: 85 %, 72 %, 61 %) a size is below the size of the text: 0 when it is not (or hardly) smaller.
fn lowered_steps(size: u32, base: u32) -> u8 {
    let ratio = f64::from(size) / f64::from(base.max(1));
    if ratio >= 0.93 {
        return 0;
    }
    ((ratio.ln() / 0.85f64.ln()).round() as i64).clamp(1, 3) as u8
}

/// The names of a style and of those it is based on.
fn chain(styles: &Styles, id: &str) -> Vec<String> {
    let mut names = Vec::new();
    let mut next = Some(id.to_string());
    while let Some(id) = next {
        let Some(style) = styles.get(&id) else { break };
        if names.len() > 12 {
            break; // (a style that is based on itself)
        }
        names.push(if style.name.is_empty() { id.clone() } else { style.name.clone() });
        next = style.based_on.clone();
    }
    names
}

/// Bold or italic from a style, looking in the styles it is based on when it does not say.
fn inherited(styles: &Styles, id: &str, pick: fn(&Style) -> Option<bool>) -> Option<bool> {
    let mut next = Some(id.to_string());
    for _ in 0..12 {
        let id = next?;
        let style = styles.get(&id)?;
        if let Some(v) = pick(style) {
            return Some(v);
        }
        next = style.based_on.clone();
    }
    None
}

#[derive(Default)]
struct RunState {
    text: String,
    note: Option<String>,
    bold: Option<bool>,
    italic: Option<bool>,
    superscript: Option<bool>,
    caps: Option<bool>,
    size: Option<u32>,
    style: Option<String>,
    hidden: bool,
    rev: Option<Rev>,
    format_changed: bool,
}

#[derive(Default)]
struct ParaState {
    style: Option<String>,
    /// The list it names itself (`numPr`), and its level.
    num_id: Option<String>,
    ilvl: Option<String>,
    runs: Vec<Run>,
    mark_rev: Option<String>,
    mark_by: Option<String>,
    mark_at: Option<String>,
    format_changed: bool,
    comments: Vec<CommentMark>,
}

/// The lists of `word/numbering.xml`: which list each number is, and whether a level of it is a bullet.
#[derive(Default)]
struct Numbering {
    lists: HashMap<String, String>,
    bullets: HashMap<(String, String), bool>,
}

impl Numbering {
    fn is_bullet(&self, num_id: &str, ilvl: &str) -> bool {
        self.lists.get(num_id).and_then(|a| self.bullets.get(&(a.clone(), ilvl.to_string()))).copied().unwrap_or(false)
    }
}

fn read_numbering(xml: &str) -> Numbering {
    let mut numbering = Numbering::default();
    let mut reader = Reader::from_str(xml);
    let (mut abstract_id, mut level, mut num) = (None::<String>, None::<String>, None::<String>);
    while let Ok(event) = reader.read_event() {
        match event {
            Event::Start(ref e) | Event::Empty(ref e) => match local(e.name()).as_str() {
                "abstractNum" => abstract_id = attr(e, "abstractNumId"),
                "lvl" => level = attr(e, "ilvl"),
                "numFmt" => {
                    if let (Some(a), Some(l)) = (abstract_id.as_ref(), level.as_ref()) {
                        numbering.bullets.entry((a.clone(), l.clone())).or_insert(attr(e, "val").as_deref() == Some("bullet"));
                    }
                }
                "num" => num = attr(e, "numId"),
                "abstractNumId" => {
                    if let (Some(n), Some(a)) = (num.as_ref(), attr(e, "val")) {
                        numbering.lists.insert(n.clone(), a);
                    }
                }
                _ => {}
            },
            Event::End(ref e) => match local(e.name()).as_str() {
                "abstractNum" => abstract_id = None,
                "lvl" => level = None,
                "num" => num = None,
                _ => {}
            },
            Event::Eof => break,
            _ => {}
        }
    }
    numbering
}

/// The list that a style puts its paragraphs in, looking in the styles it is based on.
fn style_numbering(styles: &Styles, id: &str) -> Option<(String, String)> {
    let mut next = Some(id.to_string());
    for _ in 0..12 {
        let style = styles.get(&next?)?;
        if let Some(n) = &style.num_id {
            return Some((n.clone(), style.ilvl.clone().unwrap_or_else(|| "0".into())));
        }
        next = style.based_on.clone();
    }
    None
}

fn is_toc(names: &[String]) -> bool {
    names.first().is_some_and(|n| {
        let n = n.to_lowercase();
        n.starts_with("toc ") || n == "toc heading" || n == "table of contents" || n == "table of figures"
    })
}

fn push_run(runs: &mut Vec<Run>, run: Run) {
    if run.text.is_empty() && run.note.is_none() {
        return;
    }
    match runs.last_mut() {
        Some(last) if last.note.is_none() && run.note.is_none() && last.em == run.em && last.strong == run.strong && last.sup == run.sup && last.scream == run.scream && last.small == run.small && last.rev == run.rev => last.text.push_str(&run.text),
        _ => runs.push(run),
    }
}

/// Reads the paragraph properties until their end: the style, and whether the paragraph is in a list.
fn read_ppr(reader: &mut Reader<&[u8]>, para: &mut ParaState) {
    let mut depth = 1;
    // inside `pPrChange` are the properties the paragraph had before the change: they are not the paragraph's
    let mut old: Option<i32> = None;
    while let Ok(event) = reader.read_event() {
        match event {
            Event::Start(ref e) | Event::Empty(ref e) => {
                let name = local(e.name());
                if old.is_none() && name == "pPrChange" {
                    para.format_changed = true;
                    if matches!(event, Event::Start(_)) {
                        old = Some(depth);
                    }
                } else if old.is_none() {
                    match name.as_str() {
                        "pStyle" => para.style = attr(e, "val"),
                        "numId" => para.num_id = attr(e, "val"),
                        "ilvl" => para.ilvl = attr(e, "val"),
                        // (the mark of the paragraph was inserted or deleted: `<w:rPr><w:ins/></w:rPr>`)
                        "ins" | "del" => {
                            para.mark_rev = Some(name.clone());
                            para.mark_by = attr(e, "author");
                            para.mark_at = attr(e, "date");
                        }
                        _ => {}
                    }
                }
                if matches!(event, Event::Start(_)) {
                    depth += 1;
                }
            }
            Event::End(_) => {
                depth -= 1;
                if old == Some(depth) {
                    old = None;
                }
                if depth == 0 {
                    return;
                }
            }
            Event::Eof => return,
            _ => {}
        }
    }
}

/// Reads the properties of a run until their end.
fn read_rpr(reader: &mut Reader<&[u8]>, run: &mut RunState) {
    let mut depth = 1;
    // inside `rPrChange` is the formatting the run had before the change: it is not the run's
    let mut old: Option<i32> = None;
    while let Ok(event) = reader.read_event() {
        match event {
            Event::Start(ref e) | Event::Empty(ref e) => {
                let name = local(e.name());
                if old.is_none() && name == "rPrChange" {
                    run.format_changed = true;
                    if matches!(event, Event::Start(_)) {
                        old = Some(depth);
                    }
                } else if old.is_none() {
                    match name.as_str() {
                        "b" => run.bold = Some(on(e)),
                        "i" => run.italic = Some(on(e)),
                        "caps" => run.caps = Some(on(e)),
                        "sz" => run.size = attr(e, "val").and_then(|v| v.parse::<u32>().ok()),
                        "vertAlign" => run.superscript = Some(attr(e, "val").as_deref() == Some("superscript")),
                        "rStyle" => run.style = attr(e, "val"),
                        "vanish" => run.hidden = on(e),
                        _ => {}
                    }
                }
                if matches!(event, Event::Start(_)) {
                    depth += 1;
                }
            }
            Event::End(_) => {
                depth -= 1;
                if old == Some(depth) {
                    old = None;
                }
                if depth == 0 {
                    return;
                }
            }
            Event::Eof => return,
            _ => {}
        }
    }
}

/// `revisions`: the tracked changes are read, not accepted: what was inserted and what was deleted are both there, each run
/// saying which it is, who made the change and when. Otherwise the text is the one that reads once they are accepted.
fn read_body(xml: &str, styles: &Styles, numbering: &Numbering, ignored: &mut Ignored, revisions: bool) -> Vec<Para> {
    let mut reader = Reader::from_str(xml);
    let mut paragraphs: Vec<Para> = Vec::new();
    let mut para: Option<ParaState> = None;
    let mut run: Option<RunState> = None;
    let mut in_text = false;
    let mut rev_now: Option<Rev> = None;
    // the starts of ranges met between two paragraphs: they begin the next one
    let mut pending: Vec<CommentMark> = Vec::new();
    let text_width = |runs: &[Run]| runs.iter().map(|r| r.text.encode_utf16().count()).sum::<usize>();

    let finish_run = |run: RunState, para: &mut ParaState| {
        para.format_changed |= run.format_changed;
        if run.hidden {
            return;
        }
        let para_style = para.style.as_deref();
        let resolve = |own: Option<bool>, pick: fn(&Style) -> Option<bool>| {
            own.or_else(|| run.style.as_deref().and_then(|s| inherited(styles, s, pick))).or_else(|| para_style.and_then(|s| inherited(styles, s, pick))).unwrap_or(false)
        };
        let strong = resolve(run.bold, |s| s.bold);
        let em = resolve(run.italic, |s| s.italic);
        let sup = resolve(run.superscript, |s| s.superscript);
        // capitals and a smaller size count from the run and from its character style, not from the style of the paragraph (a title in
        // capitals is the style's doing, not someone shouting)
        let own = |pick: fn(&Style) -> Option<bool>| run.style.as_deref().and_then(|s| inherited(styles, s, pick));
        let scream = run.caps.or_else(|| own(|s| s.caps)).unwrap_or(false);
        let size = run.size.or_else(|| run.style.as_deref().and_then(|s| styles.get(s).and_then(|st| st.size)));
        let small = size.map_or(0, |size| lowered_steps(size, text_size(styles, para_style)));
        push_run(&mut para.runs, Run { text: run.text, em, strong, sup, scream, small, note: None, rev: run.rev.clone() });
        if let Some(note) = run.note {
            push_run(&mut para.runs, Run { text: String::new(), em: false, strong: false, sup: false, scream: false, small: 0, note: Some(note), rev: run.rev });
        }
    };
    let finish_para = |para: ParaState, paragraphs: &mut Vec<Para>, ignored: &mut Ignored| {
        let names = para.style.as_deref().map(|s| chain(styles, s)).unwrap_or_default();
        if is_toc(&names) {
            ignored.toc_paragraphs += 1;
            return;
        }
        let heading_like = names.iter().any(|n| {
            let n = n.to_lowercase();
            n.starts_with("heading") || n == "title"
        });
        // in a list: by a numbering of its own, or by its style; a bullet if the level of the list is one
        let numbered = match (para.num_id.clone(), para.style.as_deref()) {
            (Some(id), _) => Some((id, para.ilvl.clone().unwrap_or_else(|| "0".into()))),
            (None, Some(style)) => style_numbering(styles, style),
            _ => None,
        }
        .filter(|(id, _)| id != "0" && !heading_like);
        let bullet = numbered.as_ref().is_some_and(|(id, ilvl)| numbering.is_bullet(id, ilvl));
        if numbered.is_some() && !bullet {
            ignored.list_paragraphs += 1; // (a numbered list: its text is kept, not its numbers)
        }
        if para.format_changed {
            ignored.format_changes += 1;
        }
        // capitals and smaller sizes are a voice only in a line of dialogue (it starts with a dash): elsewhere they are plain text
        let mut runs = para.runs;
        let text: String = runs.iter().map(|r| r.text.as_str()).collect();
        if !text.trim_start().starts_with(['—', '–', '―']) {
            for r in runs.iter_mut() {
                if r.scream {
                    ignored.screams_outside_dialogue += 1;
                    r.scream = false;
                }
                if r.small > 0 {
                    ignored.lowered_outside_dialogue += 1;
                    r.small = 0;
                }
            }
        }
        paragraphs.push(Para { styles: names, runs, bullet, mark_rev: para.mark_rev, mark_by: para.mark_by, mark_at: para.mark_at, comments: para.comments });
    };

    while let Ok(event) = reader.read_event() {
        match event {
            Event::Start(ref e) | Event::Empty(ref e) => {
                let start = matches!(event, Event::Start(_));
                let name = local(e.name());
                match name.as_str() {
                    // review mode, when the revisions are wanted: the runs inside are read, each marked with its change
                    "del" | "moveFrom" | "ins" | "moveTo" if revisions => {
                        if start {
                            let kind = if matches!(name.as_str(), "del" | "moveFrom") { "del" } else { "ins" };
                            rev_now = Some(Rev { kind: kind.into(), author: attr(e, "author").unwrap_or_default(), date: attr(e, "date").unwrap_or_default() });
                        }
                    }
                    // what the import leaves aside: counted, and not read
                    "tbl" | "drawing" | "pict" | "object" | "AlternateContent" | "sectPr" | "del" | "moveFrom" | "txbxContent" => {
                        match name.as_str() {
                            "tbl" => ignored.tables += 1,
                            "drawing" | "pict" | "object" | "AlternateContent" => ignored.images += 1,
                            "del" | "moveFrom" => ignored.deletions += 1,
                            _ => {}
                        }
                        if start {
                            let end = e.name().as_ref().to_string();
                            let _ = reader.read_to_end(QName(&end));
                        }
                    }
                    "ins" | "moveTo" => ignored.insertions += 1,
                    "commentRangeStart" | "commentRangeEnd" => {
                        if let Some(id) = attr(e, "id") {
                            let end = name == "commentRangeEnd";
                            if let Some(p) = para.as_mut() {
                                let at = text_width(&p.runs);
                                p.comments.push(CommentMark { id, end, at });
                            } else if !end {
                                pending.push(CommentMark { id, end, at: 0 });
                            } else if let Some(last) = paragraphs.last_mut() {
                                let at = text_width(&last.runs);
                                last.comments.push(CommentMark { id, end, at }); // (the range ends after the paragraph: at its end)
                            }
                        }
                    }
                    "p" => {
                        if start {
                            para = Some(ParaState { comments: std::mem::take(&mut pending), ..Default::default() });
                        } else {
                            paragraphs.push(Para { comments: std::mem::take(&mut pending), ..Default::default() });
                        }
                    }
                    "pPr" if start => {
                        if let Some(p) = para.as_mut() {
                            read_ppr(&mut reader, p);
                        }
                    }
                    "r" if start => run = Some(RunState { rev: rev_now.clone(), ..Default::default() }),
                    "rPr" if start => {
                        if let Some(r) = run.as_mut() {
                            read_rpr(&mut reader, r);
                        }
                    }
                    "t" | "delText" if start => in_text = true,
                    "tab" | "cr" => {
                        if let Some(r) = run.as_mut() {
                            r.text.push(' ');
                        }
                    }
                    "br" => {
                        // a line break inside a paragraph becomes a space; a page or column break is nothing
                        if let Some(r) = run.as_mut() {
                            if !matches!(attr(e, "type").as_deref(), Some("page" | "column")) {
                                r.text.push(' ');
                            }
                        }
                    }
                    "noBreakHyphen" => {
                        if let Some(r) = run.as_mut() {
                            r.text.push('\u{2011}');
                        }
                    }
                    "footnoteReference" => {
                        ignored.footnotes += 1;
                        if let (Some(r), Some(id)) = (run.as_mut(), attr(e, "id")) {
                            r.note = Some(id);
                        }
                    }
                    "endnoteReference" => {
                        ignored.endnotes += 1;
                        if let (Some(r), Some(id)) = (run.as_mut(), attr(e, "id")) {
                            r.note = Some(format!("e{id}"));
                        }
                    }
                    "commentReference" => ignored.comments += 1,
                    _ => {}
                }
            }
            Event::End(ref e) => match local(e.name()).as_str() {
                "t" | "delText" => in_text = false,
                "ins" | "del" | "moveFrom" | "moveTo" => rev_now = None,
                "r" => {
                    if let (Some(r), Some(p)) = (run.take(), para.as_mut()) {
                        finish_run(r, p);
                    }
                }
                "p" => {
                    if let Some(p) = para.take() {
                        finish_para(p, &mut paragraphs, ignored);
                    }
                }
                _ => {}
            },
            Event::Text(ref t) if in_text => {
                if let Some(r) = run.as_mut() {
                    r.text.push_str(&t.xml10_content());
                }
            }
            Event::CData(ref t) if in_text => {
                if let Some(r) = run.as_mut() {
                    r.text.push_str(t);
                }
            }
            Event::GeneralRef(ref r) if in_text => {
                let text = match r.resolve_char_ref() {
                    Ok(Some(c)) => Some(c.to_string()),
                    _ => match r.as_ref() {
                        "amp" => Some("&".into()),
                        "lt" => Some("<".into()),
                        "gt" => Some(">".into()),
                        "quot" => Some("\"".into()),
                        "apos" => Some("'".into()),
                        _ => None,
                    },
                };
                if let (Some(text), Some(run)) = (text, run.as_mut()) {
                    run.text.push_str(&text);
                }
            }
            Event::Eof => break,
            _ => {}
        }
    }
    paragraphs
}

/// The comments of `word/comments.xml`, with the threads and the state of `word/commentsExtended.xml` (Word 2013 and later; without
/// it, every comment is one of its own and open). A reply names the paragraph of the comment it answers: its id is looked for.
fn read_comments(xml: &str, extended: Option<&str>) -> Vec<WordComment> {
    struct Raw {
        comment: WordComment,
        para_id: Option<String>,
    }
    let mut raws: Vec<Raw> = Vec::new();
    let mut reader = Reader::from_str(xml);
    let mut current: Option<Raw> = None;
    let mut lines: Vec<String> = Vec::new();
    let mut in_text = false;
    while let Ok(event) = reader.read_event() {
        match event {
            Event::Start(ref e) | Event::Empty(ref e) => {
                let start = matches!(event, Event::Start(_));
                match local(e.name()).as_str() {
                    "comment" if start => {
                        let comment = WordComment { id: attr(e, "id").unwrap_or_default(), author: attr(e, "author").unwrap_or_default(), date: attr(e, "date").unwrap_or_default(), ..Default::default() };
                        current = Some(Raw { comment, para_id: None });
                        lines.clear();
                    }
                    "p" if current.is_some() => {
                        if let Some(raw) = current.as_mut() {
                            raw.para_id = attr(e, "paraId"); // (the last paragraph's is the one kept)
                        }
                        lines.push(String::new());
                    }
                    "t" if start => in_text = true,
                    "tab" | "br" | "cr" => {
                        if let Some(line) = lines.last_mut() {
                            line.push(' ');
                        }
                    }
                    _ => {}
                }
            }
            Event::End(ref e) => match local(e.name()).as_str() {
                "t" => in_text = false,
                "comment" => {
                    if let Some(mut raw) = current.take() {
                        raw.comment.text = lines.join("\n").trim().to_string();
                        raws.push(raw);
                    }
                }
                _ => {}
            },
            Event::Text(ref t) if in_text => {
                if let Some(line) = lines.last_mut() {
                    line.push_str(&t.xml10_content());
                }
            }
            Event::GeneralRef(ref r) if in_text => {
                let text = match r.resolve_char_ref() {
                    Ok(Some(c)) => Some(c.to_string()),
                    _ => match r.as_ref() {
                        "amp" => Some("&".into()),
                        "lt" => Some("<".into()),
                        "gt" => Some(">".into()),
                        "quot" => Some("\"".into()),
                        "apos" => Some("'".into()),
                        _ => None,
                    },
                };
                if let (Some(text), Some(line)) = (text, lines.last_mut()) {
                    line.push_str(&text);
                }
            }
            Event::Eof => break,
            _ => {}
        }
    }
    // the threads: paragraph id -> (the paragraph id it answers, resolved)
    let mut threads: HashMap<String, (Option<String>, bool)> = HashMap::new();
    if let Some(extended) = extended {
        let mut reader = Reader::from_str(extended);
        while let Ok(event) = reader.read_event() {
            match event {
                Event::Start(ref e) | Event::Empty(ref e) if local(e.name()) == "commentEx" => {
                    if let Some(id) = attr(e, "paraId") {
                        threads.insert(id, (attr(e, "paraIdParent"), matches!(attr(e, "done").as_deref(), Some("1" | "true"))));
                    }
                }
                Event::Eof => break,
                _ => {}
            }
        }
    }
    let id_of_para: HashMap<String, String> = raws.iter().filter_map(|r| r.para_id.clone().map(|p| (p, r.comment.id.clone()))).collect();
    raws.into_iter()
        .map(|raw| {
            let mut comment = raw.comment;
            if let Some((parent, done)) = raw.para_id.as_ref().and_then(|p| threads.get(p)) {
                comment.parent = parent.as_ref().and_then(|p| id_of_para.get(p)).cloned().filter(|id| *id != comment.id);
                comment.done = *done;
            }
            comment
        })
        .collect()
}

/// The notes of `word/footnotes.xml` or `word/endnotes.xml`: for each one its number (with `prefix` before it) and its paragraphs.
/// The separators that Word keeps in the same file are not notes.
fn read_notes(xml: &str, styles: &Styles, prefix: &str, into: &mut HashMap<String, Vec<Para>>, revisions: bool) {
    let numbering = Numbering::default(); // (a list in a note is only text)
    let mut reader = Reader::from_str(xml);
    while let Ok(event) = reader.read_event() {
        match event {
            Event::Start(ref e) if local(e.name()) == "footnote" || local(e.name()) == "endnote" => {
                let id = attr(e, "id");
                let kind = attr(e, "type");
                let end = e.name().as_ref().to_string();
                let Ok(span) = reader.read_to_end(QName(&end)) else { return };
                if matches!(kind.as_deref(), None | Some("normal")) {
                    if let Some(id) = id {
                        let mut ignored = Ignored::default();
                        let inner = &xml[span.start as usize..span.end as usize];
                        into.insert(format!("{prefix}{id}"), read_body(inner, styles, &numbering, &mut ignored, revisions));
                    }
                }
            }
            Event::Eof => return,
            _ => {}
        }
    }
}

/// Reads a small UTF-8 text file (a file of correspondence of styles, B29): no more than a megabyte, without its byte order mark.
pub fn read_text_file(path: &Path) -> Result<String, AppError> {
    let bytes = std::fs::read(path)?;
    if bytes.len() > 1_000_000 {
        return Err(AppError::new("too-big", "This file is too big to be a file of correspondence of styles."));
    }
    let text = String::from_utf8(bytes).map_err(|_| AppError::new("not-utf8", "This file is not a UTF-8 text file."))?;
    Ok(text.strip_prefix('\u{feff}').map(str::to_string).unwrap_or(text))
}

/// Reads a `.docx`: its paragraphs, their styles and their text (the tracked changes accepted).
pub fn read_docx(path: &Path) -> Result<DocxModel, AppError> {
    read_docx_with(path, false)
}

/// Reads a `.docx` with its tracked changes: the paragraphs, and in them the runs that were inserted or deleted (who, when).
pub fn read_docx_revisions(path: &Path) -> Result<DocxModel, AppError> {
    read_docx_with(path, true)
}

fn read_docx_with(path: &Path, revisions: bool) -> Result<DocxModel, AppError> {
    let file = File::open(path)?;
    let mut zip = zip::ZipArchive::new(file).map_err(|_| AppError::new("not-docx", "This file is not a Word document (.docx). An older .doc file must be saved as .docx first."))?;
    let document = read_part(&mut zip, "word/document.xml").ok_or_else(|| AppError::new("not-docx", "This file is not a Word document (.docx): it has no text."))?;
    let (styles, language) = read_styles(&read_part(&mut zip, "word/styles.xml").unwrap_or_default());

    let mut ignored = Ignored::default();
    ignored.headers_and_footers = zip.file_names().filter(|n| (n.starts_with("word/header") || n.starts_with("word/footer")) && n.ends_with(".xml")).count();
    let numbering = read_part(&mut zip, "word/numbering.xml").map(|xml| read_numbering(&xml)).unwrap_or_default();
    let paragraphs = read_body(&document, &styles, &numbering, &mut ignored, revisions);
    let mut notes = HashMap::new();
    if let Some(xml) = read_part(&mut zip, "word/footnotes.xml") {
        read_notes(&xml, &styles, "", &mut notes, revisions);
    }
    if let Some(xml) = read_part(&mut zip, "word/endnotes.xml") {
        read_notes(&xml, &styles, "e", &mut notes, revisions);
    }

    let comments = match read_part(&mut zip, "word/comments.xml") {
        Some(xml) => read_comments(&xml, read_part(&mut zip, "word/commentsExtended.xml").as_deref()),
        None => Vec::new(),
    };

    let mut counts: HashMap<String, usize> = HashMap::new();
    for p in &paragraphs {
        *counts.entry(p.styles.first().cloned().unwrap_or_else(|| "Normal".into())).or_default() += 1;
    }
    let mut styles: Vec<StyleCount> = counts.into_iter().map(|(name, count)| StyleCount { name, count }).collect();
    styles.sort_by(|a, b| b.count.cmp(&a.count).then(a.name.cmp(&b.name)));
    Ok(DocxModel { language, paragraphs, notes, styles, ignored, comments })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::tempdir;
    use zip::write::SimpleFileOptions;

    const STYLES: &str = r#"<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Titre2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:rPr><w:b/></w:rPr></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Prologue"><w:name w:val="Prologue/Épilogue"/><w:basedOn w:val="Titre2"/></w:style>
<w:style w:type="paragraph" w:styleId="Ecrits"><w:name w:val="Écrits tiers"/><w:basedOn w:val="Normal"/><w:rPr><w:i/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TM1"><w:name w:val="toc 1"/><w:basedOn w:val="Normal"/></w:style>
<w:style w:type="character" w:styleId="Fort"><w:name w:val="Strong"/><w:rPr><w:b/></w:rPr></w:style><w:style w:type="character" w:styleId="Expo"><w:name w:val="Superscript"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Puce"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style>
</w:styles>"#;

    const NUMBERING: &str = r#"<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum>
<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>"#;

    fn docx(body: &str) -> (tempfile::TempDir, std::path::PathBuf) {
        docx_with_notes(body, None, None)
    }

    fn docx_with_notes(body: &str, footnotes: Option<&str>, endnotes: Option<&str>) -> (tempfile::TempDir, std::path::PathBuf) {
        docx_with_parts(body, footnotes, endnotes, None)
    }

    fn docx_with_parts(body: &str, footnotes: Option<&str>, endnotes: Option<&str>, numbering: Option<&str>) -> (tempfile::TempDir, std::path::PathBuf) {
        let dir = tempdir().unwrap();
        let path = dir.path().join("test.docx");
        let mut zip = zip::ZipWriter::new(File::create(&path).unwrap());
        let options = SimpleFileOptions::default();
        zip.start_file("word/document.xml", options).unwrap();
        write!(zip, r#"<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="x"><w:body>{body}</w:body></w:document>"#).unwrap();
        zip.start_file("word/styles.xml", options).unwrap();
        zip.write_all(STYLES.as_bytes()).unwrap();
        zip.start_file("word/header1.xml", options).unwrap();
        zip.write_all(b"<w:hdr/>").unwrap();
        if let Some(numbering) = numbering {
            zip.start_file("word/numbering.xml", options).unwrap();
            zip.write_all(numbering.as_bytes()).unwrap();
        }
        for (name, root, notes) in [("word/footnotes.xml", "footnotes", footnotes), ("word/endnotes.xml", "endnotes", endnotes)] {
            if let Some(notes) = notes {
                zip.start_file(name, options).unwrap();
                write!(zip, r#"<w:{root} xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">{notes}</w:{root}>"#).unwrap();
            }
        }
        zip.finish().unwrap();
        (dir, path)
    }

    fn docx_with_comments(body: &str, comments: &str, extended: Option<&str>) -> (tempfile::TempDir, std::path::PathBuf) {
        let dir = tempdir().unwrap();
        let path = dir.path().join("test.docx");
        let mut zip = zip::ZipWriter::new(File::create(&path).unwrap());
        let options = SimpleFileOptions::default();
        zip.start_file("word/document.xml", options).unwrap();
        write!(zip, r#"<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>{body}</w:body></w:document>"#).unwrap();
        zip.start_file("word/comments.xml", options).unwrap();
        write!(zip, r#"<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml">{comments}</w:comments>"#).unwrap();
        if let Some(extended) = extended {
            zip.start_file("word/commentsExtended.xml", options).unwrap();
            write!(zip, r#"<w15:commentsEx xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml">{extended}</w15:commentsEx>"#).unwrap();
        }
        zip.finish().unwrap();
        (dir, path)
    }

    fn p(style: Option<&str>, runs: &str) -> String {
        let ppr = style.map(|s| format!(r#"<w:pPr><w:pStyle w:val="{s}"/></w:pPr>"#)).unwrap_or_default();
        format!("<w:p>{ppr}{runs}</w:p>")
    }

    #[test]
    fn it_reads_the_paragraphs_with_the_names_of_their_styles_and_the_language() {
        let (_dir, path) = docx(&(p(Some("Prologue"), "<w:r><w:t>Prologue</w:t></w:r>") + &p(None, "<w:r><w:t>Un texte.</w:t></w:r>")));
        let model = read_docx(&path).unwrap();
        assert_eq!(model.language.as_deref(), Some("fr-FR"));
        assert_eq!(model.paragraphs[0].styles, ["Prologue/Épilogue", "heading 2", "Normal"]);
        assert!(model.paragraphs[1].styles.is_empty());
        assert_eq!(model.paragraphs[1].runs, [Run { text: "Un texte.".into(), em: false, strong: false, sup: false, scream: false, small: 0, note: None, rev: None }]);
        assert_eq!(model.styles.iter().map(|s| (s.name.as_str(), s.count)).collect::<Vec<_>>(), [("Normal", 1), ("Prologue/Épilogue", 1)]);
        assert_eq!(model.ignored.headers_and_footers, 1);
    }

    #[test]
    fn it_keeps_bold_and_italic_from_the_run_the_character_style_and_the_paragraph_style() {
        let runs = r#"<w:r><w:t xml:space="preserve">a </w:t></w:r><w:r><w:rPr><w:b/><w:i/></w:rPr><w:t>b</w:t></w:r><w:r><w:rPr><w:rStyle w:val="Fort"/></w:rPr><w:t> c</w:t></w:r><w:r><w:rPr><w:b w:val="0"/></w:rPr><w:t> d</w:t></w:r>"#;
        let (_dir, path) = docx(&(p(None, runs) + &p(Some("Ecrits"), "<w:r><w:t>lettre</w:t></w:r>")));
        let model = read_docx(&path).unwrap();
        let flags = |i: usize| model.paragraphs[i].runs.iter().map(|r| (r.text.as_str(), r.em, r.strong)).collect::<Vec<_>>();
        assert_eq!(flags(0), [("a ", false, false), ("b", true, true), (" c", false, true), (" d", false, false)]);
        assert_eq!(flags(1), [("lettre", true, false)]); // italic by the style of the paragraph
    }

    #[test]
    fn it_keeps_a_superscript_from_the_run_and_from_its_character_style() {
        let runs = r#"<w:r><w:t xml:space="preserve">Le 1</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>er</w:t></w:r><w:r><w:t xml:space="preserve"> et XIV</w:t></w:r><w:r><w:rPr><w:rStyle w:val="Expo"/></w:rPr><w:t>e</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="baseline"/></w:rPr><w:t>.</w:t></w:r>"#;
        let (_dir, path) = docx(&p(None, runs));
        let model = read_docx(&path).unwrap();
        let flags = model.paragraphs[0].runs.iter().map(|r| (r.text.as_str(), r.sup)).collect::<Vec<_>>();
        // (the style "Expo" of the test document says superscript)
        assert_eq!(flags, [("Le 1", false), ("er", true), (" et XIV", false), ("e", true), (".", false)]);
    }

    #[test]
    fn capitals_and_smaller_sizes_are_a_voice_in_a_line_of_dialogue_only() {
        let caps = r#"<w:r><w:rPr><w:caps/></w:rPr><w:t>NON</w:t></w:r>"#;
        let sizes = |size: u32, text: &str| format!(r#"<w:r><w:rPr><w:sz w:val="{size}"/><w:szCs w:val="{size}"/></w:rPr><w:t>{text}</w:t></w:r>"#);
        let dialogue = format!(
            r#"<w:r><w:t xml:space="preserve">— Pas </w:t></w:r>{caps}<w:r><w:t xml:space="preserve">, dit-il, </w:t></w:r>{}{}{}{}{}"#,
            sizes(19, "non "),
            sizes(16, "non "),
            sizes(13, "non "),
            sizes(8, "non "),
            sizes(22, "fin")
        );
        let narration = format!(r#"<w:r><w:t xml:space="preserve">Il cria </w:t></w:r>{caps}{}"#, sizes(16, " bas"));
        let (_dir, path) = docx(&(p(None, &dialogue) + &p(None, &narration)));
        let model = read_docx(&path).unwrap();
        let flags = |i: usize| model.paragraphs[i].runs.iter().map(|r| (r.text.as_str(), r.scream, r.small)).collect::<Vec<_>>();
        assert_eq!(
            flags(0),
            [("— Pas ", false, 0), ("NON", true, 0), (", dit-il, ", false, 0), ("non ", false, 1), ("non ", false, 2), ("non non ", false, 3), ("fin", false, 0)] // (the two runs at the lowest step are one)
        );
        // (outside a line of dialogue the same formatting is plain text, and the report counts it)
        assert_eq!(flags(1), [("Il cria ", false, 0), ("NON", false, 0), (" bas", false, 0)]);
        assert_eq!((model.ignored.screams_outside_dialogue, model.ignored.lowered_outside_dialogue), (1, 1));
    }

    #[test]
    fn the_comments_are_read_with_their_ranges_their_threads_and_their_state() {
        // "Il dit " (7) then the words, in a range that ends at 15; a second range that starts in a paragraph and ends in the next
        let body = concat!(
            r#"<w:p><w:r><w:t xml:space="preserve">Il dit </w:t></w:r><w:commentRangeStart w:id="0"/><w:commentRangeStart w:id="1"/><w:r><w:t>tout bas</w:t></w:r><w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r><w:commentRangeEnd w:id="1"/><w:r><w:commentReference w:id="1"/></w:r><w:r><w:t>.</w:t></w:r></w:p>"#,
            r#"<w:p><w:r><w:t xml:space="preserve">Un </w:t></w:r><w:commentRangeStart w:id="2"/><w:r><w:t>mot</w:t></w:r></w:p>"#,
            r#"<w:p><w:r><w:t>suite</w:t></w:r><w:commentRangeEnd w:id="2"/><w:r><w:commentReference w:id="2"/></w:r></w:p>"#
        );
        let comments = concat!(
            r#"<w:comment w:id="0" w:author="Marie" w:date="2026-10-05T08:00:00Z"><w:p w14:paraId="0000000A"><w:r><w:t>Plus &amp; fort</w:t></w:r></w:p><w:p w14:paraId="0000000B"><w:r><w:t>Deux lignes</w:t></w:r></w:p></w:comment>"#,
            r#"<w:comment w:id="1" w:author="Paul" w:date="2026-10-06T09:00:00Z"><w:p w14:paraId="0000000C"><w:r><w:t>Oui</w:t></w:r></w:p></w:comment>"#,
            r#"<w:comment w:id="2" w:author="Marie" w:date="2026-10-07T10:00:00Z"><w:p w14:paraId="0000000D"><w:r><w:t>Seul</w:t></w:r></w:p></w:comment>"#
        );
        let extended = concat!(
            r#"<w15:commentEx w15:paraId="0000000B" w15:done="1"/>"#,
            r#"<w15:commentEx w15:paraId="0000000C" w15:paraIdParent="0000000B" w15:done="1"/>"#,
            r#"<w15:commentEx w15:paraId="0000000D" w15:done="0"/>"#
        );
        let (_dir, path) = docx_with_comments(body, comments, Some(extended));
        let model = read_docx(&path).unwrap();
        let mark = |id: &str, end: bool, at: usize| CommentMark { id: id.into(), end, at };
        assert_eq!(model.paragraphs[0].comments, [mark("0", false, 7), mark("1", false, 7), mark("0", true, 15), mark("1", true, 15)]);
        assert_eq!(model.paragraphs[1].comments, [mark("2", false, 3)]);
        assert_eq!(model.paragraphs[2].comments, [mark("2", true, 5)]);
        assert_eq!(model.comments.len(), 3);
        assert_eq!((model.comments[0].author.as_str(), model.comments[0].text.as_str(), model.comments[0].done), ("Marie", "Plus & fort
Deux lignes", true));
        assert_eq!(model.comments[0].parent, None);
        assert_eq!((model.comments[1].parent.as_deref(), model.comments[1].done), (Some("0"), true));
        assert!(!model.comments[2].done);
        assert_eq!(model.ignored.comments, 3); // (still counted: they are also the ones the import has met)

        // without the file of the threads: every comment is its own, and open
        let (_dir, path) = docx_with_comments(body, comments, None);
        let model = read_docx(&path).unwrap();
        assert!(model.comments.iter().all(|c| c.parent.is_none() && !c.done));
    }

    #[test]
    fn the_revisions_are_read_with_their_author_and_date_when_they_are_wanted() {
        let runs = r#"<w:r><w:t xml:space="preserve">Avant </w:t></w:r><w:del w:id="2" w:author="Marie" w:date="2026-10-01T10:00:00Z"><w:r><w:delText>vieux</w:delText></w:r></w:del><w:ins w:id="1" w:author="Marie" w:date="2026-10-01T10:00:00Z"><w:r><w:rPr><w:i/></w:rPr><w:t>neuf</w:t></w:r></w:ins><w:r><w:t xml:space="preserve"> fin</w:t></w:r>"#;
        let split = r#"<w:p><w:pPr><w:rPr><w:ins w:id="9" w:author="Marie" w:date="2026-10-01T10:00:00Z"/></w:rPr></w:pPr><w:r><w:t>Coupé</w:t></w:r></w:p>"#;
        let changed = r#"<w:p><w:pPr><w:pStyle w:val="Titre2"/><w:pPrChange w:id="5" w:author="M"><w:pPr><w:pStyle w:val="Ecrits"/></w:pPr></w:pPrChange></w:pPr><w:r><w:rPr><w:b/><w:rPrChange w:id="6" w:author="M"><w:rPr><w:i/></w:rPr></w:rPrChange></w:rPr><w:t>Titre</w:t></w:r></w:p>"#;
        let (_dir, path) = docx(&format!("<w:p>{runs}</w:p>{split}{changed}"));
        let model = read_docx_revisions(&path).unwrap();
        let rev = |kind: &str| Some(Rev { kind: kind.into(), author: "Marie".into(), date: "2026-10-01T10:00:00Z".into() });
        let seen: Vec<(&str, bool, Option<String>)> = model.paragraphs[0].runs.iter().map(|r| (r.text.as_str(), r.em, r.rev.as_ref().map(|v| v.kind.clone()))).collect();
        assert_eq!(seen, [("Avant ", false, None), ("vieux", false, Some("del".into())), ("neuf", true, Some("ins".into())), (" fin", false, None)]);
        assert_eq!(model.paragraphs[0].runs[1].rev, rev("del"));
        assert_eq!(model.paragraphs[1].mark_rev.as_deref(), Some("ins"));
        assert_eq!(model.paragraphs[1].mark_by.as_deref(), Some("Marie"));
        assert_eq!(model.paragraphs[1].mark_at.as_deref(), Some("2026-10-01T10:00:00Z"));
        // the old properties of a change of formatting are not the paragraph's, nor the run's; the change is counted
        assert_eq!(model.paragraphs[2].styles.first().map(String::as_str), Some("heading 2"));
        assert!(model.paragraphs[2].runs[0].strong && !model.paragraphs[2].runs[0].em);
        assert_eq!(model.ignored.format_changes, 1);
        // read as before, the same document is the accepted text, with no mark of any change
        let accepted = read_docx(&path).unwrap();
        assert_eq!(accepted.paragraphs[0].runs.iter().map(|r| r.text.as_str()).collect::<String>(), "Avant neuf fin");
        assert!(accepted.paragraphs[0].runs.iter().all(|r| r.rev.is_none()));
    }

    #[test]
    fn it_takes_the_text_as_it_reads_with_the_tracked_changes_accepted() {
        let runs = r#"<w:r><w:t>Avant </w:t></w:r><w:ins w:id="1"><w:r><w:t>ajout</w:t></w:r></w:ins><w:del w:id="2"><w:r><w:delText> supprimé</w:delText></w:r></w:del><w:r><w:t> fin</w:t></w:r>"#;
        let (_dir, path) = docx(&p(None, runs));
        let model = read_docx(&path).unwrap();
        assert_eq!(model.paragraphs[0].runs[0].text, "Avant ajout fin");
        assert_eq!((model.ignored.insertions, model.ignored.deletions), (1, 1));
    }

    #[test]
    fn a_tab_and_a_line_break_become_a_space_and_a_page_break_nothing() {
        let runs = r#"<w:r><w:tab/><w:t>a</w:t><w:br/><w:t>b</w:t><w:br w:type="page"/><w:t>c &amp; d</w:t></w:r>"#;
        let (_dir, path) = docx(&p(None, runs));
        assert_eq!(read_docx(&path).unwrap().paragraphs[0].runs[0].text, " a bc & d");
    }

    #[test]
    fn it_leaves_aside_tables_images_lists_contents_and_notes_and_counts_them() {
        let body = p(Some("TM1"), "<w:r><w:t>Chapitre 1 .... 3</w:t></w:r>")
            + "<w:tbl><w:tr><w:tc><w:p><w:r><w:t>cellule</w:t></w:r></w:p></w:tc></w:tr></w:tbl>"
            + &p(None, r#"<w:r><w:drawing><wp:inline xmlns:wp="x"/></w:drawing></w:r><w:r><w:t>Avec image</w:t></w:r><w:r><w:footnoteReference w:id="2"/></w:r><w:r><w:commentReference w:id="0"/></w:r>"#)
            + r#"<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="3"/></w:numPr></w:pPr><w:r><w:t>Une puce</w:t></w:r></w:p>"#;
        let (_dir, path) = docx(&body);
        let model = read_docx(&path).unwrap();
        let texts: Vec<String> = model.paragraphs.iter().map(|p| p.runs.iter().map(|r| r.text.clone()).collect()).collect();
        assert_eq!(texts, ["Avec image", "Une puce"]);
        let i = &model.ignored;
        assert_eq!((i.toc_paragraphs, i.tables, i.images, i.footnotes, i.comments, i.list_paragraphs), (1, 1, 1, 1, 1, 1));
    }

    /// A real document, to see what is read from it: `PV_DOCX=C:\…\book.docx cargo test --lib reads_a_real_document -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn reads_a_real_document() {
        let Ok(path) = std::env::var("PV_DOCX") else { return };
        let model = read_docx(Path::new(&path)).unwrap();
        println!("language {:?}, {} paragraphs ({} bullets), ignored {:?}", model.language, model.paragraphs.len(), model.paragraphs.iter().filter(|p| p.bullet).count(), model.ignored);
        for s in model.styles.iter().take(12) {
            println!("  {:>5}  {}", s.count, s.name);
        }
    }

    /// The model read from a real document, as the interface receives it, written as JSON (to try the reading of the comments on it):
    /// `PV_DOCX=C:\…\book.docx PV_OUT=C:\…\model.json cargo test --lib dumps_a_real_document -- --ignored`.
    #[test]
    #[ignore]
    fn dumps_a_real_document() {
        let (Ok(path), Ok(out)) = (std::env::var("PV_DOCX"), std::env::var("PV_OUT")) else { return };
        let model = read_docx_revisions(Path::new(&path)).unwrap();
        std::fs::write(out, serde_json::to_string(&model).unwrap()).unwrap();
    }

    #[test]
    fn the_calls_of_the_notes_are_in_the_text_and_the_notes_are_read_with_their_emphasis() {
        let body = p(None, r#"<w:r><w:t>Un mot</w:t></w:r><w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="2"/></w:r><w:r><w:t xml:space="preserve"> puis</w:t></w:r><w:r><w:endnoteReference w:id="1"/></w:r>"#);
        let footnotes = r#"<w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:t>----</w:t></w:r></w:p></w:footnote>
<w:footnote w:id="2"><w:p><w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> Voir </w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t>ailleurs</w:t></w:r></w:p><w:p><w:r><w:t>Second paragraphe.</w:t></w:r></w:p></w:footnote>"#;
        let endnotes = r#"<w:endnote w:id="1"><w:p><w:r><w:endnoteRef/></w:r><w:r><w:t xml:space="preserve"> Fin.</w:t></w:r></w:p></w:endnote>"#;
        let (_dir, path) = docx_with_notes(&body, Some(footnotes), Some(endnotes));
        let model = read_docx(&path).unwrap();
        let calls: Vec<(String, Option<String>)> = model.paragraphs[0].runs.iter().map(|r| (r.text.clone(), r.note.clone())).collect();
        assert_eq!(calls, [("Un mot".to_string(), None), (String::new(), Some("2".to_string())), (" puis".to_string(), None), (String::new(), Some("e1".to_string()))]);
        assert_eq!(model.notes.len(), 2); // (the separator is not a note)
        let texts = |key: &str| model.notes[key].iter().map(|p| p.runs.iter().map(|r| format!("{}{}", r.text, if r.em { "*" } else { "" })).collect::<String>()).collect::<Vec<_>>();
        assert_eq!(texts("2"), [" Voir ailleurs*", "Second paragraphe."]);
        assert_eq!(texts("e1"), [" Fin."]);
    }

    #[test]
    fn the_items_of_a_list_of_bullets_are_told_from_a_numbered_list() {
        let list = |style: Option<&str>, num: Option<(&str, &str)>, text: &str| {
            let ppr = format!(
                "<w:pPr>{}{}</w:pPr>",
                style.map(|s| format!(r#"<w:pStyle w:val="{s}"/>"#)).unwrap_or_default(),
                num.map(|(id, lvl)| format!(r#"<w:numPr><w:ilvl w:val="{lvl}"/><w:numId w:val="{id}"/></w:numPr>"#)).unwrap_or_default()
            );
            format!("<w:p>{ppr}<w:r><w:t>{text}</w:t></w:r></w:p>")
        };
        let body = list(None, Some(("1", "0")), "puce") // a bullet, by its own numbering
            + &list(Some("Puce"), None, "puce du style") // a bullet, by its style
            + &list(None, Some(("2", "0")), "numérotée") // a numbered list
            + &list(None, Some(("1", "1")), "niveau deux") // the level of this list that is numbered
            + &list(None, Some(("0", "0")), "plus de liste") // numId 0: not in a list
            + &list(None, None, "texte");
        let (_dir, path) = docx_with_parts(&body, None, None, Some(NUMBERING));
        let model = read_docx(&path).unwrap();
        assert_eq!(model.paragraphs.iter().map(|p| p.bullet).collect::<Vec<_>>(), [true, true, false, false, false, false]);
        assert_eq!(model.ignored.list_paragraphs, 2); // (the two that are in a numbered list)
    }

    #[test]
    fn a_file_that_is_not_a_docx_is_refused() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("x.docx");
        std::fs::write(&path, "pas un zip").unwrap();
        assert_eq!(read_docx(&path).unwrap_err().code, "not-docx");
    }

    #[test]
    fn a_file_of_correspondence_is_read_without_its_byte_order_mark_and_only_as_utf8() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("styles.yaml");
        std::fs::write(&path, "\u{feff}chapter: [\"Titre 2\"]\n").unwrap();
        assert_eq!(read_text_file(&path).unwrap(), "chapter: [\"Titre 2\"]\n");
        std::fs::write(&path, [0xff, 0xfe, 0x41]).unwrap();
        assert_eq!(read_text_file(&path).unwrap_err().code, "not-utf8");
    }
}
