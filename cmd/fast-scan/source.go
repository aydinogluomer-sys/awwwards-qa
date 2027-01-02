package main

import (
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// Source matching rules shared with src/static/source-text.ts and crates/fast-scan/src/source.rs.
// Comments and literals are found lexically, without a full parser. When a quote, backtick or
// comment opener looks like ordinary markup text it is not treated as a delimiter, so that it
// cannot hide real code. Known limits are listed in PROGRESS.md.

type sourceSignals struct {
	hasConsole    bool
	usesGsap      bool
	hasGsapClean  bool
	usesThree     bool
	hasThreeClean bool
	usesLenis     bool
	hasTickerSync bool
}

// keywordStart matches before a keyword that is not a property name. Spread syntax is allowed.
const keywordStart = `(?:^|[^\w$.]|\.\.\.)`

var (
	// Packages whose import counts as usage. detectStack has its own list, for package.json only.
	gsapPackages  = []string{"gsap", "@gsap/react"}
	lenisPackages = []string{"lenis", "@studio-freight/lenis"}
	threePackages = []string{"three", "@react-three/fiber"}

	markupExts = []string{".astro", ".svelte", ".vue"}

	// Every signal needs one of these words, so other files skip the lexer.
	signalWords = []string{"console", "gsap", "useGSAP", "ScrollTrigger", "lenis", "three", "revert", "dispose"}

	// These run on the output of readCode, where whitespace may replace comments.
	consoleCall  = regexp.MustCompile(`\bconsole\s*\.\s*(log|debug|warn)\s*\(`)
	gsapCleanup  = regexp.MustCompile(`\bgsap\s*\.\s*context\s*\(|\buseGSAP\s*\(|\.\s*revert\s*\(|\bScrollTrigger\s*\.\s*getAll\s*\(\s*\)`)
	threeDispose = regexp.MustCompile(`\.\s*dispose\s*\(`)
	tickerSync   = regexp.MustCompile(`\bgsap\s*\.\s*ticker\s*\.\s*add\s*\(`)

	staticImport  = regexp.MustCompile(keywordStart + `import\b\s*(?:([^"\x60;()=.<>/]+?)\bfrom\s*)?"(\d+)"`)
	reExport      = regexp.MustCompile(keywordStart + `export\b\s*((?:type\b\s*)?(?:\{[^{}"]*\}|\*[^"{};()=.]*?))\s*\bfrom\s*"(\d+)"`)
	dynamicImport = regexp.MustCompile(keywordStart + `(typeof\s+)?import\s*\(\s*"(\d+)"\s*(?:,[^)]*)?\)(?:\s*\.\s*(\w+))?`)
	requireCall   = regexp.MustCompile(keywordStart + `(import\s+type\s+[\w$]+\s*=\s*)?require\s*\(\s*"(\d+)"\s*\)`)
	sourcemapOn   = regexp.MustCompile(keywordStart + `(sourcemap|productionBrowserSourceMaps)\s*:\s*true\b`)
	typeClause    = regexp.MustCompile(`^type(\s*[{*]|\s+[^\s,])`)

	returnKeyword = regexp.MustCompile(`\breturn$`)
	wordEnd       = regexp.MustCompile(`[\w$]$`)
	stringKeyword = regexp.MustCompile(`(^|[^\w$.])(from|import|export|return|case|typeof|in|of|else|default|throw|new|await|yield|void|delete|extends|instanceof|as|do)$`)
	codeAttribute = regexp.MustCompile(`\s(@|:|v-|on[a-z:])[^\s"'=<>]*=$`)
)

// pathWords splits a path into lowercase words at separators, digits and camelCase humps.
func pathWords(rel string) []string {
	isUpper := func(i int) bool { return i < len(rel) && rel[i] >= 'A' && rel[i] <= 'Z' }
	isLower := func(i int) bool { return i < len(rel) && rel[i] >= 'a' && rel[i] <= 'z' }
	var words []string
	start := 0
	for i := 0; i <= len(rel); i++ {
		letter := isUpper(i) || isLower(i)
		hump := i > start && isUpper(i) && (isLower(i-1) || isLower(i+1))
		if letter && !hump {
			continue
		}
		if i > start {
			words = append(words, strings.ToLower(rel[start:i]))
		}
		start = i
		if !letter {
			start++
		}
	}
	return words
}

// isServerPath is true for paths with a server word, in any case: server, servers, serverside or
// a compound such as webserver, but not observer or preserver. "serverless" counts only as a
// whole directory or file name, so serverlessLogo does not.
func isServerPath(rel string) bool {
	for _, word := range pathWords(rel) {
		prefix, found := strings.CutSuffix(strings.TrimSuffix(word, "s"), "server")
		if word == "serverside" || (found && !strings.HasSuffix(prefix, "ob") && !strings.HasSuffix(prefix, "pre")) {
			return true
		}
	}
	for _, segment := range strings.Split(rel, "/") {
		name, _, _ := strings.Cut(segment, ".")
		if strings.EqualFold(name, "serverless") {
			return true
		}
	}
	return false
}

func inspectSource(content, ext string) sourceSignals {
	if !hasAnySubstr(content, signalWords) {
		return sourceSignals{}
	}
	var literals []string
	code := readCode(content, slices.Contains(markupExts, ext), &literals)
	imports := runtimeImports(code, literals)
	usesAny := func(packages []string) bool {
		return slices.ContainsFunc(imports, func(name string) bool {
			return slices.ContainsFunc(packages, func(pkg string) bool {
				return name == pkg || strings.HasPrefix(name, pkg+"/")
			})
		})
	}
	return sourceSignals{
		hasConsole:    consoleCall.MatchString(code),
		usesGsap:      usesAny(gsapPackages),
		hasGsapClean:  gsapCleanup.MatchString(code),
		usesThree:     usesAny(threePackages),
		hasThreeClean: threeDispose.MatchString(code),
		usesLenis:     usesAny(lenisPackages),
		hasTickerSync: tickerSync.MatchString(code),
	}
}

// enablesSourcemaps tells whether build config code sets a production source map option to true.
// Option names are exact.
func enablesSourcemaps(content string) bool {
	return hasAnySubstr(content, []string{"sourcemap", "productionBrowserSourceMaps"}) &&
		sourcemapOn.MatchString(readCode(content, false, &[]string{}))
}

// isTypeOnly tells whether an import or export clause names only types, so that TypeScript
// removes it.
func isTypeOnly(clause string) bool {
	text := strings.TrimSpace(clause)
	if typeClause.MatchString(text) {
		return true
	}
	if !strings.HasPrefix(text, "{") || !strings.HasSuffix(text, "}") {
		return false
	}
	found := false
	for _, name := range strings.Split(text[1:len(text)-1], ",") {
		words := strings.Fields(name)
		if len(words) == 0 {
			continue
		}
		found = true
		// "type as x" renames a value called type.
		if len(words) == 1 || words[0] != "type" || (len(words) == 3 && words[1] == "as") {
			return false
		}
	}
	return found
}

// runtimeImports returns the specifiers of imports, re-exports and require calls that remain at
// run time.
func runtimeImports(code string, literals []string) []string {
	var found []string
	add := func(index string) {
		if n, err := strconv.Atoi(index); err == nil && n < len(literals) {
			found = append(found, literals[n])
		}
	}
	for _, pattern := range []*regexp.Regexp{staticImport, reExport} {
		for _, m := range pattern.FindAllStringSubmatch(code, -1) {
			if !isTypeOnly(m[1]) {
				add(m[2])
			}
		}
	}
	for _, m := range dynamicImport.FindAllStringSubmatch(code, -1) {
		// import("x").Name is a type. At run time only promise methods follow directly.
		if m[1] == "" && slices.Contains([]string{"", "then", "catch", "finally"}, m[3]) {
			add(m[2])
		}
	}
	for _, m := range requireCall.FindAllStringSubmatch(code, -1) {
		if m[1] == "" {
			add(m[2])
		}
	}
	return found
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
	if strings.HasSuffix(text, "++") || strings.HasSuffix(text, "--") {
		return false
	}
	return text == "" || strings.IndexByte("(,=:[!&|?{;+-*%~^", text[len(text)-1]) >= 0 ||
		strings.HasSuffix(text, "=>") || returnKeyword.MatchString(text)
}

// stringMayFollow tells whether a quote after this text starts a string. After other words it is
// an apostrophe.
func stringMayFollow(before string) bool {
	afterWord := wordEnd.MatchString(before) || (before != "" && before[len(before)-1] >= 0x80)
	return !afterWord || stringKeyword.MatchString(before)
}

// readCode keeps executable code only. Comments become a space, regular expressions become /r/,
// template text is dropped and each string becomes its index in literals, in double quotes. No
// other double quotes remain, so "0" always stands for a whole literal.
func readCode(src string, markup bool, literals *[]string) string {
	out := make([]byte, 0, len(src))
	inTemplate := false
	// Open braces inside each enclosing template expression, innermost last.
	var expressions []int

	for i := 0; i < len(src); {
		ch, rest := src[i], src[i:]
		end := i + 1
		text := src[i:end]
		last := len(expressions) - 1
		// The last kept bytes are enough to classify a slash or quote.
		tail := func() string { return string(out[max(0, len(out)-64):]) }
		switch {
		case inTemplate:
			switch {
			case ch == '\\':
				end, text = i+2, ""
			case ch == '`':
				inTemplate = false
			case strings.HasPrefix(rest, "${"):
				inTemplate = false
				expressions = append(expressions, 0)
				end, text = i+2, "${"
			default:
				text = ""
			}
		case ch == '\\':
			end, text = i+2, " "
		// The colon check keeps URLs in markup text.
		case strings.HasPrefix(rest, "//") && (i == 0 || src[i-1] != ':'):
			end, text = len(src), " "
			if newline := strings.IndexByte(rest, '\n'); newline >= 0 {
				end = i + newline
			}
		case strings.HasPrefix(rest, "/*") || (markup && strings.HasPrefix(rest, "<!--")):
			open, closer := "/*", "*/"
			if ch == '<' {
				open, closer = "<!--", "-->"
			}
			if at := strings.Index(rest[len(open):], closer); at >= 0 {
				end, text = i+len(open)+at+len(closer), " "
			}
		case ch == '"' || ch == '\'':
			text = " "
			before := tail()
			if at := strings.IndexByte(rest[1:], ch); at >= 0 && markup && codeAttribute.MatchString(before) {
				end = i + at + 2
				text = ";" + readCode(src[i+1:end-1], markup, literals) + ";"
			} else if closing := stringEnd(src, i); closing >= 0 && stringMayFollow(before) {
				end = closing
				text = `"` + strconv.Itoa(len(*literals)) + `"`
				*literals = append(*literals, src[i+1:end-1])
			}
		case ch == '/' && regexMayFollow(tail()):
			if closing := regexEnd(src, i); closing >= 0 {
				end, text = closing, "/r/"
			}
		case ch == '`':
			inTemplate = strings.IndexByte(rest[1:], '`') >= 0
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
		out = append(out, text...)
		i = end
	}
	return string(out)
}
