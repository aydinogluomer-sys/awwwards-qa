/*
 * Source matching rules shared with cmd/fast-scan/source.go and crates/fast-scan/src/source.rs.
 * Comments are found lexically, without a full parser. When the text is ambiguous it is kept,
 * because a reported comment is easier to spot than a hidden console call.
 */

const CONSOLE_CALL = /\bconsole\.(log|debug|warn)\s*\(/;
const MARKUP_EXTENSIONS: ReadonlySet<string> = new Set([".astro", ".svelte", ".vue"]);

/** True for paths that name a server. Words such as "observer" and "preserver" do not count. */
export function isServerPath(rel: string): boolean {
  return /(?<![oO]b|[pP]re)server/.test(rel);
}

export function hasConsoleCall(content: string, ext: string): boolean {
  return CONSOLE_CALL.test(content) && CONSOLE_CALL.test(stripComments(content, MARKUP_EXTENSIONS.has(ext)));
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
  return text === "" || "(,=:[!&|?{;+-*%~^".includes(text.slice(-1)) || text.endsWith("=>") || /\breturn$/.test(text);
}

/** Replaces comments with a space. Strings, template literals and regular expressions are kept. */
export function stripComments(src: string, markup: boolean): string {
  const out: string[] = [];
  // The last kept characters, enough to classify a slash without joining the output.
  let tail = "";
  const keep = (text: string): void => {
    out.push(text);
    tail = (tail + text).slice(-64);
  };
  let i = 0;
  let inTemplate = false;
  // Open braces inside each enclosing template expression, innermost last.
  const expressions: number[] = [];

  while (i < src.length) {
    const ch = src[i]!;
    let end = i + 1;
    if (ch === "\\") {
      end = Math.min(i + 2, src.length);
    } else if (inTemplate) {
      if (ch === "`") {
        inTemplate = false;
      } else if (src.startsWith("${", i)) {
        inTemplate = false;
        expressions.push(0);
        end = i + 2;
      }
    } else if (src.startsWith("//", i) && src[i - 1] !== ":") {
      // The colon check keeps URLs in markup text.
      const newline = src.indexOf("\n", i);
      i = newline < 0 ? src.length : newline;
      keep(" ");
      continue;
    } else if (src.startsWith("/*", i) || (markup && src.startsWith("<!--", i))) {
      const [open, close] = ch === "/" ? ["/*", "*/"] : ["<!--", "-->"];
      const closing = src.indexOf(close!, i + open!.length);
      if (closing >= 0) {
        i = closing + close!.length;
        keep(" ");
        continue;
      }
    } else if (ch === '"' || ch === "'") {
      end = Math.max(end, stringEnd(src, i));
    } else if (ch === "/" && regexMayFollow(tail)) {
      end = Math.max(end, regexEnd(src, i));
    } else if (ch === "`") {
      inTemplate = true;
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
    keep(src.slice(i, end));
    i = end;
  }
  return out.join("");
}
