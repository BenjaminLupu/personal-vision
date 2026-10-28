//! The French dictionary of the Dictionary tab: the forms of the words with their lemma, their tags and their frequency, and the synonyms.
//! The data is that of Grammalecte (Dicollecte), made into `resources/dictionary-fr.zip` by `scripts/build-dictionary.py` and embedded in the
//! program; it is read once, the first time a word is looked up. Nothing here touches the network.

use std::collections::HashMap;
use std::io::Read;
use std::sync::OnceLock;

use serde::Serialize;

use crate::error::AppError;

static DATA: &[u8] = include_bytes!("../resources/dictionary-fr.zip");

/// The most lemmas shown for a word (the most frequent first) and the most corrections suggested.
const MAX_CARDS: usize = 8;
const MAX_SUGGESTIONS: usize = 8;

struct Entry {
    form: Box<str>,
    lemma: u32,
    tags: u32,
    freq: u8,
    variant: u8,
}

struct Lemma {
    name: Box<str>,
    start: u32,
    end: u32,
}

pub struct Dictionary {
    entries: Vec<Entry>,
    /// The tags, each once (`nom mas sg`).
    tags: Vec<Box<str>>,
    /// The lemmas, in the order of the file (sorted by name), each with its entries.
    lemmas: Vec<Lemma>,
    /// The entries sorted by form, to find a form.
    by_form: Vec<u32>,
    synonyms: HashMap<String, Vec<SynonymGroup>>,
}

/// A form of a word: `variant` is "" for the spelling of every dictionary, "R" the rectified spelling of 1990, "X" a rare or tolerated one.
#[derive(Serialize, Debug, Clone, PartialEq, Eq)]
pub struct FormOut {
    pub form: String,
    pub tags: String,
    pub freq: u8,
    pub variant: String,
}

#[derive(Serialize, Debug, Clone, PartialEq, Eq)]
pub struct SynonymGroup {
    pub category: String,
    pub words: Vec<String>,
}

/// A lemma that the word is a form of: all its forms (for the tables) and its synonyms.
#[derive(Serialize, Debug)]
pub struct Card {
    pub lemma: String,
    /// The forms of the lemma that are the word looked up.
    pub hits: Vec<FormOut>,
    pub forms: Vec<FormOut>,
    pub synonyms: Vec<SynonymGroup>,
}

#[derive(Serialize, Debug)]
pub struct Lookup {
    pub query: String,
    pub cards: Vec<Card>,
    /// Words near the one looked up, when it is not in the dictionary (the nearest and most frequent first).
    pub suggestions: Vec<String>,
}

/// Without accents, case or ligature: "École" and "ecole" are the same.
fn fold(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars().flat_map(char::to_lowercase) {
        match c {
            'à' | 'â' | 'ä' => out.push('a'),
            'é' | 'è' | 'ê' | 'ë' => out.push('e'),
            'î' | 'ï' => out.push('i'),
            'ô' | 'ö' => out.push('o'),
            'ù' | 'û' | 'ü' => out.push('u'),
            'ÿ' => out.push('y'),
            'ç' => out.push('c'),
            'œ' => out.push_str("oe"),
            'æ' => out.push_str("ae"),
            '\'' => out.push('’'),
            c => out.push(c),
        }
    }
    out
}

/// The distance of two words (insertions, deletions, substitutions and swaps of two letters), or None when it is more than `max`.
fn distance(a: &[char], b: &[char], max: usize) -> Option<usize> {
    if a.len().abs_diff(b.len()) > max {
        return None;
    }
    let (n, m) = (a.len(), b.len());
    let mut rows: Vec<Vec<usize>> = vec![vec![0; m + 1]; 3];
    for j in 0..=m {
        rows[1][j] = j;
    }
    // rows: [before the previous one, the previous one, the current one]
    let mut previous = 1;
    let mut before = 0;
    let mut current = 2;
    for i in 1..=n {
        rows[current][0] = i;
        let mut best = rows[current][0];
        for j in 1..=m {
            let cost = usize::from(a[i - 1] != b[j - 1]);
            let mut d = (rows[previous][j] + 1).min(rows[current][j - 1] + 1).min(rows[previous][j - 1] + cost);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                d = d.min(rows[before][j - 2] + 1);
            }
            rows[current][j] = d;
            best = best.min(d);
        }
        if best > max {
            return None;
        }
        (before, previous, current) = (previous, current, before);
    }
    let d = rows[previous][m];
    (d <= max).then_some(d)
}

fn variant_code(v: &str) -> u8 {
    v.bytes().next().unwrap_or(0)
}

impl Dictionary {
    fn load() -> Result<Self, AppError> {
        let fail = |e: &dyn std::fmt::Display| AppError::new("dictionary", format!("French dictionary: {e}"));
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(DATA)).map_err(|e| fail(&e))?;
        let mut read = |name: &str| -> Result<String, AppError> {
            let mut text = String::new();
            zip.by_name(name).map_err(|e| fail(&e))?.read_to_string(&mut text).map_err(|e| fail(&e))?;
            Ok(text)
        };
        let forms = read("forms.tsv")?;
        let synonyms_text = read("synonyms.tsv")?;

        let mut entries: Vec<Entry> = Vec::with_capacity(520_000);
        let mut tags: Vec<Box<str>> = Vec::new();
        let mut tag_ids: HashMap<&str, u32> = HashMap::new();
        let mut lemmas: Vec<Lemma> = Vec::new();
        for line in forms.lines() {
            let mut cols = line.split('\t');
            let (Some(form), Some(lemma), Some(tag), Some(freq)) = (cols.next(), cols.next(), cols.next(), cols.next()) else { continue };
            let variant = cols.next().unwrap_or("");
            if lemmas.last().map_or(true, |l| &*l.name != lemma) {
                lemmas.push(Lemma { name: lemma.into(), start: entries.len() as u32, end: entries.len() as u32 });
            }
            let tag_id = *tag_ids.entry(tag).or_insert_with(|| {
                tags.push(tag.into());
                tags.len() as u32 - 1
            });
            entries.push(Entry { form: form.into(), lemma: lemmas.len() as u32 - 1, tags: tag_id, freq: freq.parse().unwrap_or(0), variant: variant_code(variant) });
            lemmas.last_mut().unwrap().end = entries.len() as u32;
        }
        let mut by_form: Vec<u32> = (0..entries.len() as u32).collect();
        by_form.sort_unstable_by(|&a, &b| entries[a as usize].form.cmp(&entries[b as usize].form));

        let mut synonyms: HashMap<String, Vec<SynonymGroup>> = HashMap::new();
        for line in synonyms_text.lines() {
            let mut cols = line.split('\t');
            let (Some(word), Some(category), Some(words)) = (cols.next(), cols.next(), cols.next()) else { continue };
            synonyms.entry(word.to_string()).or_default().push(SynonymGroup { category: category.to_string(), words: words.split('|').map(str::to_string).collect() });
        }
        Ok(Dictionary { entries, tags, lemmas, by_form, synonyms })
    }

    fn out(&self, e: &Entry) -> FormOut {
        FormOut { form: e.form.to_string(), tags: self.tags[e.tags as usize].to_string(), freq: e.freq, variant: if e.variant == 0 { String::new() } else { (e.variant as char).to_string() } }
    }

    /// The entries whose form is exactly this one.
    fn exact(&self, form: &str) -> Vec<&Entry> {
        let from = self.by_form.partition_point(|&i| &*self.entries[i as usize].form < form);
        let count = self.by_form[from..].partition_point(|&i| &*self.entries[i as usize].form == form);
        self.by_form[from..from + count].iter().map(|&i| &self.entries[i as usize]).collect()
    }

    /// The entries of the word as it is written, else in lowercase, else with a capital (a proper noun).
    fn find(&self, word: &str) -> Vec<&Entry> {
        let mut candidates = vec![word.to_string(), word.to_lowercase()];
        let mut chars = word.chars();
        if let Some(first) = chars.next() {
            candidates.push(first.to_uppercase().chain(chars.flat_map(char::to_lowercase)).collect());
        }
        for candidate in candidates {
            let found = self.exact(&candidate);
            if !found.is_empty() {
                return found;
            }
        }
        Vec::new()
    }

    fn synonyms_of(&self, lemma: &str, word: &str) -> Vec<SynonymGroup> {
        for key in [lemma, &word.to_lowercase()] {
            if let Some(groups) = self.synonyms.get(key) {
                return groups.clone();
            }
        }
        Vec::new()
    }

    pub fn lookup(&self, word: &str) -> Lookup {
        let word = word.trim().replace('\'', "’");
        let found = self.find(&word);
        // the lemmas that the word is a form of, the most frequent first
        let mut order: Vec<(u32, u8)> = Vec::new();
        for e in &found {
            match order.iter_mut().find(|(l, _)| *l == e.lemma) {
                Some(slot) => slot.1 = slot.1.max(e.freq),
                None => order.push((e.lemma, e.freq)),
            }
        }
        order.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
        let cards = order
            .iter()
            .take(MAX_CARDS)
            .map(|&(lemma, _)| {
                let l = &self.lemmas[lemma as usize];
                let forms: Vec<FormOut> = self.entries[l.start as usize..l.end as usize].iter().map(|e| self.out(e)).collect();
                let hits = found.iter().filter(|e| e.lemma == lemma).map(|e| self.out(e)).collect();
                Card { lemma: l.name.to_string(), hits, forms, synonyms: self.synonyms_of(&l.name, &word) }
            })
            .collect();
        let suggestions = if found.is_empty() { self.suggest(&word) } else { Vec::new() };
        Lookup { query: word, cards, suggestions }
    }

    /// The words nearest to a word that is not in the dictionary: the same without accents first, then one or two letters apart.
    fn suggest(&self, word: &str) -> Vec<String> {
        let wanted: Vec<char> = fold(word).chars().collect();
        if wanted.is_empty() {
            return Vec::new();
        }
        let max = if wanted.len() <= 4 { 1 } else { 2 };
        let mut best: Vec<(usize, u8, &str)> = Vec::new();
        let mut last: &str = "";
        for &i in &self.by_form {
            let e = &self.entries[i as usize];
            if &*e.form == last || e.form.len().abs_diff(word.len()) > max * 2 + 1 {
                continue;
            }
            last = &e.form;
            let candidate: Vec<char> = fold(&e.form).chars().collect();
            if let Some(d) = distance(&wanted, &candidate, max) {
                // (the most frequent reading of the form)
                let freq = self.exact(&e.form).iter().map(|x| x.freq).max().unwrap_or(0);
                best.push((d, freq, &e.form));
            }
        }
        best.sort_by(|a, b| a.0.cmp(&b.0).then(b.1.cmp(&a.1)).then(a.2.cmp(b.2)));
        best.into_iter().take(MAX_SUGGESTIONS).map(|(_, _, f)| f.to_string()).collect()
    }
}

/// The dictionary, read the first time it is needed.
fn dictionary() -> Result<&'static Dictionary, AppError> {
    static DICTIONARY: OnceLock<Result<Dictionary, String>> = OnceLock::new();
    DICTIONARY
        .get_or_init(|| Dictionary::load().map_err(|e| e.message))
        .as_ref()
        .map_err(|m| AppError::new("dictionary", m.clone()))
}

/// What the Dictionary tab shows for a word: the lemmas it is a form of, with all their forms and their synonyms, or the words near it.
pub fn look_up(word: &str) -> Result<Lookup, AppError> {
    Ok(dictionary()?.lookup(word))
}

/// What the tags of a form say, in English, for the command line (`word`): "indicative imperfect 3pl".
fn tags_in_words(tags: &str) -> String {
    tags.split_whitespace()
        .map(|t| match t {
            "v1" | "v2" | "v3" => "verb",
            "nom" => "noun",
            "adj" => "adjective",
            "adv" => "adverb",
            "npr" => "proper noun",
            "prn" => "pronoun",
            "mg" => "grammatical word",
            "mas" => "masculine",
            "fem" => "feminine",
            "epi" => "masculine or feminine",
            "sg" => "singular",
            "pl" => "plural",
            "inv" => "invariable",
            "infi" => "infinitive",
            "ppre" => "present participle",
            "ppas" => "past participle",
            "ipre" => "indicative present",
            "iimp" => "indicative imperfect",
            "ipsi" => "indicative simple past",
            "ifut" => "indicative future",
            "cond" => "conditional present",
            "spre" => "subjunctive present",
            "simp" => "subjunctive imperfect",
            "impe" => "imperative present",
            other => other,
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// The answer of the command `word` (for Claude, in English): whether the word is in the dictionary, what it is a form of, how common it is; with
/// `forms` all the forms of its lemmas, with `synonyms` their synonyms; and the words near it when it is not there.
pub fn report(word: &str, forms: bool, synonyms: bool) -> Result<String, AppError> {
    let found = look_up(word)?;
    let mut out = String::new();
    if found.cards.is_empty() {
        out.push_str(&format!("{}: not in the dictionary (common words, forms and names of the French language; a name of the novel or a made-up word is not there).\n", found.query));
        if !found.suggestions.is_empty() {
            out.push_str(&format!("  near: {}\n", found.suggestions.join(", ")));
        }
        return Ok(out);
    }
    out.push_str(&format!("{}: in the dictionary\n", found.query));
    for card in &found.cards {
        let index = card.hits.iter().map(|h| h.freq).max().unwrap_or(0);
        out.push_str(&format!("  lemma {} (frequency {index} of 9: 0 very rare, 9 very common)\n", card.lemma));
        for h in &card.hits {
            let variant = match h.variant.as_str() {
                "R" => " [rectified spelling of 1990]",
                "X" => " [rare or tolerated spelling]",
                _ => "",
            };
            out.push_str(&format!("    {} = {}{variant}\n", h.form, tags_in_words(&h.tags)));
        }
        if forms {
            out.push_str(&format!("    all the forms of {}:\n", card.lemma));
            for f in &card.forms {
                out.push_str(&format!("      {}: {}\n", f.form, tags_in_words(&f.tags)));
            }
        }
        if synonyms {
            for g in &card.synonyms {
                out.push_str(&format!("    synonyms ({}): {}\n", g.category, g.words.join(", ")));
            }
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_report_of_a_word_says_what_it_is_and_what_is_near_when_it_is_not_there() {
        let found = report("mangeaient", false, false).unwrap();
        assert!(found.contains("in the dictionary") && found.contains("lemma manger") && found.contains("indicative imperfect 3pl"));
        assert!(!found.contains("all the forms"));
        let all = report("mangeaient", true, true).unwrap();
        assert!(all.contains("mangerons: verb indicative future 1pl") && all.contains("synonyms ("));
        let missing = report("ecole", false, false).unwrap();
        assert!(missing.contains("not in the dictionary") && missing.contains("near: école"));
    }

    fn dict() -> &'static Dictionary {
        dictionary().expect("the dictionary is embedded")
    }

    #[test]
    fn a_form_leads_to_its_lemma_with_all_the_forms_of_the_lemma() {
        let found = dict().lookup("mangeaient");
        assert!(found.suggestions.is_empty());
        let card = found.cards.iter().find(|c| c.lemma == "manger").expect("manger");
        assert!(card.hits.iter().any(|h| h.tags.contains("iimp") && h.tags.contains("3pl")));
        assert!(card.forms.iter().any(|f| f.form == "mangerons" && f.tags.contains("ifut") && f.tags.contains("1pl")));
        assert!(card.forms.len() > 40);
        assert!(!card.synonyms.is_empty());
    }

    #[test]
    fn a_word_is_found_in_lowercase_and_with_the_apostrophe_of_the_keyboard() {
        assert!(!dict().lookup("Maison").cards.is_empty());
        assert!(!dict().lookup("MAISON").cards.is_empty());
        assert!(!dict().lookup("aujourd'hui").cards.is_empty());
    }

    #[test]
    fn an_unknown_word_gets_the_words_near_it() {
        let found = dict().lookup("ecole");
        assert!(found.cards.is_empty());
        assert_eq!(found.suggestions.first().map(String::as_str), Some("école"));
        let typo = dict().lookup("mangeaint");
        assert!(typo.suggestions.iter().any(|s| s == "mangeaient" || s == "mangeait"));
        assert!(dict().lookup("zzzqqxx").suggestions.len() <= MAX_SUGGESTIONS);
    }

    #[test]
    fn the_synonyms_of_a_word_are_given() {
        let found = dict().lookup("triste");
        let card = found.cards.iter().find(|c| c.lemma == "triste").expect("triste");
        assert!(card.synonyms.iter().any(|g| g.words.iter().any(|w| w == "mélancolique")));
    }

    #[test]
    fn the_distance_counts_a_swap_as_one() {
        let d = |a: &str, b: &str, max| distance(&a.chars().collect::<Vec<_>>(), &b.chars().collect::<Vec<_>>(), max);
        assert_eq!(d("chat", "chat", 2), Some(0));
        assert_eq!(d("chat", "chta", 2), Some(1));
        assert_eq!(d("chat", "chats", 2), Some(1));
        assert_eq!(d("chat", "chien", 2), None);
        assert_eq!(fold("École"), "ecole");
        assert_eq!(fold("cœur"), "coeur");
    }
}
