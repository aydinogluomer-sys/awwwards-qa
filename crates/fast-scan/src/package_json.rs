//! Minimal strict JSON reader for package.json, kept std-only on purpose.
//!
//! It validates the whole document but retains only object keys, because dependency
//! detection never needs scalar values.

use std::collections::{HashMap, HashSet};

/// Deeper documents are rejected as malformed so recursion cannot exhaust the stack.
const MAX_DEPTH: usize = 128;

enum Json {
    Object(HashMap<String, Json>),
    Other,
}

/// Returns the root-level `dependencies` and `devDependencies` keys, or `None` when the
/// document is malformed or its root is not an object.
pub fn dependency_names(text: &str) -> Option<HashSet<String>> {
    let mut parser = Parser {
        rest: text.strip_prefix('\u{feff}').unwrap_or(text),
    };
    let root = parser.value(0)?;
    parser.skip_whitespace();
    if !parser.rest.is_empty() {
        return None;
    }
    let Json::Object(mut fields) = root else {
        return None;
    };
    let mut names = HashSet::new();
    for field in ["dependencies", "devDependencies"] {
        if let Some(Json::Object(packages)) = fields.remove(field) {
            names.extend(packages.into_keys());
        }
    }
    Some(names)
}

struct Parser<'a> {
    rest: &'a str,
}

impl Parser<'_> {
    fn skip_whitespace(&mut self) {
        self.rest = self.rest.trim_start_matches([' ', '\t', '\n', '\r']);
    }

    fn eat(&mut self, token: &str) -> bool {
        match self.rest.strip_prefix(token) {
            Some(rest) => {
                self.rest = rest;
                true
            }
            None => false,
        }
    }

    fn next_char(&mut self) -> Option<char> {
        let ch = self.rest.chars().next()?;
        self.rest = &self.rest[ch.len_utf8()..];
        Some(ch)
    }

    fn value(&mut self, depth: usize) -> Option<Json> {
        if depth > MAX_DEPTH {
            return None;
        }
        self.skip_whitespace();
        match self.rest.chars().next()? {
            '{' => return self.object(depth),
            '[' => self.array(depth)?,
            '"' => {
                self.string()?;
            }
            '-' | '0'..='9' => self.number()?,
            _ => {
                if !(self.eat("true") || self.eat("false") || self.eat("null")) {
                    return None;
                }
            }
        }
        Some(Json::Other)
    }

    fn object(&mut self, depth: usize) -> Option<Json> {
        self.next_char()?;
        let mut fields = HashMap::new();
        self.skip_whitespace();
        if self.eat("}") {
            return Some(Json::Object(fields));
        }
        loop {
            self.skip_whitespace();
            let key = self.string()?;
            self.skip_whitespace();
            if !self.eat(":") {
                return None;
            }
            // A repeated key replaces the earlier value, as in JSON.parse.
            let value = self.value(depth + 1)?;
            fields.insert(key, value);
            self.skip_whitespace();
            if self.eat("}") {
                return Some(Json::Object(fields));
            }
            if !self.eat(",") {
                return None;
            }
        }
    }

    fn array(&mut self, depth: usize) -> Option<()> {
        self.next_char()?;
        self.skip_whitespace();
        if self.eat("]") {
            return Some(());
        }
        loop {
            self.value(depth + 1)?;
            self.skip_whitespace();
            if self.eat("]") {
                return Some(());
            }
            if !self.eat(",") {
                return None;
            }
        }
    }

    fn string(&mut self) -> Option<String> {
        if !self.eat("\"") {
            return None;
        }
        let mut out = String::new();
        loop {
            match self.next_char()? {
                '"' => return Some(out),
                '\\' => out.push(self.escape()?),
                ch if ch < '\u{20}' => return None,
                ch => out.push(ch),
            }
        }
    }

    fn escape(&mut self) -> Option<char> {
        Some(match self.next_char()? {
            '"' => '"',
            '\\' => '\\',
            '/' => '/',
            'b' => '\u{8}',
            'f' => '\u{c}',
            'n' => '\n',
            'r' => '\r',
            't' => '\t',
            'u' => {
                let unit = self.hex4()?;
                // Surrogates never occur in the package names we match, so each one
                // becomes a replacement character instead of being paired.
                char::from_u32(unit).unwrap_or(char::REPLACEMENT_CHARACTER)
            }
            _ => return None,
        })
    }

    fn hex4(&mut self) -> Option<u32> {
        (0..4).try_fold(0, |acc, _| Some(acc * 16 + self.next_char()?.to_digit(16)?))
    }

    fn number(&mut self) -> Option<()> {
        self.eat("-");
        if !self.eat("0") {
            self.digits()?;
        }
        if self.eat(".") {
            self.digits()?;
        }
        if self.eat("e") || self.eat("E") {
            let _ = self.eat("+") || self.eat("-");
            self.digits()?;
        }
        Some(())
    }

    fn digits(&mut self) -> Option<()> {
        let rest = self.rest.trim_start_matches(|c: char| c.is_ascii_digit());
        if rest.len() == self.rest.len() {
            return None;
        }
        self.rest = rest;
        Some(())
    }
}

#[cfg(test)]
mod tests {
    use super::{dependency_names, MAX_DEPTH};

    fn names(text: &str) -> Option<Vec<String>> {
        let mut names: Vec<String> = dependency_names(text)?.into_iter().collect();
        names.sort();
        Some(names)
    }

    #[test]
    fn reads_only_root_dependency_keys() {
        let text = r#"{
            "keywords": ["gsap"],
            "config": { "dependencies": { "svelte": "1" } },
            "dependencies": { "three": "lenis", "nested": { "astro": "1" } },
            "devDependencies": { "next": null }
        }"#;
        assert_eq!(names(text).unwrap(), ["nested", "next", "three"]);
    }

    #[test]
    fn decodes_escapes_in_keys() {
        let text =
            r#"{"\u0064ependencies":{"gs\u0061p":"\"\\\/\b\f\n\r\t","@a\/b":"\ud83d\ude80"}}"#;
        assert_eq!(names(text).unwrap(), ["@a/b", "gsap"]);
    }

    #[test]
    fn repeated_field_keeps_last_value() {
        let text = r#"{"dependencies":{"gsap":"1"},"dependencies":{"astro":"1"}}"#;
        assert_eq!(names(text).unwrap(), ["astro"]);
    }

    #[test]
    fn ignores_non_object_containers() {
        let text = r#"{"dependencies":["gsap"],"devDependencies":"three"}"#;
        assert!(names(text).unwrap().is_empty());
    }

    #[test]
    fn accepts_valid_scalars_and_whitespace() {
        for value in [
            "0", "-0", "10.50", "1e5", "1E-5", "true", "false", "null", "[]", "[1, {}]",
        ] {
            let text = format!("\u{feff} \r\n\t{{ \"x\" : {value} }} \n");
            assert!(names(&text).is_some(), "{value}");
        }
    }

    #[test]
    fn rejects_malformed_documents() {
        for text in [
            "",
            "{",
            "[]",
            "null",
            "{} x",
            "{\"a\"}",
            "{\"a\":}",
            "{\"a\":1,}",
            "{a:1}",
            "{'a':1}",
            "{\"a\":01}",
            "{\"a\":1.}",
            "{\"a\":+1}",
            "{\"a\":-}",
            "{\"a\":1e}",
            "{\"a\":[1,]}",
            "{\"a\":\"\\x\"}",
            "{\"a\":\"\\u12g4\"}",
            "{\"a\":\"\n\"}",
            "{\"a\":\"",
            "{\"a\":nul}",
            "{\"a\":1}\u{a0}",
        ] {
            assert!(names(text).is_none(), "{text:?}");
        }
    }

    #[test]
    fn rejects_excessive_nesting_without_overflowing() {
        let nested = |n: usize| format!("{{\"a\":{}{}}}", "[".repeat(n), "]".repeat(n));
        assert!(names(&nested(MAX_DEPTH)).is_some());
        assert!(names(&nested(MAX_DEPTH + 1)).is_none());
        assert!(names(&nested(100_000)).is_none());
    }
}
