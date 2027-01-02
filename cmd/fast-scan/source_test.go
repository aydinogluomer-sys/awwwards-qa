package main

import "testing"

func TestIsServerPath(t *testing.T) {
	for path, want := range map[string]bool{
		"server/a.ts": true, "src/webserver.ts": true, "JobServer.ts": true, "observer/server.ts": true,
		"HTTPServer.ts": true, "src/serverless/a.ts": true, "Serverless.config.ts": true,
		"serverlessLogo.ts": false, "my-serverless/a.ts": false, "OBSERVERS/a.ts": false,
		"observer.ts": false, "İ/ResizeObserver.ts": false, "preserveRatio.ts": false,
	} {
		if got := isServerPath(path); got != want {
			t.Errorf("%s: got %v, want %v", path, got, want)
		}
	}
}
