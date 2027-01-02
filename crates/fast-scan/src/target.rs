//! Target validation and file discovery.
//!
//! Scan contract shared with the TypeScript and Go engines:
//! - Eligible files are regular files with a code or style extension, plus a parseable
//!   package.json in the root.
//! - Ignored directories are skipped by name below the target. The target itself is always scanned.
//! - The target may be a symbolic link. Links below it are reported but never followed, which
//!   keeps the scan inside the target and makes cycles impossible.
//! - An unreadable directory or eligible file makes the whole scan incomplete.

use std::collections::HashSet;
use std::ffi::OsStr;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use crate::package_json;

pub const DETAIL_LIMIT: usize = 8;

/// Why a scan cannot produce a verdict. `details` holds affected paths relative to the target.
pub struct ScanError {
    pub code: &'static str,
    pub message: String,
    pub details: Vec<String>,
}

impl ScanError {
    fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            details: Vec::new(),
        }
    }

    /// Maps a failure on the target itself. Failures below it are SCAN_INCOMPLETE instead.
    fn from_target(error: &io::Error) -> Self {
        // Windows reports names with forbidden characters as ERROR_INVALID_NAME, not as missing.
        let invalid_name = cfg!(windows) && error.raw_os_error() == Some(123);
        match error.kind() {
            io::ErrorKind::NotFound | io::ErrorKind::NotADirectory => Self::not_found(),
            _ if invalid_name => Self::not_found(),
            io::ErrorKind::PermissionDenied => Self::new(
                "TARGET_UNREADABLE",
                "Target directory cannot be read. Grant read permission and try again.",
            ),
            _ => Self::new(
                "FILESYSTEM_ERROR",
                format!("Target directory could not be accessed: {}", error),
            ),
        }
    }

    fn not_found() -> Self {
        Self::new(
            "TARGET_NOT_FOUND",
            "Target directory does not exist or is a broken symbolic link. Check the path and try again.",
        )
    }
}

/// Discloses scan coverage. A notice is not a finding and never affects the exit code.
pub struct ScanNotice {
    pub code: &'static str,
    pub message: String,
    pub details: Vec<String>,
}

#[derive(Default)]
pub struct PackageInfo {
    pub names: HashSet<String>,
    present: bool,
    valid: bool,
}

/// What the directory walk found. `links` and `unreadable` are relative paths.
#[derive(Default)]
pub struct TargetListing {
    pub files: Vec<PathBuf>,
    pub unreadable: Vec<String>,
    links: Vec<String>,
}

impl TargetListing {
    /// Validates and walks the target, returning the path to scan from.
    pub fn open(target: &OsStr) -> Result<(PathBuf, Self), ScanError> {
        let fail = |error: io::Error| ScanError::from_target(&error);
        // A blank target usually comes from an unset variable, so it is not the current directory.
        if target.is_empty() {
            return Err(ScanError::not_found());
        }
        let path = absolute(target);
        if !fs::metadata(&path).map_err(fail)?.is_dir() {
            return Err(ScanError::new(
                "TARGET_NOT_DIRECTORY",
                "Target is not a directory. Pass the project directory instead of a file.",
            ));
        }
        // Some Windows volumes cannot be canonicalized even though they are readable.
        let root = fs::canonicalize(&path).unwrap_or(path);
        let entries = list_dir(&root).map_err(fail)?;
        if entries.is_empty() {
            return Err(ScanError::new(
                "TARGET_EMPTY",
                "Target directory is empty. Pass a directory that contains a web project.",
            ));
        }
        let mut listing = Self::default();
        listing.walk(&root, entries);
        Ok((root, listing))
    }

    fn walk(&mut self, root: &Path, entries: Vec<fs::DirEntry>) {
        for entry in entries {
            if is_ignored_dir(&entry.file_name().to_string_lossy()) {
                continue;
            }
            let path = entry.path();
            let Ok(file_type) = entry.file_type() else {
                self.unreadable.push(relative_path(root, &path));
                continue;
            };
            if file_type.is_symlink() {
                self.links.push(relative_path(root, &path));
            } else if file_type.is_dir() {
                match list_dir(&path) {
                    Ok(children) => self.walk(root, children),
                    Err(_) => self.unreadable.push(relative_path(root, &path)),
                }
            } else if file_type.is_file() {
                let ext = extension(&path);
                if is_code(&ext) || is_style(&ext) {
                    self.files.push(path);
                }
            }
        }
    }

    pub fn read_package(&mut self, root: &Path) -> PackageInfo {
        let path = root.join("package.json");
        if !fs::symlink_metadata(&path).is_ok_and(|meta| meta.is_file()) {
            return PackageInfo::default();
        }
        let Ok(raw) = fs::read(&path) else {
            self.unreadable.push(relative_path(root, &path));
            return PackageInfo::default();
        };
        let names = package_json::dependency_names(&String::from_utf8_lossy(&raw));
        PackageInfo {
            present: true,
            valid: names.is_some(),
            names: names.unwrap_or_default(),
        }
    }

    /// Returns why the finished scan cannot produce a verdict, or `None` when it can.
    pub fn verify(&self, package: &PackageInfo) -> Option<ScanError> {
        if !self.unreadable.is_empty() {
            let mut error = ScanError::new(
                "SCAN_INCOMPLETE",
                format!(
                    "{} path(s) in the target could not be read, so no verdict was produced. Check permissions and file locks, then try again.",
                    self.unreadable.len()
                ),
            );
            error.details = limit_details(&self.unreadable);
            return Some(error);
        }
        if self.files.is_empty() && !package.valid {
            return Some(ScanError::new(
                "NO_SCANNABLE_FILES",
                "Target has no supported source or style files and no valid root package.json. Ignored directories and symbolic links are not scanned. Pass the project root.",
            ));
        }
        None
    }

    pub fn notices(&self, package: &PackageInfo) -> Vec<ScanNotice> {
        let mut notices = Vec::new();
        let mut add = |code, message: String, details| {
            notices.push(ScanNotice {
                code,
                message,
                details,
            })
        };
        if self.files.is_empty() {
            add(
                "NO_SOURCE_FILES",
                "No source or style files found. Only package.json dependencies were checked."
                    .into(),
                Vec::new(),
            );
        }
        if package.present && !package.valid {
            add(
                "INVALID_PACKAGE_JSON",
                "package.json is not a valid JSON object. Declared dependencies were not checked."
                    .into(),
                Vec::new(),
            );
        }
        if !self.links.is_empty() {
            add(
                "SYMLINKS_SKIPPED",
                format!(
                    "{} symbolic link(s) inside the target were not followed.",
                    self.links.len()
                ),
                limit_details(&self.links),
            );
        }
        notices
    }
}

/// Absolute form of the target for error reports, without the Windows verbatim prefix.
pub fn display_path(target: &OsStr) -> String {
    if target.is_empty() {
        return String::new();
    }
    absolute(target).to_string_lossy().into_owned()
}

fn absolute(target: &OsStr) -> PathBuf {
    // Collecting components drops trailing separators, as the other engines do.
    let path: PathBuf = Path::new(target).components().collect();
    std::path::absolute(&path).unwrap_or(path)
}

fn list_dir(dir: &Path) -> io::Result<Vec<fs::DirEntry>> {
    fs::read_dir(dir)?.collect()
}

fn limit_details(paths: &[String]) -> Vec<String> {
    let mut sorted = paths.to_vec();
    sorted.sort();
    sorted.truncate(DETAIL_LIMIT);
    sorted
}

pub fn relative_path(root: &Path, file: &Path) -> String {
    file.strip_prefix(root)
        .unwrap_or(file)
        .to_string_lossy()
        .replace('\\', "/")
}

pub fn extension(file: &Path) -> String {
    file.extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

pub fn is_code(ext: &str) -> bool {
    matches!(
        ext,
        "ts" | "tsx" | "js" | "jsx" | "mjs" | "astro" | "svelte" | "vue"
    )
}

pub fn is_style(ext: &str) -> bool {
    matches!(ext, "css" | "scss" | "astro" | "svelte" | "tsx" | "jsx")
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
