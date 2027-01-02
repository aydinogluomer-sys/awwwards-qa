package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"syscall"
	"time"
)

// Scan contract shared with the TypeScript and Rust engines:
//   - Eligible files are regular files with a code or style extension, plus a parseable
//     package.json in the root.
//   - Ignored directories are skipped by name below the target. The target itself is always scanned.
//   - The target may be a symbolic link. Links below it are reported but never followed, which
//     keeps the scan inside the target and makes cycles impossible.
//   - An unreadable directory or eligible file makes the whole scan incomplete.

const (
	exitScanError = 2
	detailLimit   = 8
)

var (
	codeExts  = []string{".ts", ".tsx", ".js", ".jsx", ".mjs", ".astro", ".svelte", ".vue"}
	styleExts = []string{".css", ".scss", ".astro", ".svelte", ".tsx", ".jsx"}
)

type scanError struct {
	Code    string   `json:"code"`
	Message string   `json:"message"`
	Details []string `json:"details,omitempty"`
}

// scanNotice discloses scan coverage. It is not a finding and never affects the exit code.
type scanNotice struct {
	Code    string   `json:"code"`
	Message string   `json:"message"`
	Details []string `json:"details,omitempty"`
}

type errorReport struct {
	Target     string         `json:"target"`
	Mode       string         `json:"mode"`
	Prod       bool           `json:"prod"`
	Timestamp  string         `json:"timestamp"`
	DurationMs int64          `json:"durationMs"`
	Status     string         `json:"status"`
	Error      *scanError     `json:"error"`
	Passed     []AuditFinding `json:"passed"`
	Warnings   []AuditFinding `json:"warnings"`
	Failures   []AuditFinding `json:"failures"`
	ExitCode   int            `json:"exitCode"`
}

// targetListing holds what the directory walk found. unreadable and links are relative paths.
type targetListing struct {
	files      []string
	links      []string
	unreadable []string
}

type packageInfo struct {
	names   map[string]bool
	present bool
	valid   bool
}

func isIgnoredDir(name string) bool {
	switch name {
	case "node_modules", ".git", ".next", ".astro", ".svelte-kit", "dist", "build", "out", "coverage", "target", ".awwwards-qa":
		return true
	}
	return false
}

// eligibleExt returns the lowercase source extension of path, or "" when it is not eligible.
func eligibleExt(path string) string {
	name := filepath.Base(path)
	ext := strings.ToLower(filepath.Ext(name))
	if len(ext) == len(name) || !(slices.Contains(codeExts, ext) || slices.Contains(styleExts, ext)) {
		return ""
	}
	return ext
}

func relativePath(root, path string) string {
	rel, err := filepath.Rel(root, path)
	if err != nil {
		rel = path
	}
	return filepath.ToSlash(rel)
}

func limitDetails(paths []string) []string {
	sorted := slices.Clone(paths)
	slices.Sort(sorted)
	return capSlice(sorted, detailLimit)
}

// targetError maps a failure on the target itself. Failures below it are SCAN_INCOMPLETE instead.
func targetError(err error) *scanError {
	// Windows reports names with forbidden characters as ERROR_INVALID_NAME, not as missing.
	invalidName := runtime.GOOS == "windows" && errors.Is(err, syscall.Errno(123))
	switch {
	case errors.Is(err, fs.ErrNotExist), errors.Is(err, syscall.ENOTDIR), invalidName:
		return &scanError{Code: "TARGET_NOT_FOUND", Message: "Target directory does not exist or is a broken symbolic link. Check the path and try again."}
	case errors.Is(err, fs.ErrPermission):
		return &scanError{Code: "TARGET_UNREADABLE", Message: "Target directory cannot be read. Grant read permission and try again."}
	}
	return &scanError{Code: "FILESYSTEM_ERROR", Message: fmt.Sprintf("Target directory could not be accessed: %v", err)}
}

// listTarget resolves and walks the target. The returned path is usable in an error report.
func listTarget(target string) (string, *targetListing, *scanError) {
	// A blank target usually comes from an unset variable, so it must not mean the current directory.
	if target == "" {
		return "", nil, targetError(fs.ErrNotExist)
	}
	root, err := filepath.Abs(target)
	if err != nil {
		return target, nil, targetError(err)
	}
	info, err := os.Stat(root)
	if err != nil {
		return root, nil, targetError(err)
	}
	if !info.IsDir() {
		return root, nil, &scanError{Code: "TARGET_NOT_DIRECTORY", Message: "Target is not a directory. Pass the project directory instead of a file."}
	}
	entries, err := os.ReadDir(root)
	if err != nil {
		return root, nil, targetError(err)
	}
	if len(entries) == 0 {
		return root, nil, &scanError{Code: "TARGET_EMPTY", Message: "Target directory is empty. Pass a directory that contains a web project."}
	}
	listing := &targetListing{}
	listing.walk(root, root, entries)
	return root, listing, nil
}

func (l *targetListing) walk(root, dir string, entries []fs.DirEntry) {
	for _, entry := range entries {
		if isIgnoredDir(entry.Name()) {
			continue
		}
		path := filepath.Join(dir, entry.Name())
		switch mode := entry.Type(); {
		case mode&fs.ModeSymlink != 0:
			l.links = append(l.links, relativePath(root, path))
		case mode.IsDir():
			children, err := os.ReadDir(path)
			if err != nil {
				l.unreadable = append(l.unreadable, relativePath(root, path))
				continue
			}
			l.walk(root, path, children)
		// Windows marks some ordinary files, such as cloud placeholders, as irregular.
		case mode.IsRegular() || mode&fs.ModeType == fs.ModeIrregular:
			if eligibleExt(path) != "" {
				l.files = append(l.files, path)
			}
		}
	}
}

func (l *targetListing) readPackage(root string) packageInfo {
	path := filepath.Join(root, "package.json")
	info, err := os.Lstat(path)
	if err != nil || info.IsDir() || info.Mode()&fs.ModeSymlink != 0 {
		return packageInfo{}
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		l.unreadable = append(l.unreadable, relativePath(root, path))
		return packageInfo{}
	}
	names, valid := dependencyNames(raw)
	return packageInfo{names: names, present: true, valid: valid}
}

// verify reports why the finished scan cannot produce a verdict, or nil when it can.
func (l *targetListing) verify(pkg packageInfo) *scanError {
	if len(l.unreadable) > 0 {
		return &scanError{
			Code:    "SCAN_INCOMPLETE",
			Message: fmt.Sprintf("%d path(s) in the target could not be read, so no verdict was produced. Check permissions and file locks, then try again.", len(l.unreadable)),
			Details: limitDetails(l.unreadable),
		}
	}
	if len(l.files) == 0 && !pkg.valid {
		return &scanError{Code: "NO_SCANNABLE_FILES", Message: "Target has no supported source or style files and no valid root package.json. Ignored directories and symbolic links are not scanned. Pass the project root."}
	}
	return nil
}

func (l *targetListing) notices(pkg packageInfo) []scanNotice {
	var notices []scanNotice
	if len(l.files) == 0 {
		notices = append(notices, scanNotice{Code: "NO_SOURCE_FILES", Message: "No source or style files found. Only package.json dependencies were checked."})
	}
	if pkg.present && !pkg.valid {
		notices = append(notices, scanNotice{Code: "INVALID_PACKAGE_JSON", Message: "package.json is not a valid JSON object. Declared dependencies were not checked."})
	}
	if len(l.links) > 0 {
		notices = append(notices, scanNotice{
			Code:    "SYMLINKS_SKIPPED",
			Message: fmt.Sprintf("%d symbolic link(s) inside the target were not followed.", len(l.links)),
			Details: limitDetails(l.links),
		})
	}
	return notices
}

func exitWithError(target string, start time.Time, jsonOut bool, scanErr *scanError) {
	if jsonOut {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		_ = enc.Encode(errorReport{
			Target:     target,
			Mode:       "static",
			Timestamp:  time.Now().UTC().Format(time.RFC3339),
			DurationMs: time.Since(start).Milliseconds(),
			Status:     "error",
			Error:      scanErr,
			Passed:     []AuditFinding{},
			Warnings:   []AuditFinding{},
			Failures:   []AuditFinding{},
			ExitCode:   exitScanError,
		})
	} else {
		if target == "" {
			target = "(blank)"
		}
		fmt.Fprintf(os.Stderr, "Static scan error [%s]: %s\n   Target: %s\n", scanErr.Code, scanErr.Message, target)
		for _, detail := range scanErr.Details {
			fmt.Fprintf(os.Stderr, "   %s\n", detail)
		}
	}
	os.Exit(exitScanError)
}
