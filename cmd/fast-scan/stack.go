package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
)

// frameworkPackages maps each report label to the npm packages that imply it, in report order.
var frameworkPackages = []struct {
	label    string
	packages []string
}{
	{"astro", []string{"astro"}},
	{"svelte", []string{"svelte"}},
	{"nextjs", []string{"next"}},
	{"tailwindcss", []string{"tailwindcss"}},
	{"gsap", []string{"gsap"}},
	{"lenis", []string{"lenis", "@studio-freight/lenis"}},
	{"threejs", []string{"three", "@react-three/fiber"}},
}

// dependencyNames returns the root-level dependencies and devDependencies keys.
// Maps are used instead of struct tags because encoding/json matches tags case-insensitively.
func dependencyNames(raw []byte) map[string]bool {
	names := map[string]bool{}
	var pkg map[string]json.RawMessage
	if json.Unmarshal(bytes.TrimPrefix(raw, []byte("\ufeff")), &pkg) != nil {
		return names
	}
	for _, field := range []string{"dependencies", "devDependencies"} {
		var deps map[string]json.RawMessage
		if json.Unmarshal(pkg[field], &deps) != nil {
			continue
		}
		for name := range deps {
			names[name] = true
		}
	}
	return names
}

func detectStack(root string) []string {
	raw, err := os.ReadFile(filepath.Join(root, "package.json"))
	if err != nil {
		return []string{"vanilla"}
	}
	declared := dependencyNames(raw)
	var stack []string
	for _, framework := range frameworkPackages {
		for _, name := range framework.packages {
			if declared[name] {
				stack = append(stack, framework.label)
				break
			}
		}
	}
	if len(stack) == 0 {
		return []string{"vanilla"}
	}
	return stack
}
