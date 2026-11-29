//! `personal-vision --cli …`: the commands Claude (through the skill) runs to talk to a project without
//! writing the exchange files by hand (PROTOCOLE-IA.md, §6). Nothing here opens a window or touches a
//! chapter: it sets and lifts the lock, reads the acknowledgement, and checks a draft of proposals against
//! the real text before depositing it, so that Claude learns of a mistake before the author sees it.
//!
//! Exit codes: 0 done, 1 could not be done (message on stderr), 2 the draft has problems (listed on
//! stdout; nothing was deposited), 3 the author took the text back (Claude must stop).

use crate::error::AppError;
use crate::{exchange, project};
use chrono::{Duration, Local};
use serde::Serialize;
use serde_yaml::Value;
use std::fs;
use std::path::{Path, PathBuf};
use std::thread::sleep;
use std::time::Duration as Wait;

const MAX_CHANGES: usize = 500;
const MAX_TEXT: usize = 2000;
const DEFAULT_MINUTES: i64 = 30;
const ACK_WAIT_SECONDS: u64 = 10;
/// Stands for the call of a footnote when a passage is looked for (a character of the private use area: it is in no text).
const CALL_MARK: char = '\u{E000}';

// ---------------------------------------------------------------------------------------------
// the text of a project, as far as the check needs it

/// Plain text of a Markdown paragraph: `*`/`**` marks and backslash escapes removed, an unclosed mark
/// kept as written, a hard break as "\n". The same reading as `parseInline` in the interface.
pub fn plain_text(md: &str) -> String {
    plain_text_marking(md, None)
}

/// The call of a footnote (`[^label]`, B11) is not text: it is left out, or, with `mark`, stands as that character.
fn note_call_end(chars: &[char], i: usize) -> Option<usize> {
    if chars.get(i) != Some(&'[') || chars.get(i + 1) != Some(&'^') {
        return None;
    }
    let mut j = i + 2;
    while j < chars.len() && (chars[j].is_ascii_alphanumeric() || chars[j] == '_' || chars[j] == '-') {
        j += 1;
    }
    (j > i + 2 && chars.get(j) == Some(&']')).then_some(j)
}

fn plain_text_marking(md: &str, mark: Option<char>) -> String {
    #[derive(Default)]
    struct Span {
        text: String,
        em: bool,
        strong: bool,
    }
    fn flush(spans: &mut Vec<Span>, buf: &mut String, em: bool, strong: bool) {
        if !buf.is_empty() {
            spans.push(Span { text: std::mem::take(buf), em, strong });
        }
    }
    let chars: Vec<char> = md.chars().collect();
    let mut spans: Vec<Span> = Vec::new();
    let (mut em, mut strong) = (false, false);
    let (mut em_at, mut strong_at) = (0usize, 0usize);
    // the superscript, `<sup>…</sup>`: its tags are not text (an unclosed one was literal text after all)
    let (mut sup, mut sup_at) = (false, 0usize);
    // the voice: `<span class="scream">…</span>` and `<small>…</small>` (nested), tags that are not text either
    let (mut scream, mut scream_at) = (false, 0usize);
    let mut smalls: Vec<usize> = Vec::new();
    let scream_open: Vec<char> = "<span class=\"scream\">".chars().collect();
    let mut buf = String::new();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        if c == '\\' && i + 1 < chars.len() {
            i += 1;
            buf.push(chars[i]);
        } else if let Some(end) = note_call_end(&chars, i) {
            flush(&mut spans, &mut buf, em, strong);
            if let Some(m) = mark {
                spans.push(Span { text: m.to_string(), em: false, strong: false });
            }
            i = end;
        } else if c == '\n' {
            flush(&mut spans, &mut buf, em, strong);
            spans.push(Span { text: "\n".into(), em: false, strong: false });
        } else if c == '<' && chars[i..].starts_with(&['<', 's', 'u', 'p', '>']) {
            flush(&mut spans, &mut buf, em, strong);
            if !sup {
                sup_at = spans.len();
            }
            sup = true;
            i += 4;
        } else if c == '<' && sup && chars[i..].starts_with(&['<', '/', 's', 'u', 'p', '>']) {
            flush(&mut spans, &mut buf, em, strong);
            sup = false;
            i += 5;
        } else if c == '<' && chars[i..].starts_with(&scream_open) {
            flush(&mut spans, &mut buf, em, strong);
            if !scream {
                scream_at = spans.len();
            }
            scream = true;
            i += scream_open.len() - 1;
        } else if c == '<' && scream && chars[i..].starts_with(&['<', '/', 's', 'p', 'a', 'n', '>']) {
            flush(&mut spans, &mut buf, em, strong);
            scream = false;
            i += 6;
        } else if c == '<' && chars[i..].starts_with(&['<', 's', 'm', 'a', 'l', 'l', '>']) {
            flush(&mut spans, &mut buf, em, strong);
            smalls.push(spans.len());
            i += 6;
        } else if c == '<' && !smalls.is_empty() && chars[i..].starts_with(&['<', '/', 's', 'm', 'a', 'l', 'l', '>']) {
            flush(&mut spans, &mut buf, em, strong);
            smalls.pop();
            i += 7;
        } else if c == '*' {
            let mut n = 1;
            while chars.get(i + n) == Some(&'*') {
                n += 1;
            }
            i += n - 1;
            flush(&mut spans, &mut buf, em, strong);
            if n >= 3 {
                if !em {
                    em_at = spans.len();
                }
                if !strong {
                    strong_at = spans.len();
                }
                em = !em;
                strong = !strong;
            } else if n == 2 {
                if !strong {
                    strong_at = spans.len();
                }
                strong = !strong;
            } else {
                if !em {
                    em_at = spans.len();
                }
                em = !em;
            }
        } else {
            buf.push(c);
        }
        i += 1;
    }
    flush(&mut spans, &mut buf, em, strong);
    if sup {
        if sup_at < spans.len() {
            spans[sup_at].text.insert_str(0, "<sup>");
        } else {
            spans.push(Span { text: "<sup>".into(), ..Default::default() });
        }
    }
    // tags that were never closed were literal text after all (the last one first, so that the places stay good)
    let mut open: Vec<(usize, &str)> = smalls.iter().map(|&at| (at, "<small>")).collect();
    if scream {
        open.push((scream_at, "<span class=\"scream\">"));
    }
    open.sort_by(|a, b| b.0.cmp(&a.0));
    for (at, tag) in open {
        if at < spans.len() {
            spans[at].text.insert_str(0, tag);
        } else {
            spans.push(Span { text: tag.into(), ..Default::default() });
        }
    }
    // a mark that was never closed was literal text after all
    for (open, from, marker, is_strong) in [(strong, strong_at, "**", true), (em, em_at, "*", false)] {
        if !open {
            continue;
        }
        for s in spans.iter_mut().skip(from) {
            if is_strong {
                s.strong = false;
            } else {
                s.em = false;
            }
        }
        if from < spans.len() {
            spans[from].text.insert_str(0, marker);
        } else {
            spans.push(Span { text: marker.into(), ..Default::default() });
        }
    }
    spans.into_iter().map(|s| s.text).collect()
}

/// What the reader sees of a block (a paragraph, or a free heading of level 3 to 6).
pub fn block_text(md: &str) -> String {
    block_text_marking(md, None)
}

/// `block_text`, with the calls of footnotes standing as `mark` when there is one.
fn block_text_marking(md: &str, mark: Option<char>) -> String {
    if md == "&nbsp;" {
        return String::new(); // an empty paragraph (B26)
    }
    if let Some(item) = md.strip_prefix("- ") {
        return plain_text_marking(item, mark); // an item of a list (B34): the bullet is not text
    }
    let hashes = md.chars().take_while(|&c| c == '#').count();
    if (3..=6).contains(&hashes) {
        let rest = &md[hashes..];
        if rest.starts_with([' ', '\t']) {
            return plain_text_marking(rest.trim_start_matches([' ', '\t']), mark);
        }
    }
    plain_text_marking(md, mark)
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Scene {
    /// The number written in its heading (`-4-`), if it has one.
    pub number: Option<usize>,
    pub title: String,
    pub asterism: bool,
    /// A raw text (B27): text without title or number, that proposals cannot be about.
    pub raw: bool,
    /// An epigraph (B57) or the text of a text without scenes (B61): text without a number, that proposals can be about, named `[epigraph]`
    /// (`[epigraph 2]` for the second one of a file) and `[text]`.
    pub special: bool,
    pub paragraphs: Vec<String>,
    /// The footnotes of the scene (B11): for each one, the paragraphs of its text.
    pub notes: Vec<Vec<String>>,
}

/// The `#`-heading at the start of a line: its level and its text (None when the line is not a heading).
fn heading(line: &str) -> Option<(usize, &str)> {
    let level = line.chars().take_while(|&c| c == '#').count();
    if !(1..=6).contains(&level) {
        return None;
    }
    let rest = &line[level..];
    if rest.is_empty() {
        return Some((level, ""));
    }
    rest.starts_with([' ', '\t']).then(|| (level, rest.trim()))
}

/// A scene title without its number: `-4- La tempête` → `La tempête`. Also the way a proposal names a scene.
pub fn scene_title(label: &str) -> String {
    let s = label.trim().trim_start_matches('#').trim_start();
    if let Some(rest) = s.strip_prefix('-') {
        let digits = rest.chars().take_while(char::is_ascii_digit).count();
        if digits > 0 && rest[digits..].starts_with('-') {
            return rest[digits + 1..].trim().to_string();
        }
    }
    s.to_string()
}

/// The number in a scene label: `-4- La tempête` → 4.
pub fn scene_number(label: &str) -> Option<usize> {
    let s = label.trim().trim_start_matches('#').trim_start().strip_prefix('-')?;
    let digits: String = s.chars().take_while(char::is_ascii_digit).collect();
    (!digits.is_empty() && s[digits.len()..].starts_with('-')).then(|| digits.parse().ok()).flatten()
}

/// A chapter file read like the interface reads it: scenes, asterisms between them, paragraphs of text.
pub fn parse_scenes(text: &str) -> Vec<Scene> {
    let mut scenes: Vec<Scene> = Vec::new();
    let mut current: Option<usize> = None;
    let mut block: Vec<String> = Vec::new();
    let mut seen_title = false;
    let mut in_note = false;

    fn flush(block: &mut Vec<String>, scenes: &mut Vec<Scene>, current: &mut Option<usize>, in_note: &mut bool) {
        if block.is_empty() {
            return;
        }
        // a footnote (B11): `[^label]: text`, its next paragraphs indented by four spaces
        let definition = block[0].strip_prefix("[^").and_then(|rest| {
            let end = rest.find("]:")?;
            let label = &rest[..end];
            (!label.is_empty() && label.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')).then(|| rest[end + 2..].strip_prefix([' ', '\t']).unwrap_or(&rest[end + 2..]).to_string())
        });
        let continues_note = definition.is_none() && *in_note && block[0].starts_with("    ");
        // (the next lines of an item of a list are indented, those of a note too: that is not part of their text)
        let item = block[0].starts_with("- ");
        let indent = |l: &str, n: usize| -> String {
            let spaces = l.chars().take_while(|&c| c == ' ').count().min(n);
            l[spaces..].to_string()
        };
        let lines: Vec<String> = block
            .iter()
            .enumerate()
            .map(|(i, l)| match (&definition, i) {
                (Some(text), 0) => text.clone(),
                (Some(_), _) => indent(l, 4),
                _ if continues_note => indent(l, 4),
                _ if item && i > 0 => indent(l, 2),
                _ => l.clone(),
            })
            .collect();
        let mut joined = String::new();
        for (i, line) in lines.iter().enumerate() {
            if i == 0 {
                joined = line.clone();
            } else if lines[i - 1].ends_with("  ") {
                joined = joined.trim_end_matches(' ').to_string() + "\n" + line;
            } else {
                joined = joined + " " + line;
            }
        }
        let idx = *current.get_or_insert_with(|| {
            scenes.push(Scene { number: None, title: "…".into(), asterism: false, raw: false, special: false, paragraphs: vec![], notes: vec![] });
            scenes.len() - 1
        });
        let text = joined.trim().to_string();
        if definition.is_some() {
            scenes[idx].notes.push(if text.is_empty() { vec![] } else { vec![text] });
            *in_note = true;
        } else if continues_note && !scenes[idx].notes.is_empty() {
            scenes[idx].notes.last_mut().unwrap().push(text);
        } else {
            scenes[idx].paragraphs.push(text);
            *in_note = false;
        }
        block.clear();
    }

    for line in text.replace("\r\n", "\n").replace('\r', "\n").split('\n') {
        if line.trim() == "<!-- part -->" {
            // (B62) the line under the title of a part: a separator between chapters, with no text
            flush(&mut block, &mut scenes, &mut current, &mut in_note);
            continue;
        }
        if line.trim() == "<!-- unnumbered -->" {
            // (B58) the line under the title of an unnumbered chapter: a chapter that has no number, not text
            flush(&mut block, &mut scenes, &mut current, &mut in_note);
            continue;
        }
        if line.trim() == "<!-- sceneless -->" {
            // (B61) the line under the title of a text without scenes: what follows is its one block of text
            flush(&mut block, &mut scenes, &mut current, &mut in_note);
            in_note = false;
            scenes.push(Scene { number: None, title: "[text]".into(), asterism: false, raw: false, special: true, paragraphs: vec![], notes: vec![] });
            current = Some(scenes.len() - 1);
            continue;
        }
        if line.trim() == "<!-- epigraph -->" {
            flush(&mut block, &mut scenes, &mut current, &mut in_note);
            in_note = false;
            let rank = scenes.iter().filter(|s| s.special && s.title.starts_with("[epigraph")).count() + 1;
            let title = if rank == 1 { "[epigraph]".to_string() } else { format!("[epigraph {rank}]") };
            scenes.push(Scene { number: None, title, asterism: false, raw: false, special: true, paragraphs: vec![], notes: vec![] });
            current = Some(scenes.len() - 1);
            continue;
        }
        if line.trim() == "<!-- raw -->" {
            flush(&mut block, &mut scenes, &mut current, &mut in_note);
            in_note = false;
            scenes.push(Scene { number: None, title: "[raw text]".into(), asterism: false, raw: true, special: false, paragraphs: vec![], notes: vec![] });
            current = Some(scenes.len() - 1);
            continue;
        }
        if line.trim() == "* * *" {
            flush(&mut block, &mut scenes, &mut current, &mut in_note);
            in_note = false;
            scenes.push(Scene { number: None, title: "*".into(), asterism: true, raw: false, special: false, paragraphs: vec![], notes: vec![] });
            current = None;
            continue;
        }
        match heading(line) {
            Some((level, raw)) if level <= 2 => {
                flush(&mut block, &mut scenes, &mut current, &mut in_note);
                in_note = false;
                if level == 1 {
                    if !seen_title {
                        seen_title = true;
                    } else {
                        block.push(line.to_string());
                    }
                } else {
                    let title = scene_title(raw);
                    scenes.push(Scene { number: scene_number(raw), title: if title.is_empty() { "…".into() } else { title }, asterism: false, raw: false, special: false, paragraphs: vec![], notes: vec![] });
                    current = Some(scenes.len() - 1);
                }
            }
            _ if line.trim().is_empty() => flush(&mut block, &mut scenes, &mut current, &mut in_note),
            _ => {
                if line.starts_with("- ") {
                    flush(&mut block, &mut scenes, &mut current, &mut in_note); // an item of a list (B34) is a block of its own
                }
                block.push(line.to_string());
            }
        }
    }
    flush(&mut block, &mut scenes, &mut current, &mut in_note);
    scenes
}

#[derive(Default)]
pub struct ChapterText {
    pub filename: String,
    pub scenes: Vec<Scene>,
    /// The text of the `#` title of the file, as written (with its number); none for a file that has no title (a raw text).
    pub heading: Option<String>,
    /// A part (B62): a separator between chapters, whose title a proposal cannot be about yet.
    pub part: bool,
}

/// The `#` title at the head of a chapter file, and whether the line right under it marks a part.
fn chapter_heading(text: &str) -> (Option<String>, bool) {
    let mut lines = text.lines().skip_while(|l| l.trim().is_empty());
    let Some((1, rest)) = lines.next().and_then(heading) else { return (None, false) };
    let part = lines.find(|l| !l.trim().is_empty()).is_some_and(|l| l.trim() == "<!-- part -->");
    ((!rest.is_empty()).then(|| rest.to_string()), part)
}

fn read_chapters(root: &Path) -> Result<Vec<ChapterText>, AppError> {
    let mut names: Vec<String> = fs::read_dir(root)?
        .flatten()
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|n| project::is_valid_chapter_name(n) && !n.starts_with('~'))
        .collect();
    names.sort();
    let mut out = Vec::new();
    for filename in names {
        let text = fs::read_to_string(root.join(&filename)).map_err(|e| AppError::new("io", format!("{filename} : {e}")))?;
        let text = text.strip_prefix('\u{feff}').unwrap_or(&text).to_string();
        let (heading, part) = chapter_heading(&text);
        out.push(ChapterText { scenes: parse_scenes(&text), filename, heading, part });
    }
    Ok(out)
}

/// `02-la-traversee.md` → `la-traversee.md`: the same chapter whatever its rank.
fn slug(filename: &str) -> String {
    let lower = filename.to_lowercase();
    let digits = lower.chars().take_while(char::is_ascii_digit).count();
    if digits > 0 && lower[digits..].starts_with('-') {
        lower[digits + 1..].to_string()
    } else {
        lower
    }
}

// ---------------------------------------------------------------------------------------------
// checking a draft of proposals

#[derive(Debug, Serialize, Clone, PartialEq, Eq)]
pub struct ChangeOut {
    pub id: String,
    pub file: String,
    pub scene: String,
    pub around_before: String,
    pub before: String,
    pub after: String,
    pub around_after: String,
    pub why: String,
    /// A change of a title (B37): `scene`, `chapter` or `project`; `before` is the title as it is, `after` the new one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
}

fn text_field(map: &serde_yaml::Mapping, key: &str) -> Result<String, String> {
    match map.get(key) {
        None | Some(Value::Null) => Ok(String::new()),
        Some(Value::String(s)) => Ok(s.clone()),
        Some(_) => Err(format!("“{key}” must be a text (in double quotes)")),
    }
}

fn has_blank_line(s: &str) -> bool {
    let mut newlines = 0;
    for c in s.chars() {
        if c == '\n' {
            newlines += 1;
            if newlines >= 2 {
                return true;
            }
        } else if !c.is_whitespace() {
            newlines = 0;
        }
    }
    false
}

/// The rules every proposal must follow (the interface refuses a whole batch that breaks one).
fn read_change(raw: &Value) -> Result<ChangeOut, String> {
    let map = raw.as_mapping().ok_or("this is not a change")?;
    let id = text_field(map, "id")?;
    if id.is_empty() || id.len() > 40 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("“id” is missing or holds something other than letters, digits, - and _".into());
    }
    let file = text_field(map, "file")?;
    if !file.to_lowercase().ends_with(".md") || file.contains(['/', '\\']) {
        return Err("“file” must be a chapter name (.md)".into());
    }
    let scene = text_field(map, "scene")?;
    if scene.trim().is_empty() {
        return Err("“scene” is missing".into());
    }
    let change = ChangeOut {
        id,
        file,
        scene,
        around_before: text_field(map, "around_before")?,
        before: text_field(map, "before")?,
        after: text_field(map, "after")?,
        around_after: text_field(map, "around_after")?,
        why: text_field(map, "why")?,
        title: match text_field(map, "title")?.as_str() {
            "" => None,
            kind @ ("scene" | "chapter" | "project") => Some(kind.to_string()),
            _ => return Err("“title” must be scene, chapter or project (or left out)".into()),
        },
    };
    for (key, value) in [("around_before", &change.around_before), ("before", &change.before), ("after", &change.after), ("around_after", &change.around_after)] {
        if value.chars().count() > MAX_TEXT {
            return Err(format!("“{key}” is too long"));
        }
        if has_blank_line(value) {
            return Err(format!("“{key}” runs over several paragraphs: a change stays within a single paragraph"));
        }
    }
    if change.before == change.after {
        return Err("“before” and “after” are the same".into());
    }
    if change.title.is_none() && change.before.is_empty() && change.around_before.is_empty() && change.around_after.is_empty() {
        return Err("an addition needs text around it (“around_before” or “around_after”) to find its place".into());
    }
    Ok(change)
}

/// The chapter a proposal names: that file, or the one of the same name without its rank.
fn chapter_of<'a>(chapters: &'a [ChapterText], file: &str) -> Result<&'a ChapterText, String> {
    chapters
        .iter()
        .find(|c| c.filename == file)
        .or_else(|| chapters.iter().find(|c| slug(&c.filename) == slug(file)))
        .ok_or_else(|| format!("the chapter “{file}” does not exist"))
}

/// The scene a proposal names.
fn scene_named<'a>(chapters: &'a [ChapterText], change: &ChangeOut) -> Result<&'a Scene, String> {
    let chapter = chapter_of(chapters, &change.file)?;
    let title = scene_title(&change.scene);
    // (an epigraph or the text of a text without scenes is named in brackets: `[epigraph]`, `[epigraph 1]`, `[text]`, in any case)
    let title = if title.starts_with('[') { title.to_lowercase().replace("[epigraph 1]", "[epigraph]") } else { title };
    let number = scene_number(&change.scene);
    let same: Vec<&Scene> = chapter.scenes.iter().filter(|s| !s.asterism && !s.raw && s.title == title).collect();
    let scene = match same.len() {
        0 => return Err(format!("the scene “{title}” does not exist in “{}”", chapter.filename)),
        1 => same[0],
        _ => {
            // several scenes of that title: the number written in the heading tells them apart (else the running number)
            let by_heading = same.iter().find(|s| number.is_some() && s.number == number).copied();
            let by_count = || {
                let mut count = 0;
                for c in chapters {
                    for s in c.scenes.iter().filter(|s| !s.asterism && !s.raw && !s.special) {
                        count += 1;
                        if std::ptr::eq(c, chapter) && Some(count) == number && s.title == title {
                            return Some(s);
                        }
                    }
                }
                None
            };
            by_heading
                .or_else(by_count)
                .ok_or_else(|| format!("several scenes are called “{title}”: give the number (e.g. “-4- {title}”)"))?
        }
    };
    Ok(scene)
}

/// A proposal about a title (of a scene, of a chapter or of the novel): the title as it is now is in “before”, and it only changes into another
/// one (a title that is empty is not given a text by a proposal, and a title is not emptied).
fn check_title(chapters: &[ChapterText], change: &ChangeOut, project_title: Option<&str>) -> Result<(), String> {
    if change.before.trim().is_empty() || change.before.trim() == "…" {
        return Err("a title that is empty (“…”) is not changed by a proposal: give the current title in “before”".into());
    }
    if change.after.trim().is_empty() {
        return Err("“after” is the new title: it cannot be empty".into());
    }
    if change.before.contains('\n') || change.after.contains('\n') {
        return Err("a title is on one line".into());
    }
    let same = match change.title.as_deref().unwrap_or_default() {
        "scene" => {
            let scene = scene_named(chapters, change)?;
            if scene.special {
                return Err(format!("“{}” has no title of its own (for a text without scenes, the title is the one of the chapter: use “chapter”)", scene.title));
            }
            Some(scene.title == change.before)
        }
        "chapter" => {
            let chapter = chapter_of(chapters, &change.file)?;
            if chapter.part {
                return Err("the title of a part cannot be proposed yet".into());
            }
            let heading = chapter.heading.as_deref().ok_or_else(|| format!("“{}” has no title", chapter.filename))?;
            // (the heading carries the number: “Chapitre 3 – La mer”; the interface checks the exact title when the proposal is accepted)
            Some(heading.trim_end().ends_with(change.before.as_str()))
        }
        _ => project_title.map(|t| t == change.before),
    };
    match same {
        Some(true) => Ok(()),
        Some(false) => Err(format!("the title is not “{}” in the file (copy it exactly, without its number)", change.before)),
        None => Err("the novel has no title in project.yaml".into()),
    }
}

/// How many times the passage (with the words around it) is found in the scene the proposal names.
fn find_in_text(chapters: &[ChapterText], change: &ChangeOut) -> Result<usize, String> {
    let scene = scene_named(chapters, change)?;
    let needle = plain_text(&change.around_before) + &plain_text(&change.before) + &plain_text(&change.around_after);
    if needle.is_empty() {
        return Ok(0);
    }
    // the passage to replace, in bytes of the text without calls: it must not have the call of a footnote inside
    let lead = plain_text(&change.around_before).len();
    let length = plain_text(&change.before).len();
    let mut hits = 0;
    let mut crossing = false;
    for paragraph in scene.paragraphs.iter().chain(scene.notes.iter().flatten()) {
        let text = block_text(paragraph);
        // where the calls stand in that text
        let mut calls = Vec::new();
        let mut offset = 0;
        for c in block_text_marking(paragraph, Some(CALL_MARK)).chars() {
            if c == CALL_MARK {
                calls.push(offset);
            } else {
                offset += c.len_utf8();
            }
        }
        let mut from = 0;
        while let Some(at) = text[from..].find(&needle) {
            hits += 1;
            let start = from + at;
            crossing |= calls.iter().any(|&k| k > start + lead && k < start + lead + length);
            from = start + text[start..].chars().next().map_or(1, char::len_utf8);
        }
    }
    if hits == 1 && crossing {
        return Err("the passage to replace has the call of a footnote (“[^…]”) inside it: keep it on one side of the call".into());
    }
    Ok(hits)
}

/// Something pointed out without a correction (a doubt, a repetition): it becomes a comment of the project. `text` is the commented words;
/// with `title`, it is about a title (an empty `text`: the whole title).
#[derive(Debug, Serialize, Clone, PartialEq, Eq)]
pub struct CommentOut {
    pub id: String,
    pub file: String,
    pub scene: String,
    pub around_before: String,
    pub text: String,
    pub around_after: String,
    pub body: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
}

fn read_comment(raw: &Value) -> Result<CommentOut, String> {
    let map = raw.as_mapping().ok_or("this is not a comment")?;
    let id = text_field(map, "id")?;
    if id.is_empty() || id.len() > 40 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("“id” is missing or holds something other than letters, digits, - and _".into());
    }
    let file = text_field(map, "file")?;
    if !file.to_lowercase().ends_with(".md") || file.contains(['/', '\\']) {
        return Err("“file” must be a chapter name (.md)".into());
    }
    let scene = text_field(map, "scene")?;
    if scene.trim().is_empty() {
        return Err("“scene” is missing".into());
    }
    let comment = CommentOut {
        id,
        file,
        scene,
        around_before: text_field(map, "around_before")?,
        text: text_field(map, "text")?,
        around_after: text_field(map, "around_after")?,
        body: text_field(map, "body")?.trim().to_string(),
        title: match text_field(map, "title")?.as_str() {
            "" => None,
            kind @ ("scene" | "chapter" | "project") => Some(kind.to_string()),
            _ => return Err("“title” must be scene, chapter or project (or left out)".into()),
        },
    };
    if comment.body.is_empty() {
        return Err("“body” is missing: it is what the comment says".into());
    }
    if comment.title.is_none() && comment.text.is_empty() {
        return Err("“text” is missing: a comment is about some words".into());
    }
    for (key, value) in [("around_before", &comment.around_before), ("text", &comment.text), ("around_after", &comment.around_after), ("body", &comment.body)] {
        if value.chars().count() > MAX_TEXT {
            return Err(format!("“{key}” is too long"));
        }
        // (what the comment says may have several paragraphs; the words it is about stay within one)
        if key != "body" && has_blank_line(value) {
            return Err(format!("“{key}” runs over several paragraphs: a comment is about words of a single paragraph"));
        }
    }
    Ok(comment)
}

/// A comment on a title: the title is there, and the words are in it when words are given.
fn check_comment_title(chapters: &[ChapterText], comment: &CommentOut, as_change: &ChangeOut, project_title: Option<&str>) -> Result<(), String> {
    let title = match comment.title.as_deref().unwrap_or_default() {
        "scene" => {
            let scene = scene_named(chapters, as_change)?;
            if scene.special {
                return Err(format!("“{}” has no title of its own (for a text without scenes, use “chapter”)", scene.title));
            }
            scene.title.clone()
        }
        "chapter" => {
            let chapter = chapter_of(chapters, &comment.file)?;
            if chapter.part {
                return Err("a part cannot be commented".into());
            }
            chapter.heading.clone().ok_or_else(|| format!("“{}” has no title", chapter.filename))?
        }
        _ => project_title.map(str::to_owned).ok_or("the novel has no title in project.yaml")?,
    };
    if !comment.text.is_empty() && !title.contains(&format!("{}{}{}", comment.around_before, comment.text, comment.around_after)) {
        return Err("these words are not in the title (copy them exactly)".into());
    }
    Ok(())
}

/// The comments of a draft, checked against the text like the changes; `taken`: the ids the changes use (an id is used once).
pub fn check_comments(draft: &str, chapters: &[ChapterText], project_title: Option<&str>, taken: &[String]) -> Result<Vec<CommentOut>, Vec<String>> {
    let value: Value = serde_yaml::from_str(draft).map_err(|e| vec![format!("the draft is not valid YAML ({e})")])?;
    let list = match value.get("comments") {
        None | Some(Value::Null) => return Ok(Vec::new()),
        Some(Value::Sequence(list)) => list,
        Some(_) => return Err(vec!["“comments” must be a list".into()]),
    };
    if list.len() > MAX_CHANGES {
        return Err(vec![format!("more than {MAX_CHANGES} comments in a single batch")]);
    }
    let mut problems = Vec::new();
    let mut out: Vec<CommentOut> = Vec::new();
    for (i, raw) in list.iter().enumerate() {
        let comment = match read_comment(raw) {
            Err(e) => {
                problems.push(format!("comment no. {}: {e}", i + 1));
                continue;
            }
            Ok(c) => c,
        };
        let label = format!("comment {} ({})", comment.id, i + 1);
        if taken.contains(&comment.id) || out.iter().any(|c| c.id == comment.id) {
            problems.push(format!("{label}: the id “{}” is used twice", comment.id));
        }
        // (the words are found like the passage of a change that would replace them)
        let as_change = ChangeOut {
            id: comment.id.clone(),
            file: comment.file.clone(),
            scene: comment.scene.clone(),
            around_before: comment.around_before.clone(),
            before: comment.text.clone(),
            after: String::new(),
            around_after: comment.around_after.clone(),
            why: String::new(),
            title: comment.title.clone(),
        };
        if comment.title.is_some() {
            if let Err(e) = check_comment_title(chapters, &comment, &as_change, project_title) {
                problems.push(format!("{label}: {e}"));
            }
        } else {
            match find_in_text(chapters, &as_change) {
                Err(e) => problems.push(format!("{label}: {e}")),
                Ok(0) => problems.push(format!("{label}: the words are not in the scene “{}” (copy them exactly, without the “*” marks)", scene_title(&comment.scene))),
                Ok(1) => {}
                Ok(n) => problems.push(format!("{label}: the words with their surrounding words appear {n} times in the scene: lengthen “around_before” or “around_after”")),
            }
        }
        out.push(comment);
    }
    if problems.is_empty() {
        Ok(out)
    } else {
        Err(problems)
    }
}

/// The problems of a draft, one line each; empty when it can be deposited.
pub fn check_draft(draft: &str, chapters: &[ChapterText]) -> Result<Vec<ChangeOut>, Vec<String>> {
    check_draft_for(draft, chapters, None)
}

/// The same, knowing the title of the novel (`project.yaml`), which a proposal can be about.
pub fn check_draft_for(draft: &str, chapters: &[ChapterText], project_title: Option<&str>) -> Result<Vec<ChangeOut>, Vec<String>> {
    let value: Value = serde_yaml::from_str(draft).map_err(|e| vec![format!("the draft is not valid YAML ({e})")])?;
    let none = Vec::new();
    let list = match value.get("changes").and_then(Value::as_sequence) {
        Some(list) => list,
        // (a draft that only points things out has no change)
        None if value.get("changes").is_none_or(Value::is_null) && value.get("comments").and_then(Value::as_sequence).is_some_and(|c| !c.is_empty()) => &none,
        None => return Err(vec!["“changes” is missing: the draft must hold the list of changes (or of comments)".into()]),
    };
    if list.len() > MAX_CHANGES {
        return Err(vec![format!("more than {MAX_CHANGES} changes in a single batch")]);
    }
    let mut problems = Vec::new();
    let mut out: Vec<ChangeOut> = Vec::new();
    for (i, raw) in list.iter().enumerate() {
        match read_change(raw) {
            Err(e) => problems.push(format!("change no. {}: {e}", i + 1)),
            Ok(change) => {
                let label = format!("change {} ({})", change.id, i + 1);
                if out.iter().any(|c| c.id == change.id) {
                    problems.push(format!("{label}: the id “{}” is used twice", change.id));
                }
                if change.title.is_some() {
                    if let Err(e) = check_title(chapters, &change, project_title) {
                        problems.push(format!("{label}: {e}"));
                    }
                    out.push(change);
                    continue;
                }
                match find_in_text(chapters, &change) {
                    Err(e) => problems.push(format!("{label}: {e}")),
                    Ok(0) => problems.push(format!("{label}: the passage is not in the scene “{}” (text different from the file? copy it exactly, without the “*” marks)", scene_title(&change.scene))),
                    Ok(1) => {}
                    Ok(n) => problems.push(format!("{label}: the passage with its surrounding words appears {n} times in the scene: lengthen “around_before” or “around_after”")),
                }
                out.push(change);
            }
        }
    }
    if problems.is_empty() {
        Ok(out)
    } else {
        Err(problems)
    }
}

// ---------------------------------------------------------------------------------------------
// the commands

#[derive(Serialize)]
struct BatchOut<'a> {
    version: u32,
    session: &'a str,
    by: &'a str,
    created: String,
    request: &'a str,
    changes: &'a [ChangeOut],
    #[serde(skip_serializing_if = "<[CommentOut]>::is_empty")]
    comments: &'a [CommentOut],
}

fn now_iso() -> String {
    Local::now().format("%Y-%m-%dT%H:%M:%S%:z").to_string()
}

fn lock_text(session: &str, task: &str, started: &str, minutes: i64) -> String {
    let expires = (Local::now() + Duration::minutes(minutes)).format("%Y-%m-%dT%H:%M:%S%:z").to_string();
    let mut lock = serde_yaml::Mapping::new();
    lock.insert("version".into(), 1.into());
    for (k, v) in [("session", session), ("by", "Claude"), ("task", task), ("started", started), ("expires", expires.as_str())] {
        lock.insert(k.into(), v.into());
    }
    serde_yaml::to_string(&lock).expect("a lock is plain text")
}

fn yaml_of(text: &str) -> Option<Value> {
    serde_yaml::from_str(text).ok()
}

fn ack_state(root: &Path, session: &str) -> &'static str {
    let ack = exchange::read_all(root).ack.and_then(|t| yaml_of(&t));
    match ack {
        Some(v) if v.get("session").and_then(Value::as_str) == Some(session) => match v.get("state").and_then(Value::as_str) {
            Some("revoked") => "revoked",
            Some("locked") => "locked",
            _ => "none",
        },
        _ => "none",
    }
}

/// The lock of this session, when it is held now (it is there and has not run out): its task and when it was first set.
fn held_lock(root: &Path, session: &str) -> Option<(String, String)> {
    let lock = exchange::read_all(root).lock.and_then(|t| yaml_of(&t))?;
    let text = |key: &str| lock.get(key).and_then(Value::as_str).unwrap_or("").to_string();
    if text("session") != session {
        return None;
    }
    let expires = chrono::DateTime::parse_from_rfc3339(&text("expires")).ok()?;
    (expires > Local::now()).then(|| (text("task"), text("started")))
}

fn random_session() -> String {
    let n = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.subsec_nanos() ^ (d.as_secs() as u32).rotate_left(13));
    format!("{:04x}", n & 0xffff)
}

struct Args {
    positional: Vec<String>,
    options: Vec<(String, String)>,
}

impl Args {
    fn parse(args: &[String]) -> Args {
        let mut positional = Vec::new();
        let mut options = Vec::new();
        let mut it = args.iter();
        while let Some(a) = it.next() {
            if let Some(name) = a.strip_prefix("--") {
                options.push((name.to_string(), it.next().cloned().unwrap_or_default()));
            } else {
                positional.push(a.clone());
            }
        }
        Args { positional, options }
    }
    fn option(&self, name: &str) -> Option<&str> {
        self.options.iter().find(|(n, _)| n == name).map(|(_, v)| v.as_str())
    }
}

fn project_root(arg: Option<&String>) -> Result<PathBuf, String> {
    let path = arg.ok_or("give the project folder")?;
    let root = fs::canonicalize(path).map(project::clean_path).map_err(|e| format!("“{path}”: {e}"))?;
    if !root.is_dir() {
        return Err(format!("“{path}” is not a folder"));
    }
    let _ = exchange::migrate_legacy(&root); // (a project made before the folder of the exchange was renamed)
    Ok(root)
}

fn fail(message: impl std::fmt::Display) -> i32 {
    eprintln!("{message}");
    1
}

fn cmd_lock(a: &Args) -> i32 {
    let root = match project_root(a.positional.first()) {
        Ok(r) => r,
        Err(e) => return fail(e),
    };
    let task = a.option("task").unwrap_or("Working on the text");
    let minutes = a.option("minutes").and_then(|m| m.parse().ok()).unwrap_or(DEFAULT_MINUTES);
    // an existing lock of the same session is pushed back; anything else is a new lock
    let existing = exchange::read_all(&root).lock.and_then(|t| yaml_of(&t));
    let mine = a.option("session").map(str::to_owned);
    let kept = existing.as_ref().and_then(|v| {
        let session = v.get("session")?.as_str()?.to_string();
        (Some(&session) == mine.as_ref()).then(|| (session, v.get("started").and_then(Value::as_str).unwrap_or("").to_string()))
    });
    let (session, started, extending) = match kept {
        Some((s, st)) if !st.is_empty() => (s, st, true),
        _ => (mine.unwrap_or_else(random_session), now_iso(), false),
    };
    if let Err(e) = exchange::write(&root, "lock.yaml", &lock_text(&session, task, &started, minutes)) {
        return fail(e.message);
    }
    println!("session: {session}");
    println!("expires in: {minutes} minutes");
    if extending {
        let state = ack_state(&root, &session);
        println!("ack: {state}");
        return if state == "revoked" { 3 } else { 0 };
    }
    // a new lock: PersonalVision, if it is open, answers within a moment
    let mut state = "none";
    for _ in 0..ACK_WAIT_SECONDS {
        state = ack_state(&root, &session);
        if state != "none" {
            break;
        }
        sleep(Wait::from_secs(1));
    }
    println!("ack: {state}");
    match state {
        "revoked" => {
            println!("The author has taken back control: stop.");
            3
        }
        "none" => {
            println!("(PersonalVision did not answer: the application is probably closed, nobody can change the text.)");
            0
        }
        _ => 0,
    }
}

fn cmd_ack(a: &Args) -> i32 {
    let root = match project_root(a.positional.first()) {
        Ok(r) => r,
        Err(e) => return fail(e),
    };
    let Some(session) = a.positional.get(1) else { return fail("give the session id") };
    let state = ack_state(&root, session);
    println!("ack: {state}");
    if state == "revoked" {
        println!("The author has taken back control: stop.");
        3
    } else {
        0
    }
}

fn cmd_unlock(a: &Args) -> i32 {
    let root = match project_root(a.positional.first()) {
        Ok(r) => r,
        Err(e) => return fail(e),
    };
    match exchange::delete(&root, "lock.yaml") {
        Ok(()) => {
            println!("Lock lifted.");
            0
        }
        Err(e) => fail(e.message),
    }
}

/// The title of the novel, in `resources/project.yaml`.
fn project_title(root: &Path) -> Option<String> {
    let meta: Value = serde_yaml::from_str(&project::read_meta(root)?).ok()?;
    meta.get("title")?.as_str().map(str::to_owned).filter(|t| !t.is_empty())
}

fn cmd_propose(a: &Args) -> i32 {
    let root = match project_root(a.positional.first()) {
        Ok(r) => r,
        Err(e) => return fail(e),
    };
    let Some(draft_path) = a.positional.get(1) else { return fail("give the draft file (YAML)") };
    let draft = match fs::read_to_string(draft_path) {
        Ok(t) => t,
        Err(e) => return fail(format!("“{draft_path}”: {e}")),
    };
    let session = a.option("session").map(str::to_owned).unwrap_or_else(random_session);
    if ack_state(&root, &session) == "revoked" {
        println!("The author has taken back control: nothing was deposited. Stop.");
        return 3;
    }
    // proposals are deposited while the text is read-only: without the lock the author may have changed it while Claude worked
    let Some((task, started)) = held_lock(&root, &session) else {
        println!("Nothing was deposited: the lock of session {session} is not held (it ran out, or it was lifted, or --session is missing).");
        println!("Set it again (lock <project> --task \"…\" --session {session}), read the chapters again (the text may have changed), then run propose.");
        println!("Lift it only when all the work on this project is finished.");
        return 1;
    };
    let chapters = match read_chapters(&root) {
        Ok(c) if !c.is_empty() => c,
        Ok(_) => return fail("no chapter (.md) in this folder: is it really a PersonalVision project?"),
        Err(e) => return fail(e.message),
    };
    let title = project_title(&root);
    let checked = check_draft_for(&draft, &chapters, title.as_deref());
    let taken: Vec<String> = match &checked {
        Ok(changes) => changes.iter().map(|c| c.id.clone()).collect(),
        Err(_) => Vec::new(),
    };
    let noted = check_comments(&draft, &chapters, title.as_deref(), &taken);
    let (changes, comments) = match (checked, noted) {
        (Ok(changes), Ok(comments)) => (changes, comments),
        (checked, noted) => {
            // (all the problems at once; a draft that is not YAML says so once)
            let mut problems = checked.err().unwrap_or_default();
            for p in noted.err().unwrap_or_default() {
                if !problems.contains(&p) {
                    problems.push(p);
                }
            }
            println!("Nothing was deposited: {} problem{} to fix in the draft.", problems.len(), if problems.len() == 1 { "" } else { "s" });
            for p in problems {
                println!("- {p}");
            }
            return 2;
        }
    };
    let request = serde_yaml::from_str::<Value>(&draft).ok().and_then(|v| v.get("request").and_then(Value::as_str).map(str::to_owned)).unwrap_or_default();
    let stem = format!("{}-{}", Local::now().format("%Y-%m-%d-%H%M"), session);
    let existing: Vec<String> = exchange::read_all(&root).proposals.into_iter().map(|p| p.name).collect();
    let name = (1..).map(|n| if n == 1 { format!("{stem}.yaml") } else { format!("{stem}-{n}.yaml") }).find(|n| !existing.contains(n)).unwrap();
    let batch = BatchOut { version: 1, session: &session, by: "Claude", created: now_iso(), request: &request, changes: &changes, comments: &comments };
    let text = serde_yaml::to_string(&batch).expect("a batch is plain text");
    if let Err(e) = exchange::write(&root, &format!("proposals/{name}"), &text) {
        return fail(e.message);
    }
    let plural = |n: usize| if n == 1 { "" } else { "s" };
    println!("Batch deposited: resources/revisions/proposals/{name} ({} change{}, {} comment{}).", changes.len(), plural(changes.len()), comments.len(), plural(comments.len()));
    // (the work goes on until `unlock`: the deposit pushes the lock back; if that fails, it simply ends sooner)
    if exchange::write(&root, "lock.yaml", &lock_text(&session, &task, &started, DEFAULT_MINUTES)).is_ok() {
        println!("The text stays read-only (lock pushed back {DEFAULT_MINUTES} minutes). Lift it with unlock only when ALL the work on this project is finished.");
    }
    0
}

/// The comments of the project (`resources/comments.yaml`): how many threads are open and how many are closed; none when there is no file.
fn comment_counts(root: &Path) -> Option<(usize, usize)> {
    let text = crate::project::read_resource(root, "comments.yaml")?;
    let data: serde_yaml::Value = serde_yaml::from_str(&text).ok()?;
    let list = data.get("comments")?.as_sequence()?;
    let closed = list.iter().filter(|c| c.get("done").and_then(serde_yaml::Value::as_bool) == Some(true)).count();
    Some((list.len() - closed, closed))
}

/// `word <word>… [--forms] [--synonyms]`: the French dictionary of the program, for a doubtful word (no project, no lock: nothing is read or written).
fn cmd_word(args: &[String]) -> i32 {
    let forms = args.iter().any(|a| a == "--forms");
    let synonyms = args.iter().any(|a| a == "--synonyms");
    let words: Vec<&String> = args.iter().filter(|a| !a.starts_with("--")).collect();
    if words.is_empty() {
        return fail("give the word to look up: word <word>… [--forms] [--synonyms]");
    }
    for word in words {
        match crate::dictionary::report(word, forms, synonyms) {
            Ok(text) => print!("{text}"),
            Err(e) => return fail(e.message),
        }
    }
    0
}

fn cmd_check(a: &Args) -> i32 {
    let root = match project_root(a.positional.first()) {
        Ok(r) => r,
        Err(e) => return fail(e),
    };
    let chapters = match read_chapters(&root) {
        Ok(c) => c,
        Err(e) => return fail(e.message),
    };
    if chapters.is_empty() {
        return fail("no chapter (.md) in this folder: it is not a PersonalVision project");
    }
    let mut scenes = 0;
    for c in &chapters {
        let n = c.scenes.iter().filter(|s| !s.asterism && !s.raw && !s.special).count();
        scenes += n;
        println!("{}: {} scene{}", c.filename, n, if n == 1 { "" } else { "s" });
    }
    println!("{} chapter{}, {} scene{}.", chapters.len(), if chapters.len() == 1 { "" } else { "s" }, scenes, if scenes == 1 { "" } else { "s" });
    if let Some((open, closed)) = comment_counts(&root) {
        println!("{open} open comment{}, {closed} closed (resources/comments.yaml, read only).", if open == 1 { "" } else { "s" });
    }
    let ai = exchange::read_all(&root);
    if ai.lock.is_some() {
        println!("A lock is set (resources/revisions/lock.yaml).");
    }
    if !ai.proposals.is_empty() {
        println!("{} batch{} of proposals waiting.", ai.proposals.len(), if ai.proposals.len() == 1 { "" } else { "es" });
    }
    0
}

const USAGE: &str = "Usage: personal-vision --cli <command> <project folder> [options]
  lock <project> --task \"…\" [--session ID] [--minutes 30]   sets (or extends) the lock
  ack <project> <session>                                   reads the acknowledgement (code 3: the author has taken back control)
  propose <project> <draft.yaml> --session ID               checks the draft (changes and comments) and deposits the batch, the lock being held (code 2: problems listed)
  unlock <project>                                          lifts the lock
  check <project>                                           summary of the project
  word <word>… [--forms] [--synonyms]                       looks words up in the French dictionary of the program (no project needed)";

/// Runs a command; the exit code of the process.
pub fn run(args: &[String]) -> i32 {
    let Some((command, rest)) = args.split_first() else {
        println!("{USAGE}");
        return 1;
    };
    let a = Args::parse(rest);
    match command.as_str() {
        "lock" => cmd_lock(&a),
        "ack" => cmd_ack(&a),
        "unlock" => cmd_unlock(&a),
        "propose" => cmd_propose(&a),
        "check" => cmd_check(&a),
        "word" => cmd_word(rest),
        _ => {
            println!("{USAGE}");
            1
        }
    }
}

/// `Some(code)` when the program was started as `personal-vision --cli …` (no window then).
pub fn try_run() -> Option<i32> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    (args.first().map(String::as_str) == Some("--cli")).then(|| run(&args[1..]))
}

#[cfg(test)]
mod tests {
    #[test]
    fn comments_are_checked_against_the_text_and_deposited() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("01-depart.md"), "# Chapitre 1 – Le départ\n\n## -1- Le port\n\nAldric avait vingt ans.[^n1]\n\n[^n1]: Le port fut bâti en 1612.\n").unwrap();
        let chapters = super::read_chapters(dir.path()).unwrap();
        let entry = |text: &str| format!("comments:\n  - id: d1\n    file: 01-depart.md\n    scene: \"-1- Le port\"\n    text: \"{text}\"\n    body: \"À vérifier.\"\n");
        // a draft with comments only is accepted, in the text and in a footnote
        for words in ["vingt ans", "1612"] {
            assert!(super::check_draft_for(&entry(words), &chapters, None).unwrap().is_empty());
            assert_eq!(super::check_comments(&entry(words), &chapters, None, &[]).unwrap().len(), 1);
        }
        assert!(super::check_comments(&entry("trente ans"), &chapters, None, &[]).unwrap_err()[0].contains("not in the scene"));
        assert!(super::check_comments(&entry("vingt ans"), &chapters, None, &["d1".to_string()]).unwrap_err()[0].contains("used twice"));
        assert!(super::check_comments(&entry(""), &chapters, None, &[]).unwrap_err()[0].contains("“text” is missing"));
        // on a title: the whole one, or words that are in it
        let title = |words: &str| format!("comments:\n  - id: d2\n    file: 01-depart.md\n    scene: \"[chapter]\"\n    title: chapter\n    text: \"{words}\"\n    body: \"?\"\n");
        assert!(super::check_comments(&title(""), &chapters, None, &[]).is_ok());
        assert!(super::check_comments(&title("départ"), &chapters, None, &[]).is_ok());
        assert!(super::check_comments(&title("retour"), &chapters, None, &[]).is_err());
        // an empty draft is still refused
        assert!(super::check_draft_for("request: x\n", &chapters, None).is_err());

        let path = dir.path().to_string_lossy().into_owned();
        let draft = dir.path().join("draft.txt");
        std::fs::write(&draft, entry("vingt ans")).unwrap();
        let args: Vec<String> = ["propose", &path, &draft.to_string_lossy(), "--session", "ab12"].iter().map(|s| s.to_string()).collect();
        hold(dir.path(), "ab12", 30);
        assert_eq!(super::run(&args), 0);
        let deposited = &crate::exchange::read_all(dir.path()).proposals[0].text;
        assert!(deposited.contains("comments:") && deposited.contains("changes: []"), "{deposited}");
    }

    use super::*;
    use tempfile::tempdir;

    const CHAPTER: &str = "# Chapitre 2 – La traversée\n\n## -3- La tempête\n\nLe vent tourna. Aldric sentit la *mer* changer sous la coque, comme une bête qui se réveille, et il serra la barre.\n\nLes vagues montaient déjà plus haut que le pont.\n\n* * *\n\n## -4- La tempête\n\nAutre scène du même nom.\n";

    #[test]
    fn the_comments_are_counted_open_and_closed_and_none_without_the_file() {
        let dir = tempdir().unwrap();
        assert_eq!(comment_counts(dir.path()), None);
        let resources = dir.path().join("resources");
        std::fs::create_dir_all(&resources).unwrap();
        std::fs::write(
            resources.join("comments.yaml"),
            "version: 1
comments:
  - id: a
    by: Marie
    body: x
    file: 01.md
    scene: s
  - id: b
    by: Paul
    body: y
    file: 01.md
    scene: s
    done: true
    replies:
      - id: c
        by: Marie
        body: z
",
        )
        .unwrap();
        assert_eq!(comment_counts(dir.path()), Some((1, 1)));
        std::fs::write(resources.join("comments.yaml"), "pas du yaml : [").unwrap();
        assert_eq!(comment_counts(dir.path()), None);
    }

    #[test]
    fn a_line_nbsp_is_an_empty_paragraph() {
        assert_eq!(block_text("&nbsp;"), "");
        assert_eq!(block_text("Texte &nbsp; suite"), "Texte &nbsp; suite"); // only a line of its own is one
    }

    #[test]
    fn the_items_of_a_list_are_blocks_whose_text_has_no_bullet() {
        let scenes = parse_scenes("# C\n\n## -1- Une\n\nAvant.\n\n- un\n- deux  \n  sur deux lignes\n\nAprès.\n");
        assert_eq!(scenes[0].paragraphs, ["Avant.", "- un", "- deux\nsur deux lignes", "Après."]);
        assert_eq!(block_text("- un *mot*"), "un mot");
        assert_eq!(block_text("\\- pas une puce"), "- pas une puce");
    }

    #[test]
    fn a_part_has_no_scene_and_its_line_is_not_text() {
        let scenes = parse_scenes("# Partie 1 – Les Hauts-Plateaux\n\n<!-- part -->\n");
        assert!(scenes.is_empty());
    }

    #[test]
    fn the_line_of_an_unnumbered_chapter_is_not_text() {
        let scenes = parse_scenes("# Prologue\n\n<!-- unnumbered -->\n\n## -1- Une\n\nTexte.\n");
        assert_eq!(scenes.iter().map(|s| s.title.as_str()).collect::<Vec<_>>(), ["Une"]);
        assert_eq!(scenes[0].paragraphs, ["Texte."]);
    }

    #[test]
    fn an_epigraph_has_a_name_that_proposals_can_use_and_does_not_swallow_the_scene_after_it() {
        let scenes = parse_scenes("# C\n\n<!-- epigraph -->\n\nUne citation.\n\n## -1- Une\n\nTexte.\n");
        assert_eq!(scenes.iter().map(|s| (s.title.as_str(), s.raw, s.special)).collect::<Vec<_>>(), [("[epigraph]", false, true), ("Une", false, false)]);
        assert_eq!(scenes[0].paragraphs, ["Une citation."]);
        // (the second one of a file is told by its rank)
        let two = parse_scenes("<!-- epigraph -->\n\nUne.\n\n## -1- A\n\nT.\n\n<!-- epigraph -->\n\nDeux.\n");
        assert_eq!(two.iter().map(|s| s.title.as_str()).collect::<Vec<_>>(), ["[epigraph]", "A", "[epigraph 2]"]);
    }

    #[test]
    fn the_text_of_a_text_without_scenes_is_named_text_and_is_not_counted_as_a_scene() {
        let scenes = parse_scenes("# Avant-propos\n\n<!-- sceneless -->\n\nPremier paragraphe.\n\nSecond.\n");
        assert_eq!(scenes.len(), 1);
        assert_eq!((scenes[0].title.as_str(), scenes[0].special, scenes[0].raw), ("[text]", true, false));
        assert_eq!(scenes[0].paragraphs, ["Premier paragraphe.", "Second."]);
    }

    #[test]
    fn a_raw_text_is_a_scene_without_title_that_proposals_cannot_be_about() {
        let scenes = parse_scenes("# C\n\n## -1- Une\n\nTexte.\n\n<!-- raw -->\n\nDu texte à ranger.\n\n## -2- Deux\n\nSuite.\n");
        assert_eq!(scenes.iter().map(|s| (s.title.as_str(), s.raw)).collect::<Vec<_>>(), [("Une", false), ("[raw text]", true), ("Deux", false)]);
        assert_eq!(scenes[1].paragraphs, ["Du texte à ranger."]);
        let alone = parse_scenes("<!-- raw -->\n\nTout le texte.\n");
        assert_eq!(alone.len(), 1);
        assert!(alone[0].raw);
    }

    #[test]
    fn the_footnotes_of_a_scene_are_read_apart_from_its_paragraphs() {
        let scenes = parse_scenes(
            "# C\n\n## -1- Une\n\nIl dit non[^a] sans regarder.\n\n[^a]: Voir le chapitre précédant.  \n    Deuxième ligne.\n\n    Second paragraphe.\n\nAutre paragraphe.\n\n## -2- Deux\n\n    Pas une suite.\n",
        );
        assert_eq!(scenes[0].paragraphs, ["Il dit non[^a] sans regarder.", "Autre paragraphe."]);
        assert_eq!(scenes[0].notes, [vec!["Voir le chapitre précédant.\nDeuxième ligne.".to_string(), "Second paragraphe.".to_string()]]);
        assert_eq!(scenes[1].paragraphs, ["Pas une suite."]); // (a new scene ends the note)
        assert_eq!(plain_text("Il dit non[^a] sans regarder."), "Il dit non sans regarder.");
        assert_eq!(plain_text("un \\[^a] crochet"), "un [^a] crochet"); // (an escaped call is text)
        assert_eq!(plain_text("[^] et [^a b]"), "[^] et [^a b]");
    }

    #[test]
    fn a_passage_is_found_in_a_note_but_not_across_a_call() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("01-a.md"), "# A\n\n## -1- Une\n\nIl dit non[^a] sans regarder.\n\n[^a]: Voir le chapitre précédant.\n").unwrap();
        let chapters = read_chapters(dir.path()).unwrap();
        let draft = |before: &str, around_before: &str, around_after: &str| format!("changes:\n  - id: c1\n    file: 01-a.md\n    scene: \"-1- Une\"\n    around_before: \"{around_before}\"\n    before: \"{before}\"\n    after: \"x\"\n    around_after: \"{around_after}\"\n");
        assert!(check_draft(&draft("précédant", "chapitre ", "."), &chapters).is_ok());
        assert!(check_draft(&draft("non", "Il dit ", " sans"), &chapters).is_ok()); // (the call is not text)
        let across = check_draft(&draft("non sans", "Il dit ", " regarder"), &chapters).unwrap_err();
        assert!(across[0].contains("call of a footnote"), "{across:?}");
        assert!(check_draft(&draft("regarder", "dit non sans ", "."), &chapters).is_ok()); // (the words around may cross it)
    }

    /// Writes the lock as `lock` does, without waiting for the answer of an application that is not there.
    fn hold(root: &std::path::Path, session: &str, minutes: i64) {
        crate::exchange::write(root, "lock.yaml", &super::lock_text(session, "Relecture", "2026-10-03T14:00:00+02:00", minutes)).unwrap();
    }

    fn project() -> tempfile::TempDir {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("02-la-traversee.md"), CHAPTER).unwrap();
        dir
    }

    fn change(extra: &str) -> String {
        format!("changes:\n  - id: c1\n    file: 02-la-traversee.md\n    scene: \"-3- La tempête\"\n{extra}")
    }

    #[test]
    fn plain_text_drops_marks_and_keeps_an_unclosed_one() {
        assert_eq!(plain_text("Il dit *non* sans **regarder**."), "Il dit non sans regarder.");
        assert_eq!(plain_text("a \\* b"), "a * b");
        // the superscript: its tags are not text; an unclosed one, a lone closing tag and an escaped one are
        assert_eq!(plain_text("Le 1<sup>er</sup> et le XIV<sup>e</sup>."), "Le 1er et le XIVe.");
        assert_eq!(plain_text("Le 1<sup>er et suite"), "Le 1<sup>er et suite");
        assert_eq!(plain_text("sans </sup> ouvrant"), "sans </sup> ouvrant");
        assert_eq!(plain_text("un \\<sup\\> litteral"), "un <sup> litteral");
        assert_eq!(plain_text("**gras<sup>1</sup>** *it*"), "gras1 it");
        // the voice: someone shouts, the voice is lowered (nested), unclosed tags stay as text
        assert_eq!(plain_text("— <span class=\"scream\">Non</span> dit-il, <small>non</small> <small><small>non</small></small>."), "— Non dit-il, non non.");
        assert_eq!(plain_text("un <small>reste ouvert"), "un <small>reste ouvert");
        assert_eq!(plain_text("un <span class=\"scream\">reste ouvert"), "un <span class=\"scream\">reste ouvert");
        assert_eq!(plain_text("fin </small> seule"), "fin </small> seule");
        assert_eq!(plain_text("2 * 3"), "2 * 3");
        assert_eq!(plain_text("**gras *et* tout**"), "gras et tout");
        assert_eq!(plain_text("ligne  \nsuite"), "ligne  \nsuite");
        assert_eq!(block_text("### Un titre libre"), "Un titre libre");
    }

    #[test]
    fn a_chapter_is_read_as_scenes_with_asterisms_between() {
        let scenes = parse_scenes(CHAPTER);
        assert_eq!(scenes.iter().map(|s| (s.title.as_str(), s.asterism)).collect::<Vec<_>>(), [("La tempête", false), ("*", true), ("La tempête", false)]);
        assert_eq!(scenes[0].paragraphs.len(), 2);
        assert_eq!(scene_title("## -12- Un titre"), "Un titre");
        assert_eq!(scene_title("Un titre"), "Un titre");
    }

    #[test]
    fn a_proposal_can_be_about_an_epigraph_and_about_the_text_of_a_text_without_scenes() {
        let chapters = vec![
            ChapterText { filename: "01-un.md".into(), scenes: parse_scenes("# Un

<!-- epigraph -->

Ce que la mer rend, la mer le reprend.

## -1- Une

Texte.
"), ..Default::default() },
            ChapterText { filename: "02-avant-propos.md".into(), scenes: parse_scenes("# Avant-propos

<!-- sceneless -->

Il y avait une fote ici.
"), ..Default::default() },
        ];
        let about = |file: &str, scene: &str, before: &str, around: &str| ChangeOut {
            id: "c1".into(),
            file: file.into(),
            scene: scene.into(),
            around_before: around.into(),
            before: before.into(),
            after: "x".into(),
            around_after: String::new(),
            why: String::new(),
            title: None,
        };
        assert_eq!(find_in_text(&chapters, &about("01-un.md", "[epigraph]", "rend", "Ce que la mer ")).unwrap(), 1);
        assert_eq!(find_in_text(&chapters, &about("01-un.md", "[Epigraph 1]", "rend", "Ce que la mer ")).unwrap(), 1);
        assert_eq!(find_in_text(&chapters, &about("02-avant-propos.md", "[text]", "fote", "une ")).unwrap(), 1);
        // (the epigraph is not in the scene that follows it, nor the other way round)
        assert!(find_in_text(&chapters, &about("01-un.md", "-1- Une", "rend", "Ce que la mer ")).unwrap() == 0);
        assert!(find_in_text(&chapters, &about("01-un.md", "[text]", "x", "y")).is_err());
    }

    #[test]
    fn a_proposal_can_be_about_a_title_that_is_there() {
        let dir = project();
        let chapters = read_chapters(dir.path()).unwrap();
        let on = |scene: &str, kind: &str, before: &str, after: &str| {
            format!("changes:\n  - id: t1\n    file: 02-la-traversee.md\n    scene: \"{scene}\"\n    title: {kind}\n    before: \"{before}\"\n    after: \"{after}\"\n")
        };
        // the title of a scene (the number is not part of it), of the chapter (the number neither) and of the novel
        let scene = check_draft_for(&on("-3- La tempête", "scene", "La tempête", "L’orage"), &chapters, None).unwrap();
        assert_eq!(scene[0].title.as_deref(), Some("scene"));
        assert!(check_draft_for(&on("[chapter]", "chapter", "La traversée", "Le passage"), &chapters, None).is_ok());
        assert!(check_draft_for(&on("[project]", "project", "Le Grand Large", "La Haute Mer"), &chapters, Some("Le Grand Large")).is_ok());
        // (the batch that is deposited keeps the kind of title)
        assert!(serde_yaml::to_string(&scene).unwrap().contains("title: scene"));

        let wrong = |draft: String, with: Option<&str>| check_draft_for(&draft, &chapters, with).unwrap_err()[0].clone();
        assert!(wrong(on("-3- La tempête", "scene", "L’orage", "x"), None).contains("is not “L’orage”"));
        assert!(wrong(on("[chapter]", "chapter", "Le port", "x"), None).contains("is not “Le port”"));
        assert!(wrong(on("[project]", "project", "Le Grand Large", "x"), None).contains("no title"));
        assert!(wrong(on("[project]", "project", "Autre", "x"), Some("Le Grand Large")).contains("is not “Autre”"));
        // an empty title is not given a text, a title is not emptied, and it is on one line
        assert!(wrong(on("-3- La tempête", "scene", "…", "x"), None).contains("empty"));
        assert!(wrong(on("-3- La tempête", "scene", "La tempête", ""), None).contains("cannot be empty"));
        assert!(wrong(on("-3- La tempête", "scene", "La tempête", "a\\nb"), None).contains("one line"));
        // the same title: nothing to propose; a title with the number of the scene alone: several scenes are called so
        assert!(wrong(on("-3- La tempête", "scene", "La tempête", "La tempête"), None).contains("are the same"));
        assert!(wrong(on("La tempête", "scene", "La tempête", "x"), None).contains("several scenes"));
        assert!(wrong(on("-3- La tempête", "title", "La tempête", "x"), None).contains("must be scene, chapter or project"));
    }

    #[test]
    fn the_title_of_a_part_or_of_an_epigraph_is_not_proposed() {
        let chapters = vec![
            ChapterText { filename: "01-partie.md".into(), heading: Some("Partie 1 – Les Hauts-Plateaux".into()), part: true, ..Default::default() },
            ChapterText { filename: "02-un.md".into(), heading: Some("Chapitre 1 – Un".into()), scenes: parse_scenes("# Chapitre 1 – Un\n\n<!-- epigraph -->\n\nCitation.\n"), ..Default::default() },
        ];
        let on = |file: &str, scene: &str, kind: &str, before: &str| format!("changes:\n  - id: t1\n    file: {file}\n    scene: \"{scene}\"\n    title: {kind}\n    before: \"{before}\"\n    after: \"x\"\n");
        assert!(check_draft_for(&on("01-partie.md", "[chapter]", "chapter", "Les Hauts-Plateaux"), &chapters, None).unwrap_err()[0].contains("part"));
        assert!(check_draft_for(&on("02-un.md", "[epigraph]", "scene", "[epigraph]"), &chapters, None).unwrap_err()[0].contains("no title of its own"));
        assert!(check_draft_for(&on("02-un.md", "[chapter]", "chapter", "Un"), &chapters, None).is_ok());
    }

    #[test]
    fn the_heading_of_a_chapter_and_the_marker_of_a_part_are_read() {
        assert_eq!(chapter_heading("# Chapitre 2 – La traversée\n\n## -3- X\n"), (Some("Chapitre 2 – La traversée".into()), false));
        assert_eq!(chapter_heading("# Partie 1 – Un titre\n\n<!-- part -->\n"), (Some("Partie 1 – Un titre".into()), true));
        assert_eq!(chapter_heading("<!-- raw -->\n\nDu texte.\n"), (None, false));
    }

    #[test]
    fn a_good_draft_passes_and_a_bad_one_says_what_is_wrong() {
        let dir = project();
        let chapters = read_chapters(dir.path()).unwrap();
        let good = change("    around_before: \"comme \"\n    before: \"une bête qui se réveille\"\n    after: \"une bête qu’on tire du sommeil\"\n    around_after: \", et il\"\n");
        assert_eq!(check_draft(&good, &chapters).unwrap().len(), 1);

        let missing = change("    around_before: \"comme \"\n    before: \"une bête qui dort\"\n    after: \"x\"\n");
        assert!(check_draft(&missing, &chapters).unwrap_err()[0].contains("is not in the scene"));

        let twice = change("    before: \"e\"\n    after: \"é\"\n");
        assert!(check_draft(&twice, &chapters).unwrap_err()[0].contains("times"));

        let no_scene = good.replace("-3- La tempête", "-9- Absente");
        assert!(check_draft(&no_scene, &chapters).unwrap_err()[0].contains("does not exist"));

        let ambiguous = good.replace("-3- La tempête", "La tempête");
        assert!(check_draft(&ambiguous, &chapters).unwrap_err()[0].contains("several scenes"));

        let same = change("    before: \"x\"\n    after: \"x\"\n");
        assert!(check_draft(&same, &chapters).unwrap_err()[0].contains("are the same"));

        let bare_insert = change("    before: \"\"\n    after: \"x\"\n");
        assert!(check_draft(&bare_insert, &chapters).unwrap_err()[0].contains("needs text around it"));

        assert!(check_draft("changes: [oups", &chapters).unwrap_err()[0].contains("YAML"));
        assert!(check_draft("request: x\n", &chapters).unwrap_err()[0].contains("changes"));
    }

    #[test]
    fn the_chapter_is_found_again_when_its_rank_changed() {
        let dir = project();
        let chapters = read_chapters(dir.path()).unwrap();
        let draft = change("    around_before: \"comme \"\n    before: \"une bête\"\n    after: \"un animal\"\n").replace("02-la-traversee.md", "07-la-traversee.md");
        assert!(check_draft(&draft, &chapters).is_ok());
    }

    #[test]
    fn a_lock_is_set_pushed_back_and_lifted() {
        let dir = project();
        let path = dir.path().to_string_lossy().into_owned();
        let args = |v: &[&str]| -> Vec<String> { v.iter().map(|s| s.to_string()).collect() };

        // the application answers at once
        exchange::write(dir.path(), "lock-ack.yaml", "session: ab12\nstate: locked\nat: x\n").unwrap();
        assert_eq!(run(&args(&["lock", &path, "--task", "Relecture", "--session", "ab12"])), 0);
        let lock = exchange::read_all(dir.path()).lock.unwrap();
        assert!(lock.contains("session: ab12") && lock.contains("task: Relecture"), "{lock}");
        let started = lock.lines().find(|l| l.starts_with("started")).unwrap().to_string();

        // pushed back: the start stays
        assert_eq!(run(&args(&["lock", &path, "--task", "Relecture", "--session", "ab12", "--minutes", "20"])), 0);
        assert!(exchange::read_all(dir.path()).lock.unwrap().contains(&started));

        // the author takes back: Claude is told, and nothing is deposited
        exchange::write(dir.path(), "lock-ack.yaml", "session: ab12\nstate: revoked\nat: x\n").unwrap();
        assert_eq!(run(&args(&["ack", &path, "ab12"])), 3);
        let draft = dir.path().join("draft.yaml");
        fs::write(&draft, change("    around_before: \"comme \"\n    before: \"une bête\"\n    after: \"un animal\"\n")).unwrap();
        assert_eq!(run(&args(&["propose", &path, &draft.to_string_lossy(), "--session", "ab12"])), 3);
        assert!(exchange::read_all(dir.path()).proposals.is_empty());

        assert_eq!(run(&args(&["unlock", &path])), 0);
        assert!(exchange::read_all(dir.path()).lock.is_none());
    }

    #[test]
    fn nothing_is_deposited_without_the_lock_and_a_deposit_pushes_it_back() {
        let dir = project();
        let path = dir.path().to_string_lossy().into_owned();
        let draft = dir.path().join("draft.yaml");
        fs::write(&draft, change("    around_before: \"comme \"\n    before: \"une bête\"\n    after: \"un animal\"\n")).unwrap();
        let propose = |session: &[&str]| {
            let mut v = vec!["propose".to_string(), path.clone(), draft.to_string_lossy().into_owned()];
            v.extend(session.iter().map(|s| s.to_string()));
            run(&v)
        };

        // no lock at all (never set, or lifted too early)
        assert_eq!(propose(&["--session", "ab12"]), 1);
        // the lock of another session
        hold(dir.path(), "cd34", 30);
        assert_eq!(propose(&["--session", "ab12"]), 1);
        assert_eq!(propose(&[]), 1, "without --session there is no lock of its own");
        // a lock that ran out
        hold(dir.path(), "ab12", -1);
        assert_eq!(propose(&["--session", "ab12"]), 1);
        assert!(exchange::read_all(dir.path()).proposals.is_empty());

        // held: deposited, and the lock (same session, same start) goes on for the whole duration
        hold(dir.path(), "ab12", 2);
        assert_eq!(propose(&["--session", "ab12"]), 0);
        assert_eq!(exchange::read_all(dir.path()).proposals.len(), 1);
        let lock: serde_yaml::Value = serde_yaml::from_str(&exchange::read_all(dir.path()).lock.unwrap()).unwrap();
        let text = |key: &str| lock.get(key).and_then(serde_yaml::Value::as_str).unwrap().to_string();
        assert_eq!((text("session"), text("task")), ("ab12".to_string(), "Relecture".to_string()));
        assert_eq!(text("started"), "2026-10-03T14:00:00+02:00");
        let left = chrono::DateTime::parse_from_rfc3339(&text("expires")).unwrap().signed_duration_since(chrono::Local::now());
        assert!(left.num_minutes() >= super::DEFAULT_MINUTES - 1, "{left}");
    }

    #[test]
    fn a_good_draft_is_deposited_as_a_batch_the_interface_reads() {
        let dir = project();
        let path = dir.path().to_string_lossy().into_owned();
        let draft = dir.path().join("draft.yaml");
        fs::write(&draft, format!("request: \"Relis\"\n{}", change("    around_before: \"comme \"\n    before: \"une bête qui se réveille\"\n    after: \"une bête qu’on tire du sommeil\"\n    around_after: \", et il\"\n    why: \"Évite « se réveille »: déjà dit.\"\n"))).unwrap();
        let go = |extra: &[&str]| {
            let mut v = vec!["propose".to_string(), path.clone(), draft.to_string_lossy().into_owned()];
            v.extend(extra.iter().map(|s| s.to_string()));
            run(&v)
        };
        hold(dir.path(), "ab12", 30);
        assert_eq!(go(&["--session", "ab12"]), 0);
        assert_eq!(go(&["--session", "ab12"]), 0, "a second batch in the same minute gets its own name");
        let batches = exchange::read_all(dir.path()).proposals;
        assert_eq!(batches.len(), 2);
        let text = &batches[0].text;
        assert!(text.contains("session: ab12") && text.contains("by: Claude") && text.contains("id: c1"), "{text}");
        assert!(text.contains("tire du sommeil") && text.contains("request: Relis"), "{text}");
    }
}
