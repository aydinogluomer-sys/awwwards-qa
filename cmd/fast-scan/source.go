package main

import (
	"regexp"
	"slices"
	"strings"
)

// Source matching rules shared with src/static/source-text.ts and crates/fast-scan/src/source.rs.
// Comments are found lexically, without a full parser. When the text is ambiguous it is kept,
// because a reported comment is easier to spot than a hidden console call.

var (
	consoleCall   = regexp.MustCompile(`\bconsole\.(log|debug|warn)\s*\(`)
	returnKeyword = regexp.MustCompile(`\breturn$`)
	markupExts    = []string{".astro", ".svelte", ".vue"}
)

// isServerPath is true for paths that name a server in any case. Words such as "observer" and
// "preserver" do not count, but a capital S as in "JobServer" always does.
func isServerPath(rel string) bool {
	lower := strings.ToLower(rel)
	if len(lower) != len(rel) {
		rel = lower // Lowercasing moved the offsets, so capitals cannot be compared.
	}
	for from := 0; ; {
		at := strings.Index(lower[from:], "server")
		if at < 0 {
			return false
		}
		at += from
		before := lower[:at]
		if rel[at] == 'S' || !(strings.HasSuffix(before, "ob") || strings.HasSuffix(before, "pre")) {
			return true
		}
		from = at + 1
	}
}

func hasConsoleCall(content, ext string) bool {
	return consoleCall.MatchString(content) &&
		consoleCall.MatchString(stripComments(content, slices.Contains(markupExts, ext)))
}

// stringEnd returns the index after the quoted string at start, or -1 when it does not close on
// its line.
func stringEnd(src string, start int) int {
	for i := start + 1; i < len(src) && src[i] != '\n'; i++ {
		switch src[i] {
		case '\\':
			i++
		case src[start]:
			return i + 1
		}
	}
	return -1
}

// regexEnd returns the index after the regular expression body at start, or -1 when it does not
// close on its line.
func regexEnd(src string, start int) int {
	inClass := false
	for i := start + 1; i < len(src) && src[i] != '\n'; i++ {
		switch src[i] {
		case '\\':
			i++
		case '[':
			inClass = true
		case ']':
			inClass = false
		case '/':
			if !inClass {
				return i + 1
			}
		}
	}
	return -1
}

// regexMayFollow tells whether a slash after this text starts a regular expression instead of a
// division or a tag end.
func regexMayFollow(before string) bool {
	text := strings.TrimSpace(before)
	return text == "" || strings.IndexByte("(,=:[!&|?{;+-*%~^", text[len(text)-1]) >= 0 ||
		strings.HasSuffix(text, "=>") || returnKeyword.MatchString(text)
}

// stripComments replaces comments with a space. Strings, template literals and regular
// expressions are kept.
func stripComments(src string, markup bool) string {
	out := make([]byte, 0, len(src))
	inTemplate := false
	// Open braces inside each enclosing template expression, innermost last.
	var expressions []int

	for i := 0; i < len(src); {
		ch, rest := src[i], src[i:]
		end := i + 1
		last := len(expressions) - 1
		switch {
		case ch == '\\':
			end = min(i+2, len(src))
		case inTemplate:
			if ch == '`' {
				inTemplate = false
			} else if strings.HasPrefix(rest, "${") {
				inTemplate = false
				expressions = append(expressions, 0)
				end = i + 2
			}
		// The colon check keeps URLs in markup text.
		case strings.HasPrefix(rest, "//") && (i == 0 || src[i-1] != ':'):
			out = append(out, ' ')
			newline := strings.IndexByte(rest, '\n')
			if newline < 0 {
				return string(out)
			}
			i += newline
			continue
		case strings.HasPrefix(rest, "/*") || (markup && strings.HasPrefix(rest, "<!--")):
			open, closer := "/*", "*/"
			if ch == '<' {
				open, closer = "<!--", "-->"
			}
			if at := strings.Index(rest[len(open):], closer); at >= 0 {
				out = append(out, ' ')
				i += len(open) + at + len(closer)
				continue
			}
		case ch == '"' || ch == '\'':
			end = max(end, stringEnd(src, i))
		case ch == '/' && regexMayFollow(string(out[max(0, len(out)-64):])):
			end = max(end, regexEnd(src, i))
		case ch == '`':
			inTemplate = true
		case last >= 0 && ch == '{':
			expressions[last]++
		case last >= 0 && ch == '}':
			if expressions[last] == 0 {
				expressions = expressions[:last]
				inTemplate = true
			} else {
				expressions[last]--
			}
		}
		out = append(out, src[i:end]...)
		i = end
	}
	return string(out)
}
