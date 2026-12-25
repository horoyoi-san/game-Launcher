package gitService

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestFetchLauncherManifest(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		fmt.Fprint(writer, `{"version":"1.1.0"}`)
	}))
	defer server.Close()

	manifest, err := fetchLauncherManifest(server.URL)
	if err != nil {
		t.Fatalf("fetchLauncherManifest() error = %v", err)
	}
	if manifest.Version != "1.1.0" {
		t.Fatalf("version = %q, want %q", manifest.Version, "1.1.0")
	}
}

func TestFetchLauncherManifestRejectsInvalidFields(t *testing.T) {
	tests := []struct {
		name     string
		response string
	}{
		{name: "invalid version", response: `{"version":"latest"}`},
		{name: "missing version", response: `{}`},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
				fmt.Fprint(writer, test.response)
			}))
			defer server.Close()

			if _, err := fetchLauncherManifest(server.URL); err == nil {
				t.Fatal("fetchLauncherManifest() succeeded; want an error")
			}
		})
	}
}
