//! Source matching rules shared with src/static/source-text.ts and cmd/fast-scan/source.go.
//! Comments are found lexically, without a full parser. When the text is ambiguous it is kept,
//! because a reported comment is easier to spot than a hidden console call.

/// True for paths that name a server in any case. Words such as "observer" and "preserver" do
/// not count, but a capital S as in "JobServer" always does.
pub fn is_server_path(rel: &str) -> bool {
    let lower = rel.to_ascii_lowercase();
    lower.match_indices("server").any(|(at, _)| {
        let before = &lower[..at];
        rel.as_bytes()[at] == b'S' || !(before.ends_with("ob") || before.ends_with("pre"))
    })
}

pub fn has_console_call(content: &str, ext: &str) -> bool {
    let markup = matches!(ext, "astro" | "svelte" | "vue");
    contains_call(content) && contains_call(&strip_comments(content, markup))
}

fn is_word(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_'
}

/// Matches `\bconsole\.(log|debug|warn)\s*\(`.
fn contains_call(text: &str) -> bool {
    text.match_indices("console.").any(|(at, prefix)| {
        let rest = &text[at + prefix.len()..];
        (at == 0 || !is_word(text.as_bytes()[at - 1]))
            && ["log", "debug", "warn"].iter().any(|method| {
                rest.strip_prefix(method)
                    .is_some_and(|tail| tail.trim_start().starts_with('('))
            })
    })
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

/// Replaces comments with a space. Strings, template literals and regular expressions are kept.
fn strip_comments(text: &str, markup: bool) -> String {
    let src = text.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(src.len());
    let mut in_template = false;
    // Open braces inside each enclosing template expression, innermost last.
    let mut expressions: Vec<usize> = Vec::new();
    let mut i = 0;

    while i < src.len() {
        let ch = src[i];
        let rest = &src[i..];
        let mut end = i + 1;
        if ch == b'\\' {
            end = (i + 2).min(src.len());
        } else if in_template {
            if ch == b'`' {
                in_template = false;
            } else if rest.starts_with(b"${") {
                in_template = false;
                expressions.push(0);
                end = i + 2;
            }
        } else if rest.starts_with(b"//") && (i == 0 || src[i - 1] != b':') {
            // The colon check keeps URLs in markup text.
            i = find(src, i, b"\n").unwrap_or(src.len());
            out.push(b' ');
            continue;
        } else if rest.starts_with(b"/*") || (markup && rest.starts_with(b"<!--")) {
            let (open, close): (&[u8], &[u8]) = if ch == b'/' {
                (b"/*", b"*/")
            } else {
                (b"<!--", b"-->")
            };
            if let Some(at) = find(src, i + open.len(), close) {
                i = at + close.len();
                out.push(b' ');
                continue;
            }
        } else if ch == b'"' || ch == b'\'' {
            end = string_end(src, i).unwrap_or(end);
        } else if ch == b'/' && regex_may_follow(&out[out.len().saturating_sub(64)..]) {
            end = regex_end(src, i).unwrap_or(end);
        } else if ch == b'`' {
            in_template = true;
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
        out.extend_from_slice(&src[i..end]);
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
        ] {
            assert!(is_server_path(path), "{path}");
        }
        for path in ["observer.ts", "İ/ResizeObserver.ts", "preserveRatio.ts"] {
            assert!(!is_server_path(path), "{path}");
        }
    }
}
