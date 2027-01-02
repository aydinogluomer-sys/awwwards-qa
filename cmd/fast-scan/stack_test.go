package main

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
)

func TestDetectStack(t *testing.T) {
	cases := []struct {
		name, pkg string
		want      []string
	}{
		{"empty object", `{}`, []string{"vanilla"}},
		{"keywords only", `{"keywords":["gsap","lenis","three"]}`, []string{"vanilla"}},
		{"malformed", `{"dependencies":{"gsap":"1"}`, []string{"vanilla"}},
		{"case variant field", `{"Dependencies":{"gsap":"1"}}`, []string{"vanilla"}},
		{"non-object containers", `{"dependencies":["gsap"],"devDependencies":"three"}`, []string{"vanilla"}},
		{"report order", `{"dependencies":{"three":"1","gsap":"1"},"devDependencies":{"astro":"1"}}`, []string{"astro", "gsap", "threejs"}},
		{"duplicate aliases", `{"dependencies":{"lenis":"1","@studio-freight/lenis":"1","three":"1","@react-three/fiber":"1"}}`, []string{"lenis", "threejs"}},
		{"escaped key and null value", `{"dependencies":{"gs\u0061p":null}}`, []string{"gsap"}},
		{"byte order mark", "\ufeff" + `{"dependencies":{"next":"1"}}`, []string{"nextjs"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			root := t.TempDir()
			if err := os.WriteFile(filepath.Join(root, "package.json"), []byte(tc.pkg), 0o600); err != nil {
				t.Fatal(err)
			}
			if got := detectStack((&targetListing{}).readPackage(root).names); !slices.Equal(got, tc.want) {
				t.Fatalf("got %v, want %v", got, tc.want)
			}
		})
	}
}

func TestDetectStackMissingPackageJSON(t *testing.T) {
	if got := detectStack((&targetListing{}).readPackage(t.TempDir()).names); !slices.Equal(got, []string{"vanilla"}) {
		t.Fatalf("got %v, want [vanilla]", got)
	}
}

func TestScanSingleFileMatchesWholeExtension(t *testing.T) {
	root := t.TempDir()
	for name, want := range map[string]bool{"package.json": false, "main.js": true, "main.css": true} {
		path := filepath.Join(root, name)
		if err := os.WriteFile(path, []byte(`"@react-three/fiber"`), 0o600); err != nil {
			t.Fatal(err)
		}
		if _, got := scanSingleFile(root, path); got != want {
			t.Errorf("%s: scanned = %v, want %v", name, got, want)
		}
	}
}
