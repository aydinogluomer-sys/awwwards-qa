/*
 * Source matching rules shared with cmd/fast-scan/source.go and crates/fast-scan/src/source.rs.
 * Comments and literals are found lexically, without a full parser. When a quote, backtick or
 * comment opener looks like ordinary markup text it is not treated as a delimiter, so that it
 * cannot hide real code. Known limits are listed in PROGRESS.md.
 */

export interface SourceSignals {
  hasConsoleCall: boolean;
  usesGsap: boolean;
  hasGsapCleanup: boolean;
  usesThree: boolean;
  hasThreeDispose: boolean;
  usesLenis: boolean;
  syncsLenisWithGsap: boolean;
}

/** Packages whose import counts as usage. detectedFrameworks has its own list, for package.json only. */
const GSAP_PACKAGES = ["gsap", "@gsap/react"];
const LENIS_PACKAGES = ["lenis", "@studio-freight/lenis"];
const THREE_PACKAGES = ["three", "@react-three/fiber"];

const MARKUP_EXTENSIONS: ReadonlySet<string> = new Set([".astro", ".svelte", ".vue"]);

/** Every signal needs one of these words, so other files skip the lexer. */
const SIGNAL_WORD = /console|gsap|useGSAP|ScrollTrigger|lenis|three|revert|dispose/;

// These run on the output of readCode, where whitespace may replace comments.
const CONSOLE_CALL = /\bconsole\s*\.\s*(log|debug|warn)\s*\(/;
const GSAP_CLEANUP = /\bgsap\s*\.\s*context\s*\(|\buseGSAP\s*\(|\.\s*revert\s*\(|\bScrollTrigger\s*\.\s*getAll\s*\(\s*\)/;
const THREE_DISPOSE = /\.\s*dispose\s*\(/;
const TICKER_SYNC = /\bgsap\s*\.\s*ticker\s*\.\s*add\s*\(/;

/** Start of a keyword that is not a property name. Spread syntax is allowed. */
const START = String.raw`(?:^|[^\w$.]|\.\.\.)`;
const STATIC_IMPORT = new RegExp(String.raw`${START}import\b\s*(?:([^"\x60;()=.<>/]+?)\bfrom\s*)?"(\d+)"`, "g");
const RE_EXPORT = new RegExp(String.raw`${START}export\b\s*((?:type\b\s*)?(?:\{[^{}"]*\}|\*[^"{};()=.]*?))\s*\bfrom\s*"(\d+)"`, "g");
const DYNAMIC_IMPORT = new RegExp(String.raw`${START}(typeof\s+)?import\s*\(\s*"(\d+)"\s*(?:,[^)]*)?\)(?:\s*\.\s*(\w+))?`, "g");
const REQUIRE_CALL = new RegExp(String.raw`${START}(import\s+type\s+[\w$]+\s*=\s*)?require\s*\(\s*"(\d+)"\s*\)`, "g");

const SOURCEMAP_SETTING = new RegExp(String.raw`${START}(sourcemap|productionBrowserSourceMaps)\s*:\s*true\b`);

/**
 * True for paths with a server word, in any case: server, servers, serverside or a compound such
 * as webserver, but not observer or preserver. Words end at separators, digits and camelCase
 * humps. "serverless" counts only as a whole directory or file name, so serverlessLogo does not.
 */
export function isServerPath(rel: string): boolean {
  const words = rel.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+/g) ?? [];
  return words.some((word) => /(?<!ob|pre)servers?$|^serverside$/i.test(word)) ||
    /(^|\/)serverless(\/|\.|$)/i.test(rel);
}

export function inspectSource(content: string, ext: string): SourceSignals {
  const strings: string[] = [];
  const code = SIGNAL_WORD.test(content) ? readCode(content, MARKUP_EXTENSIONS.has(ext), strings) : "";
  const imports = runtimeImports(code, strings);
  const usesAny = (packages: readonly string[]): boolean =>
    imports.some((name) => packages.some((pkg) => name === pkg || name.startsWith(`${pkg}/`)));
  return {
    hasConsoleCall: CONSOLE_CALL.test(code),
    usesGsap: usesAny(GSAP_PACKAGES),
    hasGsapCleanup: GSAP_CLEANUP.test(code),
    usesThree: usesAny(THREE_PACKAGES),
    hasThreeDispose: THREE_DISPOSE.test(code),
    usesLenis: usesAny(LENIS_PACKAGES),
    syncsLenisWithGsap: TICKER_SYNC.test(code)
  };
}

/** Whether build config code sets a production source map option to true. Option names are exact. */
export function enablesSourcemaps(content: string): boolean {
  return /sourcemap|productionBrowserSourceMaps/.test(content) && SOURCEMAP_SETTING.test(readCode(content, false, []));
}

/** Whether an import or export clause names only types, so that TypeScript removes it. */
function isTypeOnly(clause: string): boolean {
  const text = clause.trim();
  if (/^type(\s*[{*]|\s+[^\s,])/.test(text)) return true;
  if (!text.startsWith("{") || !text.endsWith("}")) return false;
  const names = text.slice(1, -1).split(",").map((name) => name.trim()).filter((name) => name !== "");
  return names.length > 0 && names.every((name) => {
    const words = name.split(/\s+/);
    // "type as x" renames a value called type.
    return words.length > 1 && words[0] === "type" && !(words.length === 3 && words[1] === "as");
  });
}

/** Specifiers of imports, re-exports and require calls that remain at run time. */
function runtimeImports(code: string, strings: readonly string[]): string[] {
  const found: string[] = [];
  const add = (index: string | undefined): void => {
    const specifier = strings[Number(index)];
    if (specifier !== undefined) found.push(specifier);
  };
  for (const pattern of [STATIC_IMPORT, RE_EXPORT]) {
    for (const [, clause, index] of code.matchAll(pattern)) {
      if (!isTypeOnly(clause ?? "")) add(index);
    }
  }
  for (const [, typeQuery, index, member] of code.matchAll(DYNAMIC_IMPORT)) {
    // import("x").Name is a type. At run time only promise methods follow directly.
    if (!typeQuery && (!member || ["then", "catch", "finally"].includes(member))) add(index);
  }
  for (const [, typeImport, index] of code.matchAll(REQUIRE_CALL)) {
    if (!typeImport) add(index);
  }
  return found;
}

/** Index after the quoted string starting at start, or -1 when it does not close on its line. */
function stringEnd(src: string, start: number): number {
  for (let i = start + 1; i < src.length && src[i] !== "\n"; i++) {
    if (src[i] === "\\") i++;
    else if (src[i] === src[start]) return i + 1;
  }
  return -1;
}

/** Index after the regular expression body starting at start, or -1 when it does not close on its line. */
function regexEnd(src: string, start: number): number {
  let inClass = false;
  for (let i = start + 1; i < src.length && src[i] !== "\n"; i++) {
    if (src[i] === "\\") i++;
    else if (src[i] === "[") inClass = true;
    else if (src[i] === "]") inClass = false;
    else if (src[i] === "/" && !inClass) return i + 1;
  }
  return -1;
}

/** Whether a slash after this text starts a regular expression instead of a division or a tag end. */
function regexMayFollow(before: string): boolean {
  const text = before.trimEnd();
  if (text.endsWith("++") || text.endsWith("--")) return false;
  return text === "" || "(,=:[!&|?{;+-*%~^".includes(text.slice(-1)) || text.endsWith("=>") || /\breturn$/.test(text);
}

/** Whether a quote after this text starts a string. After other words it is an apostrophe. */
function stringMayFollow(before: string): boolean {
  return !/[\w$\x80-\uffff]$/.test(before) ||
    /(^|[^\w$.])(from|import|export|return|case|typeof|in|of|else|default|throw|new|await|yield|void|delete|extends|instanceof|as|do)$/.test(before);
}

/** Whether a quote after this text opens an attribute whose value is code, such as @click or onclick. */
function isCodeAttribute(before: string): boolean {
  return /\s(@|:|v-|on[a-z:])[^\s"'=<>]*=$/.test(before);
}

/**
 * Keeps executable code only. Comments become a space, regular expressions become /r/, template
 * text is dropped and each string becomes its index in strings, in double quotes. No other double
 * quotes remain, so "0" always stands for a whole literal.
 */
function readCode(src: string, markup: boolean, strings: string[]): string {
  const out: string[] = [];
  // The last kept characters, enough to classify a slash or quote without joining the output.
  let tail = "";
  const keep = (text: string): void => {
    out.push(text);
    tail = (tail + text).slice(-64);
  };
  const plainCode = /[^\\"'`\/{}<]+/y;
  let i = 0;
  let inTemplate = false;
  // Open braces inside each enclosing template expression, innermost last.
  const expressions: number[] = [];

  while (i < src.length) {
    const ch = src[i]!;
    let end = i + 1;
    let text = ch;
    if (inTemplate) {
      text = "";
      if (ch === "\\") {
        end = i + 2;
      } else if (ch === "`") {
        inTemplate = false;
        text = ch;
      } else if (src.startsWith("${", i)) {
        inTemplate = false;
        expressions.push(0);
        end = i + 2;
        text = "${";
      }
      if (text !== "") keep(text);
      i = end;
      continue;
    }
    plainCode.lastIndex = i;
    const plain = plainCode.exec(src);
    if (plain) {
      keep(plain[0]);
      i += plain[0].length;
      continue;
    }
    if (ch === "\\") {
      end = i + 2;
      text = " ";
    } else if (src.startsWith("//", i) && src[i - 1] !== ":") {
      // The colon check keeps URLs in markup text.
      const newline = src.indexOf("\n", i);
      end = newline < 0 ? src.length : newline;
      text = " ";
    } else if (src.startsWith("/*", i) || (markup && src.startsWith("<!--", i))) {
      const [open, close] = ch === "/" ? ["/*", "*/"] as const : ["<!--", "-->"] as const;
      const closing = src.indexOf(close, i + open.length);
      if (closing >= 0) {
        end = closing + close.length;
        text = " ";
      }
    } else if (ch === '"' || ch === "'") {
      text = " ";
      const attributeEnd = markup && isCodeAttribute(tail) ? src.indexOf(ch, i + 1) : -1;
      const closing = stringMayFollow(tail) ? stringEnd(src, i) : -1;
      if (attributeEnd >= 0) {
        end = attributeEnd + 1;
        text = `;${readCode(src.slice(i + 1, attributeEnd), markup, strings)};`;
      } else if (closing >= 0) {
        end = closing;
        text = `"${strings.push(src.slice(i + 1, end - 1)) - 1}"`;
      }
    } else if (ch === "/" && regexMayFollow(tail)) {
      const closing = regexEnd(src, i);
      if (closing >= 0) {
        end = closing;
        text = "/r/";
      }
    } else if (ch === "`") {
      inTemplate = src.includes("`", i + 1);
    } else if (expressions.length > 0 && ch === "{") {
      expressions[expressions.length - 1]!++;
    } else if (expressions.length > 0 && ch === "}") {
      if (expressions[expressions.length - 1] === 0) {
        expressions.pop();
        inTemplate = true;
      } else {
        expressions[expressions.length - 1]!--;
      }
    }
    keep(text);
    i = end;
  }
  return out.join("");
}
