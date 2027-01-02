//! Source matching rules shared with src/static/source-text.ts and cmd/fast-scan/source.go.
//! Comments and literals are found lexically, without a full parser. When a quote, backtick or
//! comment opener looks like ordinary markup text it is not treated as a delimiter, so that it
//! cannot hide real code. Known limits are listed in PROGRESS.md.

/// Packages whose import counts as usage. FRAMEWORK_PACKAGES is separate, for package.json only.
const GSAP_PACKAGES: [&str; 2] = ["gsap", "@gsap/react"];
const LENIS_PACKAGES: [&str; 2] = ["lenis", "@studio-freight/lenis"];
const THREE_PACKAGES: [&str; 2] = ["three", "@react-three/fiber"];

/// Every signal needs one of these words, so other files skip the lexer.
const SIGNAL_WORDS: [&str; 8] = [
    "console",
    "gsap",
    "useGSAP",
    "ScrollTrigger",
    "lenis",
    "three",
    "revert",
    "dispose",
];

/// Keywords that can stand directly before a string.
const STRING_KEYWORDS: [&str; 20] = [
    "from",
    "import",
    "export",
    "return",
    "case",
    "typeof",
    "in",
    "of",
    "else",
    "default",
    "throw",
    "new",
    "await",
    "yield",
    "void",
    "delete",
    "extends",
    "instanceof",
    "as",
    "do",
];

#[derive(Default)]
pub struct SourceSignals {
    pub has_console_call: bool,
    pub uses_gsap: bool,
    pub has_gsap_cleanup: bool,
    pub uses_three: bool,
    pub has_three_dispose: bool,
    pub uses_lenis: bool,
    pub has_ticker_sync: bool,
}

/// Splits a path into lowercase words at separators, digits and camelCase humps.
fn path_words(rel: &str) -> Vec<String> {
    let bytes = rel.as_bytes();
    let is_lower = |i: usize| bytes.get(i).is_some_and(u8::is_ascii_lowercase);
    let mut words = vec![String::new()];
    for (i, byte) in bytes.iter().enumerate() {
        let hump = byte.is_ascii_uppercase() && i > 0 && (is_lower(i - 1) || is_lower(i + 1));
        if hump || !byte.is_ascii_alphabetic() {
            words.push(String::new());
        }
        if byte.is_ascii_alphabetic() {
            if let Some(word) = words.last_mut() {
                word.push(byte.to_ascii_lowercase() as char);
            }
        }
    }
    words
}

/// True for paths with a server word, in any case: server, servers, serverside or a compound
/// such as webserver, but not observer or preserver. "serverless" counts only as a whole
/// directory or file name, so serverlessLogo does not.
pub fn is_server_path(rel: &str) -> bool {
    path_words(rel).iter().any(|word| {
        word == "serverside"
            || word
                .strip_suffix('s')
                .unwrap_or(word)
                .strip_suffix("server")
                .is_some_and(|prefix| !prefix.ends_with("ob") && !prefix.ends_with("pre"))
    }) || rel.split('/').any(|segment| {
        segment
            .split('.')
            .next()
            .is_some_and(|name| name.eq_ignore_ascii_case("serverless"))
    })
}

pub fn inspect(content: &str, ext: &str) -> SourceSignals {
    if !SIGNAL_WORDS.iter().any(|word| content.contains(word)) {
        return SourceSignals::default();
    }
    let markup = matches!(ext, "astro" | "svelte" | "vue");
    let mut strings = Vec::new();
    let code = read_code(content, markup, &mut strings);
    let imports = runtime_imports(&code, &strings);
    let uses_any = |packages: &[&str]| {
        imports.iter().any(|name| {
            packages.iter().any(|package| {
                name.strip_prefix(package)
                    .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
            })
        })
    };
    SourceSignals {
        has_console_call: ["log", "debug", "warn"]
            .iter()
            .any(|method| has_sequence(&code, &["console", ".", method, "("])),
        uses_gsap: uses_any(&GSAP_PACKAGES),
        has_gsap_cleanup: has_sequence(&code, &["gsap", ".", "context", "("])
            || has_sequence(&code, &["useGSAP", "("])
            || has_sequence(&code, &[".", "revert", "("])
            || has_sequence(&code, &["ScrollTrigger", ".", "getAll", "(", ")"]),
        uses_three: uses_any(&THREE_PACKAGES),
        has_three_dispose: has_sequence(&code, &[".", "dispose", "("]),
        uses_lenis: uses_any(&LENIS_PACKAGES),
        has_ticker_sync: has_sequence(&code, &["gsap", ".", "ticker", ".", "add", "("]),
    }
}

/// Whether build config code sets a production source map option to true. Option names are exact.
pub fn enables_sourcemaps(content: &str) -> bool {
    let options = ["sourcemap", "productionBrowserSourceMaps"];
    if !options.iter().any(|option| content.contains(option)) {
        return false;
    }
    let code = read_code(content, false, &mut Vec::new());
    options.iter().any(|option| {
        keyword_uses(&code, option).any(|(_, rest)| {
            after(rest, ":")
                .and_then(|value| after(value, "true"))
                .is_some_and(|rest| !rest.bytes().next().is_some_and(is_word))
        })
    })
}

fn is_word(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_'
}

fn ends_with_word(text: &str) -> bool {
    text.bytes().last().is_some_and(is_word)
}

/// The text after `token`, ignoring whitespace before it.
fn after<'a>(text: &'a str, token: &str) -> Option<&'a str> {
    text.trim_start().strip_prefix(token)
}

/// Finds the tokens in order with optional whitespace between them. A leading word must be whole.
fn has_sequence(code: &str, tokens: &[&str]) -> bool {
    let whole_word = is_word(tokens[0].as_bytes()[0]);
    code.match_indices(tokens[0]).any(|(at, first)| {
        !(whole_word && ends_with_word(&code[..at]))
            && tokens[1..]
                .iter()
                .try_fold(&code[at + first.len()..], |rest, token| after(rest, token))
                .is_some()
    })
}

/// Text before and after each use of a keyword that is not a property name. Spread is allowed.
fn keyword_uses<'a>(
    code: &'a str,
    keyword: &'a str,
) -> impl Iterator<Item = (&'a str, &'a str)> + 'a {
    code.match_indices(keyword)
        .map(move |(at, _)| (&code[..at], &code[at + keyword.len()..]))
        .filter(|(before, rest)| {
            let property = before.ends_with(['.', '$']) && !before.ends_with("...");
            !property && !ends_with_word(before) && !rest.bytes().next().is_some_and(is_word)
        })
}

/// Reads a string placeholder written by read_code: its index and the text after it.
fn literal(text: &str) -> Option<(usize, &str)> {
    let (index, rest) = after(text, "\"")?.split_once('"')?;
    Some((index.parse().ok()?, rest))
}

/// Removes a final word, which must be whole.
fn strip_last_word<'a>(text: &'a str, word: &str) -> Option<&'a str> {
    text.trim_end()
        .strip_suffix(word)
        .filter(|rest| !ends_with_word(rest))
}

/// Splits `clause from "0"` into the clause and the string index.
fn clause_and_source<'a>(rest: &'a str, excluded: &[char]) -> Option<(&'a str, usize)> {
    let end = rest.find(|ch| ch == '"' || excluded.contains(&ch))?;
    let (index, _) = literal(&rest[end..])?;
    let clause = strip_last_word(&rest[..end], "from")?.trim();
    (!clause.is_empty()).then_some((clause, index))
}

/// Whether an import or export clause names only types, so that TypeScript removes it.
fn is_type_only(clause: &str) -> bool {
    if let Some(rest) = clause.strip_prefix("type") {
        let name = rest.trim_start();
        if name.starts_with(['{', '*'])
            || (name.len() < rest.len() && !name.is_empty() && !name.starts_with(','))
        {
            return true;
        }
    }
    let Some(names) = clause
        .strip_prefix('{')
        .and_then(|text| text.strip_suffix('}'))
    else {
        return false;
    };
    let mut names = names
        .split(',')
        .map(|name| name.split_whitespace().collect::<Vec<_>>())
        .filter(|words| !words.is_empty())
        .peekable();
    // "type as x" renames a value called type.
    names.peek().is_some()
        && names.all(|words| {
            words.len() > 1 && words[0] == "type" && !(words.len() == 3 && words[1] == "as")
        })
}

/// Whether an export clause is a list or a star, optionally after `type`.
fn is_re_export(clause: &str) -> bool {
    let body = clause.strip_prefix("type").unwrap_or(clause).trim_start();
    match body.strip_prefix('{') {
        Some(names) => names.find(['{', '}']) == Some(names.len() - 1),
        None => body.starts_with('*') && !body.contains(['{', '}']),
    }
}

/// Index of the string in `import("x")`, unless the call is a type query.
fn dynamic_import(before: &str, rest: &str) -> Option<usize> {
    let (index, rest) = literal(after(rest, "(")?)?;
    let rest = match after(rest, ",") {
        Some(options) => &options[options.find(')')?..],
        None => rest,
    };
    let rest = after(rest, ")")?;
    if strip_last_word(before, "typeof").is_some() {
        return None;
    }
    // import("x").Name is a type. At run time only promise methods follow directly.
    let member = after(rest, ".").map_or("", |rest| {
        let rest = rest.trim_start();
        let end = rest
            .bytes()
            .position(|byte| !is_word(byte))
            .unwrap_or(rest.len());
        &rest[..end]
    });
    matches!(member, "" | "then" | "catch" | "finally").then_some(index)
}

/// Whether the text ends with `import type Name =`.
fn is_type_import_equals(before: &str) -> bool {
    let Some(head) = before.trim_end().strip_suffix('=') else {
        return false;
    };
    let head = head
        .trim_end()
        .trim_end_matches(|ch: char| ch.is_ascii_alphanumeric() || ch == '_' || ch == '$');
    strip_last_word(head, "type")
        .and_then(|head| strip_last_word(head, "import"))
        .is_some()
}

/// Specifiers of imports, re-exports and require calls that remain at run time.
fn runtime_imports<'a>(code: &str, strings: &[&'a str]) -> Vec<&'a str> {
    let mut found = Vec::new();
    for (before, rest) in keyword_uses(code, "import") {
        if let Some((index, _)) = literal(rest) {
            found.push(index);
        } else if let Some((clause, index)) =
            clause_and_source(rest, &['`', ';', '(', ')', '=', '.', '<', '>', '/'])
        {
            if !is_type_only(clause) {
                found.push(index);
            }
        } else {
            found.extend(dynamic_import(before, rest));
        }
    }
    for (_, rest) in keyword_uses(code, "export") {
        if let Some((clause, index)) = clause_and_source(rest, &[';', '(', ')', '=', '.']) {
            if is_re_export(clause) && !is_type_only(clause) {
                found.push(index);
            }
        }
    }
    for (before, rest) in keyword_uses(code, "require") {
        let call = after(rest, "(")
            .and_then(literal)
            .filter(|(_, rest)| after(rest, ")").is_some());
        if let Some((index, _)) = call {
            if !is_type_import_equals(before) {
                found.push(index);
            }
        }
    }
    found
        .into_iter()
        .filter_map(|index| strings.get(index).copied())
        .collect()
}

/// Index after the quoted string at `start`, or None when it does not close on its line.
fn string_end(src: &[u8], start: usize) -> Option<usize> {
    let mut i = start + 1;
    while i < src.len() && src[i] != b'\n' {
        if src[i] == b'\\' {
            i += 1;
        } else if src[i] == src[start] {
            return Some(i + 1);
        }
        i += 1;
    }
    None
}

/// Index after the regular expression body at `start`, or None when it does not close on its line.
fn regex_end(src: &[u8], start: usize) -> Option<usize> {
    let mut in_class = false;
    let mut i = start + 1;
    while i < src.len() && src[i] != b'\n' {
        match src[i] {
            b'\\' => i += 1,
            b'[' => in_class = true,
            b']' => in_class = false,
            b'/' if !in_class => return Some(i + 1),
            _ => {}
        }
        i += 1;
    }
    None
}

/// Whether a slash after this text starts a regular expression instead of a division or a tag end.
fn regex_may_follow(before: &[u8]) -> bool {
    let text = before.trim_ascii_end();
    let Some(last) = text.last() else {
        return true;
    };
    if text.ends_with(b"++") || text.ends_with(b"--") {
        return false;
    }
    b"(,=:[!&|?{;+-*%~^".contains(last)
        || text.ends_with(b"=>")
        || text
            .strip_suffix(b"return")
            .is_some_and(|head| head.last().is_none_or(|byte| !is_word(*byte)))
}

fn find(src: &[u8], from: usize, needle: &[u8]) -> Option<usize> {
    src[from..]
        .windows(needle.len())
        .position(|window| window == needle)
        .map(|at| from + at)
}

fn is_identifier(byte: u8) -> bool {
    is_word(byte) || byte == b'$'
}

/// Whether a quote after this text starts a string. After other words it is an apostrophe.
fn string_may_follow(before: &[u8]) -> bool {
    match before.last() {
        Some(byte) if is_identifier(*byte) || !byte.is_ascii() => {
            STRING_KEYWORDS.iter().any(|keyword| {
                before.strip_suffix(keyword.as_bytes()).is_some_and(|head| {
                    head.last()
                        .is_none_or(|byte| !is_identifier(*byte) && *byte != b'.')
                })
            })
        }
        _ => true,
    }
}

/// Whether a quote after this text opens an attribute whose value is code, such as @click or
/// onclick.
fn is_code_attribute(before: &[u8]) -> bool {
    let Some(head) = before.strip_suffix(b"=") else {
        return false;
    };
    let Some(space) = head.iter().rposition(u8::is_ascii_whitespace) else {
        return false;
    };
    let name = &head[space + 1..];
    let prefixed = match name {
        [b'@' | b':', ..] | [b'v', b'-', ..] => true,
        [b'o', b'n', next, ..] => next.is_ascii_lowercase() || *next == b':',
        _ => false,
    };
    prefixed && !name.iter().any(|byte| b"\"'=<>".contains(byte))
}

/// Keeps executable code only. Comments become a space, regular expressions become /r/, template
/// text is dropped and each string becomes its index in `strings`, in double quotes. No other
/// double quotes remain, so "0" always stands for a whole literal.
fn read_code<'a>(text: &'a str, markup: bool, strings: &mut Vec<&'a str>) -> String {
    let src = text.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(src.len());
    let mut in_template = false;
    // Open braces inside each enclosing template expression, innermost last.
    let mut expressions: Vec<usize> = Vec::new();
    let mut i = 0;

    while i < src.len() {
        let ch = src[i];
        let rest = &src[i..];
        // The last kept bytes are enough to classify a slash or quote.
        let tail = &out[out.len().saturating_sub(64)..];
        let mut end = i + 1;
        // Replaces the source text up to end.
        let mut replacement: Option<String> = None;
        if in_template {
            if ch == b'`' {
                in_template = false;
            } else if rest.starts_with(b"${") {
                in_template = false;
                expressions.push(0);
                end = i + 2;
            } else {
                end = if ch == b'\\' { i + 2 } else { end };
                replacement = Some(String::new());
            }
        } else if ch == b'\\' {
            end = i + 2;
            replacement = Some(" ".into());
        } else if rest.starts_with(b"//") && (i == 0 || src[i - 1] != b':') {
            // The colon check keeps URLs in markup text.
            end = find(src, i, b"\n").unwrap_or(src.len());
            replacement = Some(" ".into());
        } else if rest.starts_with(b"/*") || (markup && rest.starts_with(b"<!--")) {
            let (open, close): (&[u8], &[u8]) = if ch == b'/' {
                (b"/*", b"*/")
            } else {
                (b"<!--", b"-->")
            };
            if let Some(at) = find(src, i + open.len(), close) {
                end = at + close.len();
                replacement = Some(" ".into());
            }
        } else if ch == b'"' || ch == b'\'' {
            let attribute_end = if markup && is_code_attribute(tail) {
                find(src, i + 1, &[ch])
            } else {
                None
            };
            replacement = Some(if let Some(at) = attribute_end {
                end = at + 1;
                format!(";{};", read_code(&text[i + 1..at], markup, strings))
            } else if let Some(closing) = string_end(src, i).filter(|_| string_may_follow(tail)) {
                end = closing;
                strings.push(&text[i + 1..end - 1]);
                format!("\"{}\"", strings.len() - 1)
            } else {
                " ".into()
            });
        } else if ch == b'/' && regex_may_follow(tail) {
            if let Some(closing) = regex_end(src, i) {
                end = closing;
                replacement = Some("/r/".into());
            }
        } else if ch == b'`' {
            in_template = rest[1..].contains(&b'`');
        } else if let Some(depth) = expressions.last_mut() {
            if ch == b'{' {
                *depth += 1;
            } else if ch == b'}' && *depth > 0 {
                *depth -= 1;
            } else if ch == b'}' {
                expressions.pop();
                in_template = true;
            }
        }
        match replacement {
            Some(text) => out.extend_from_slice(text.as_bytes()),
            None => out.extend_from_slice(&src[i..end]),
        }
        i = end;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(test)]
mod tests {
    use super::is_server_path;

    #[test]
    fn server_paths() {
        for path in [
            "server/a.ts",
            "src/webserver.ts",
            "JobServer.ts",
            "observer/server.ts",
            "HTTPServer.ts",
            "src/serverless/a.ts",
            "Serverless.config.ts",
        ] {
            assert!(is_server_path(path), "{path}");
        }
        for path in [
            "observer.ts",
            "İ/ResizeObserver.ts",
            "preserveRatio.ts",
            "serverlessLogo.ts",
            "my-serverless/a.ts",
            "OBSERVERS/a.ts",
        ] {
            assert!(!is_server_path(path), "{path}");
        }
    }
}
