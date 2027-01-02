mod package_json;

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

struct ScanAccumulator {
    console_files: Vec<String>,
    viewport_traps: Vec<String>,
    sourcemap_leaks: Vec<String>,
    uses_gsap: bool,
    has_gsap_cleanup: bool,
    uses_three: bool,
    has_three_dispose: bool,
    uses_lenis: bool,
    has_ticker_sync: bool,
}

impl ScanAccumulator {
    fn new() -> Self {
        Self {
            console_files: Vec::new(),
            viewport_traps: Vec::new(),
            sourcemap_leaks: Vec::new(),
            uses_gsap: false,
            has_gsap_cleanup: false,
            uses_three: false,
            has_three_dispose: false,
            uses_lenis: false,
            has_ticker_sync: false,
        }
    }
}

fn is_ignored_dir(name: &str) -> bool {
    matches!(
        name,
        "node_modules"
            | ".git"
            | ".next"
            | ".astro"
            | ".svelte-kit"
            | "dist"
            | "build"
            | "out"
            | "coverage"
            | "target"
            | ".awwwards-qa"
    )
}

fn collect_files(dir: &Path, out: &mut Vec<PathBuf>) {
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            let name = entry.file_name();
            if !is_ignored_dir(&name.to_string_lossy()) {
                collect_files(&path, out);
            }
        } else if path.is_file() {
            out.push(path);
        }
    }
}

fn json_escape(input: &str) -> String {
    let mut escaped = String::with_capacity(input.len() + 4);
    for ch in input.chars() {
        match ch {
            '"' => escaped.push_str("\\\""),
            '\\' => escaped.push_str("\\\\"),
            '\n' => escaped.push_str("\\n"),
            '\r' => escaped.push_str("\\r"),
            '\t' => escaped.push_str("\\t"),
            c => escaped.push(c),
        }
    }
    escaped
}

fn format_str_list(items: &[String], limit: usize) -> String {
    let slice: Vec<String> = items
        .iter()
        .take(limit)
        .map(|s| format!("\"{}\"", json_escape(s)))
        .collect();
    format!("[{}]", slice.join(", "))
}

/// Report label and the npm packages that imply it, in report order.
const FRAMEWORK_PACKAGES: [(&str, &[&str]); 7] = [
    ("astro", &["astro"]),
    ("svelte", &["svelte"]),
    ("nextjs", &["next"]),
    ("tailwindcss", &["tailwindcss"]),
    ("gsap", &["gsap"]),
    ("lenis", &["lenis", "@studio-freight/lenis"]),
    ("threejs", &["three", "@react-three/fiber"]),
];

fn detect_frameworks(root: &Path) -> Vec<&'static str> {
    let declared = fs::read(root.join("package.json"))
        .ok()
        .and_then(|raw| package_json::dependency_names(&String::from_utf8_lossy(&raw)))
        .unwrap_or_default();
    let found: Vec<&'static str> = FRAMEWORK_PACKAGES
        .iter()
        .filter(|(_, packages)| packages.iter().any(|name| declared.contains(*name)))
        .map(|(label, _)| *label)
        .collect();
    if found.is_empty() {
        vec!["vanilla"]
    } else {
        found
    }
}

fn inspect_file(root: &Path, file: &Path, acc: &mut ScanAccumulator) {
    let ext = file
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();

    let is_code = matches!(
        ext.as_str(),
        "ts" | "tsx" | "js" | "jsx" | "mjs" | "astro" | "svelte" | "vue"
    );
    let is_style = matches!(
        ext.as_str(),
        "css" | "scss" | "astro" | "svelte" | "tsx" | "jsx"
    );
    if !is_code && !is_style {
        return;
    }

    let content = match fs::read_to_string(file) {
        Ok(c) => c,
        Err(_) => return,
    };

    let rel = file
        .strip_prefix(root)
        .unwrap_or(file)
        .to_string_lossy()
        .replace('\\', "/");
    let lower_rel = rel.to_lowercase();

    let is_build_config = lower_rel.starts_with("astro.config.")
        || lower_rel.starts_with("next.config.")
        || lower_rel.starts_with("vite.config.")
        || lower_rel.starts_with("svelte.config.");
    if is_build_config
        && (content.contains("sourcemap: true")
            || content.contains("productionBrowserSourceMaps: true"))
    {
        acc.sourcemap_leaks.push(rel.clone());
    }

    if is_code
        && !lower_rel.contains("server")
        && !lower_rel.contains("cli.")
        && !lower_rel.contains("fast-scan")
    {
        if content.contains("console.log(")
            || content.contains("console.warn(")
            || content.contains("console.debug(")
        {
            acc.console_files.push(rel.clone());
        }
        if content.contains("from \"gsap\"") || content.contains("from 'gsap'") {
            acc.uses_gsap = true;
        }
        if content.contains("gsap.context(")
            || content.contains("useGSAP(")
            || content.contains(".revert(")
            || content.contains("ScrollTrigger.getAll()")
        {
            acc.has_gsap_cleanup = true;
        }
        if content.contains("from \"three\"")
            || content.contains("from 'three'")
            || content.contains("@react-three/fiber")
        {
            acc.uses_three = true;
        }
        if content.contains(".dispose(") {
            acc.has_three_dispose = true;
        }
        if content.contains("from \"lenis\"")
            || content.contains("from 'lenis'")
            || content.contains("@studio-freight/lenis")
        {
            acc.uses_lenis = true;
        }
        if content.contains("gsap.ticker.add") {
            acc.has_ticker_sync = true;
        }
    }

    if is_style
        && (content.contains("100vh")
            || content.contains("100vw")
            || content.contains("h-screen")
            || content.contains("w-screen"))
    {
        acc.viewport_traps.push(rel);
    }
}

fn main() {
    let started = Instant::now();
    let mut target_arg = String::from(".");
    let mut json_mode = false;

    for arg in env::args().skip(1) {
        if arg == "--json" {
            json_mode = true;
        } else if !arg.starts_with('-') && arg != "scan" {
            target_arg = arg;
        }
    }

    let root = fs::canonicalize(&target_arg).unwrap_or_else(|_| PathBuf::from(&target_arg));
    let frameworks = detect_frameworks(&root);

    let mut files = Vec::new();
    collect_files(&root, &mut files);

    let mut acc = ScanAccumulator::new();
    acc.uses_gsap = frameworks.contains(&"gsap");
    acc.uses_three = frameworks.contains(&"threejs");
    acc.uses_lenis = frameworks.contains(&"lenis");

    for file in &files {
        inspect_file(&root, file, &mut acc);
    }

    let mut passed: Vec<String> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();
    let mut failures: Vec<String> = Vec::new();

    if acc.sourcemap_leaks.is_empty() {
        passed.push(String::from(
            r##"{"id":"#3","status":"pass","message":"No explicit production sourcemap leaks in framework configs."}"##,
        ));
    } else {
        failures.push(format!(
            r##"{{"id":"#3","status":"fail","message":"Production source maps enabled in build config.","details":{}}}"##,
            format_str_list(&acc.sourcemap_leaks, 6)
        ));
    }

    if acc.console_files.is_empty() {
        passed.push(String::from(
            r##"{"id":"#1","status":"pass","message":"Zero client-side console.log/warn/debug statements in source tree."}"##,
        ));
    } else {
        failures.push(format!(
            r##"{{"id":"#1","status":"fail","message":"Client-side console statements found in {} file(s).","details":{}}}"##,
            acc.console_files.len(),
            format_str_list(&acc.console_files, 8)
        ));
    }

    if acc.viewport_traps.is_empty() {
        passed.push(String::from(
            r##"{"id":"#9/#12","status":"pass","message":"No 100vh/100vw or Tailwind w-screen/h-screen traps found."}"##,
        ));
    } else {
        warnings.push(format!(
            r##"{{"id":"#9/#12","status":"warn","message":"Detected 100vh/100vw or h-screen/w-screen traps in {} file(s).","details":{}}}"##,
            acc.viewport_traps.len(),
            format_str_list(&acc.viewport_traps, 8)
        ));
    }

    if acc.uses_gsap && !acc.has_gsap_cleanup {
        failures.push(String::from(
            r##"{"id":"#4a","status":"fail","message":"GSAP usage detected without gsap.context()/useGSAP()/revert() cleanup."}"##,
        ));
    }
    if acc.uses_three && !acc.has_three_dispose {
        failures.push(String::from(
            r##"{"id":"#4b","status":"fail","message":"Three.js detected without explicit .dispose() calls."}"##,
        ));
    }
    if acc.uses_gsap && acc.uses_lenis && !acc.has_ticker_sync {
        warnings.push(String::from(
            r##"{"id":"#5","status":"warn","message":"Both Lenis and GSAP detected without gsap.ticker.add() synchronization."}"##,
        ));
    }

    let exit_code = if failures.is_empty() { 0 } else { 1 };
    let duration_ms = started.elapsed().as_millis();
    let epoch_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let fw_json: Vec<String> = frameworks.iter().map(|f| format!("\"{}\"", f)).collect();
    let root_str = root.to_string_lossy().to_string();

    if json_mode {
        println!(
            "{{\n  \"target\": \"{}\",\n  \"mode\": \"static\",\n  \"prod\": false,\n  \"timestamp\": \"unix:{}\",\n  \"durationMs\": {},\n  \"passed\": [{}],\n  \"warnings\": [{}],\n  \"failures\": [{}],\n  \"detectedFrameworks\": [{}],\n  \"exitCode\": {}\n}}",
            json_escape(&root_str),
            epoch_secs,
            duration_ms,
            passed.join(", "),
            warnings.join(", "),
            failures.join(", "),
            fw_json.join(", "),
            exit_code
        );
    } else {
        println!(
            "[Rust Native Scanner] {} ({}ms) -> Passed: {}, Warnings: {}, Failures: {}",
            root_str,
            duration_ms,
            passed.len(),
            warnings.len(),
            failures.len()
        );
    }

    process::exit(exit_code);
}
