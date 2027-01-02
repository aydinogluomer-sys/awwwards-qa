mod package_json;
mod target;

use std::collections::HashSet;
use std::env;
use std::ffi::OsString;
use std::fs;
use std::path::Path;
use std::process;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use target::{ScanError, TargetListing};

const EXIT_SCAN_ERROR: i32 = 2;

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

fn json_escape(input: &str) -> String {
    let mut escaped = String::with_capacity(input.len() + 4);
    for ch in input.chars() {
        match ch {
            '"' => escaped.push_str("\\\""),
            '\\' => escaped.push_str("\\\\"),
            '\n' => escaped.push_str("\\n"),
            '\r' => escaped.push_str("\\r"),
            '\t' => escaped.push_str("\\t"),
            c if c < ' ' => escaped.push_str(&format!("\\u{:04x}", c as u32)),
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

fn detect_frameworks(declared: &HashSet<String>) -> Vec<&'static str> {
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

/// Returns false when the file cannot be read.
fn inspect_file(root: &Path, file: &Path, acc: &mut ScanAccumulator) -> bool {
    let ext = target::extension(file);
    let is_code = target::is_code(&ext);
    let is_style = target::is_style(&ext);

    // Lossy decoding keeps files in legacy encodings in the scan, like the other engines.
    let content = match fs::read(file) {
        Ok(raw) => String::from_utf8_lossy(&raw).into_owned(),
        Err(_) => return false,
    };

    let rel = target::relative_path(root, file);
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
    true
}

fn epoch_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Formats the `,"details":[...]` suffix shared by errors and notices.
fn details_suffix(details: &[String]) -> String {
    if details.is_empty() {
        String::new()
    } else {
        format!(
            ",\"details\":{}",
            format_str_list(details, target::DETAIL_LIMIT)
        )
    }
}

fn exit_with_error(
    target_arg: &OsString,
    started: Instant,
    json_mode: bool,
    error: &ScanError,
) -> ! {
    let target = target::display_path(target_arg);
    if json_mode {
        println!(
            "{{\n  \"target\": \"{}\",\n  \"mode\": \"static\",\n  \"prod\": false,\n  \"timestamp\": \"unix:{}\",\n  \"durationMs\": {},\n  \"status\": \"error\",\n  \"error\": {{\"code\":\"{}\",\"message\":\"{}\"{}}},\n  \"passed\": [],\n  \"warnings\": [],\n  \"failures\": [],\n  \"exitCode\": {}\n}}",
            json_escape(&target),
            epoch_secs(),
            started.elapsed().as_millis(),
            error.code,
            json_escape(&error.message),
            details_suffix(&error.details),
            EXIT_SCAN_ERROR
        );
    } else {
        eprintln!("Static scan error [{}]: {}", error.code, error.message);
        eprintln!(
            "   Target: {}",
            if target.is_empty() {
                "(blank)"
            } else {
                &target
            }
        );
        for detail in &error.details {
            eprintln!("   {}", detail);
        }
    }
    process::exit(EXIT_SCAN_ERROR);
}

fn main() {
    let started = Instant::now();
    let mut target_arg = OsString::from(".");
    let mut json_mode = false;

    for arg in env::args_os().skip(1) {
        if arg == "--json" {
            json_mode = true;
        } else if !arg.to_string_lossy().starts_with('-') && arg != "scan" {
            target_arg = arg;
        }
    }

    let (root, mut listing) = TargetListing::open(&target_arg)
        .unwrap_or_else(|error| exit_with_error(&target_arg, started, json_mode, &error));
    let package = listing.read_package(&root);
    let frameworks = detect_frameworks(&package.names);

    let mut acc = ScanAccumulator::new();
    acc.uses_gsap = frameworks.contains(&"gsap");
    acc.uses_three = frameworks.contains(&"threejs");
    acc.uses_lenis = frameworks.contains(&"lenis");

    for file in &listing.files {
        if !inspect_file(&root, file, &mut acc) {
            listing.unreadable.push(target::relative_path(&root, file));
        }
    }
    if let Some(error) = listing.verify(&package) {
        exit_with_error(&target_arg, started, json_mode, &error);
    }
    let notices = listing.notices(&package);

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

    let fw_json: Vec<String> = frameworks.iter().map(|f| format!("\"{}\"", f)).collect();
    let notices_field = if notices.is_empty() {
        String::new()
    } else {
        let items: Vec<String> = notices
            .iter()
            .map(|n| {
                format!(
                    "{{\"code\":\"{}\",\"message\":\"{}\"{}}}",
                    n.code,
                    json_escape(&n.message),
                    details_suffix(&n.details)
                )
            })
            .collect();
        format!("\n  \"notices\": [{}],", items.join(", "))
    };
    let root_str = root.to_string_lossy().to_string();

    if json_mode {
        println!(
            "{{\n  \"target\": \"{}\",\n  \"mode\": \"static\",\n  \"prod\": false,\n  \"timestamp\": \"unix:{}\",\n  \"durationMs\": {},\n  \"passed\": [{}],\n  \"warnings\": [{}],\n  \"failures\": [{}],\n  \"detectedFrameworks\": [{}],{}\n  \"exitCode\": {}\n}}",
            json_escape(&root_str),
            epoch_secs(),
            duration_ms,
            passed.join(", "),
            warnings.join(", "),
            failures.join(", "),
            fw_json.join(", "),
            notices_field,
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
        for notice in &notices {
            println!("  notice [{}] {}", notice.code, notice.message);
            for detail in &notice.details {
                println!("    {}", detail);
            }
        }
    }

    process::exit(exit_code);
}

#[cfg(test)]
mod tests {
    use super::json_escape;

    #[test]
    fn escapes_control_characters() {
        assert_eq!(json_escape("a\u{1}\n\"\\ş"), "a\\u0001\\n\\\"\\\\ş");
    }
}
