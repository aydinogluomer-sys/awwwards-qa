package main

import (
	"bytes"
	"encoding/json"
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

// dependencyNames returns the root-level dependencies and devDependencies keys, and false when
// the text is not a JSON object.
// Maps are used instead of struct tags because encoding/json matches tags case-insensitively.
func dependencyNames(raw []byte) (map[string]bool, bool) {
	names := map[string]bool{}
	var pkg map[string]json.RawMessage
	if json.Unmarshal(bytes.TrimPrefix(raw, []byte("\ufeff")), &pkg) != nil || pkg == nil {
		return names, false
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
	return names, true
}

func detectStack(declared map[string]bool) []string {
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
