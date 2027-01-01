package main

import (
"bytes"
"encoding/json"
"fmt"
"io/fs"
"os"
"path/filepath"
"strings"
"sync"
"time"
)

type AuditFinding struct {
ID      string   `json:"id"`
Status  string   `json:"status"`
Message string   `json:"message"`
Details []string `json:"details,omitempty"`
}

type AuditReport struct {
Target             string         `json:"target"`
Mode               string         `json:"mode"`
Prod               bool           `json:"prod"`
Timestamp          string         `json:"timestamp"`
DurationMs         int64          `json:"durationMs"`
Passed             []AuditFinding `json:"passed"`
Warnings           []AuditFinding `json:"warnings"`
Failures           []AuditFinding `json:"failures"`
DetectedFrameworks []string       `json:"detectedFrameworks"`
ExitCode           int            `json:"exitCode"`
}

type fileHit struct {
rel            string
hasConsole     bool
hasViewportTrap bool
hasSourcemap   bool
usesGsap       bool
hasGsapClean   bool
usesThree      bool
hasThreeClean  bool
usesLenis      bool
hasTickerSync  bool
}

func isIgnoredDir(name string) bool {
switch name {
case "node_modules", ".git", ".next", ".astro", ".svelte-kit", "dist", "build", "out", "coverage", "target", ".awwwards-qa":
return true
}
return false
}

func hasAnySubstr(s string, subs []string) bool {
for _, sub := range subs {
if strings.Contains(s, sub) {
return true
}
}
return false
}

func scanSingleFile(root, path string) (fileHit, bool) {
ext := strings.ToLower(filepath.Ext(path))
codeExts := []string{".ts", ".tsx", ".js", ".jsx", ".mjs", ".astro", ".svelte", ".vue"}
styleExts := []string{".css", ".scss", ".astro", ".svelte", ".tsx", ".jsx"}

isCode := hasAnySubstr(ext, codeExts)
isStyle := hasAnySubstr(ext, styleExts)
if !isCode && !isStyle {
return fileHit{}, false
}

raw, err := os.ReadFile(path)
if err != nil {
return fileHit{}, false
}
rel, err := filepath.Rel(root, path)
if err != nil {
rel = path
}
rel = filepath.ToSlash(rel)
content := string(raw)
hit := fileHit{rel: rel}

lowerRel := strings.ToLower(rel)
if strings.HasPrefix(lowerRel, "astro.config.") || strings.HasPrefix(lowerRel, "next.config.") || strings.HasPrefix(lowerRel, "vite.config.") || strings.HasPrefix(lowerRel, "svelte.config.") {
if strings.Contains(content, "sourcemap: true") || strings.Contains(content, "productionBrowserSourceMaps: true") {
hit.hasSourcemap = true
}
}

if isCode && !strings.Contains(lowerRel, "server") && !strings.Contains(lowerRel, "cli.") && !strings.Contains(lowerRel, "fast-scan") {
if hasAnySubstr(content, []string{"console.log(", "console.warn(", "console.debug("}) {
hit.hasConsole = true
}
if hasAnySubstr(content, []string{`from "gsap"`, `from 'gsap'`}) {
hit.usesGsap = true
}
if hasAnySubstr(content, []string{"gsap.context(", "useGSAP(", ".revert(", "ScrollTrigger.getAll()"}) {
hit.hasGsapClean = true
}
if hasAnySubstr(content, []string{`from "three"`, `from 'three'`, "@react-three/fiber"}) {
hit.usesThree = true
}
if strings.Contains(content, ".dispose(") {
hit.hasThreeClean = true
}
if hasAnySubstr(content, []string{`from "lenis"`, `from 'lenis'`, "@studio-freight/lenis"}) {
hit.usesLenis = true
}
if strings.Contains(content, "gsap.ticker.add") {
hit.hasTickerSync = true
}
}

if isStyle {
if hasAnySubstr(content, []string{"100vh", "100vw", "h-screen", "w-screen"}) {
hit.hasViewportTrap = true
}
}

return hit, true
}

func detectStack(root string) []string {
pkgBytes, err := os.ReadFile(filepath.Join(root, "package.json"))
if err != nil {
return []string{"vanilla"}
}
checks := []struct{ key, label string }{
{`"astro"`, "astro"},
{`"svelte"`, "svelte"},
{`"next"`, "nextjs"},
{`"tailwindcss"`, "tailwindcss"},
{`"gsap"`, "gsap"},
{`"lenis"`, "lenis"},
{`"three"`, "threejs"},
}
var stack []string
for _, c := range checks {
if bytes.Contains(pkgBytes, []byte(c.key)) {
stack = append(stack, c.label)
}
}
if len(stack) == 0 {
return []string{"vanilla"}
}
return stack
}

func capSlice(items []string, limit int) []string {
if len(items) <= limit {
return items
}
return items[:limit]
}

func main() {
start := time.Now()
target := "."
jsonOut := false
for _, arg := range os.Args[1:] {
if arg == "--json" {
jsonOut = true
} else if !strings.HasPrefix(arg, "-") && arg != "scan" {
target = arg
}
}

root, err := filepath.Abs(target)
if err != nil {
fmt.Fprintln(os.Stderr, err)
os.Exit(1)
}

var paths []string
_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, walkErr error) error {
if walkErr != nil {
return nil
}
if d.IsDir() {
if isIgnoredDir(d.Name()) {
return filepath.SkipDir
}
return nil
}
paths = append(paths, p)
return nil
})

results := make(chan fileHit, len(paths))
sem := make(chan struct{}, 16)
var wg sync.WaitGroup

for _, p := range paths {
wg.Add(1)
go func(filePath string) {
defer wg.Done()
sem <- struct{}{}
if h, ok := scanSingleFile(root, filePath); ok {
results <- h
}
<-sem
}(p)
}

wg.Wait()
close(results)

var consoleFiles, trapFiles, mapFiles []string
var usesGsap, hasGsapClean, usesThree, hasThreeClean, usesLenis, hasSync bool

for h := range results {
if h.hasConsole {
consoleFiles = append(consoleFiles, h.rel)
}
if h.hasViewportTrap {
trapFiles = append(trapFiles, h.rel)
}
if h.hasSourcemap {
mapFiles = append(mapFiles, h.rel)
}
usesGsap = usesGsap || h.usesGsap
hasGsapClean = hasGsapClean || h.hasGsapClean
usesThree = usesThree || h.usesThree
hasThreeClean = hasThreeClean || h.hasThreeClean
usesLenis = usesLenis || h.usesLenis
hasSync = hasSync || h.hasTickerSync
}

passed := []AuditFinding{}
warnings := []AuditFinding{}
failures := []AuditFinding{}

if len(mapFiles) > 0 {
failures = append(failures, AuditFinding{ID: "#3", Status: "fail", Message: "Production source maps enabled in config.", Details: capSlice(mapFiles, 6)})
} else {
passed = append(passed, AuditFinding{ID: "#3", Status: "pass", Message: "No explicit production sourcemap leaks in framework configs."})
}

if len(consoleFiles) > 0 {
failures = append(failures, AuditFinding{ID: "#1", Status: "fail", Message: fmt.Sprintf("Client console statements found in %d file(s).", len(consoleFiles)), Details: capSlice(consoleFiles, 8)})
} else {
passed = append(passed, AuditFinding{ID: "#1", Status: "pass", Message: "Zero client-side console statements in source tree."})
}

if len(trapFiles) > 0 {
warnings = append(warnings, AuditFinding{ID: "#9/#12", Status: "warn", Message: fmt.Sprintf("100vh/100vw or h-screen/w-screen traps in %d file(s).", len(trapFiles)), Details: capSlice(trapFiles, 8)})
} else {
passed = append(passed, AuditFinding{ID: "#9/#12", Status: "pass", Message: "No 100vh/100vw or Tailwind w-screen/h-screen traps found."})
}

if usesGsap && !hasGsapClean {
failures = append(failures, AuditFinding{ID: "#4a", Status: "fail", Message: "GSAP detected without gsap.context()/useGSAP()/revert() cleanup."})
}
if usesThree && !hasThreeClean {
failures = append(failures, AuditFinding{ID: "#4b", Status: "fail", Message: "Three.js detected without explicit .dispose() calls."})
}
if usesGsap && usesLenis && !hasSync {
warnings = append(warnings, AuditFinding{ID: "#5", Status: "warn", Message: "Lenis + GSAP detected without gsap.ticker.add() sync."})
}

exitCode := 0
if len(failures) > 0 {
exitCode = 1
}

report := AuditReport{
Target:             root,
Mode:               "static",
Prod:               false,
Timestamp:          time.Now().UTC().Format(time.RFC3339),
DurationMs:         time.Since(start).Milliseconds(),
Passed:             passed,
Warnings:           warnings,
Failures:           failures,
DetectedFrameworks: detectStack(root),
ExitCode:           exitCode,
}

if jsonOut {
enc := json.NewEncoder(os.Stdout)
enc.SetIndent("", "  ")
_ = enc.Encode(report)
} else {
fmt.Printf("[Go Native Scanner] %s (%dms) -> Passed: %d, Warnings: %d, Failures: %d\n",
report.Target, report.DurationMs, len(passed), len(warnings), len(failures))
}
os.Exit(exitCode)
}