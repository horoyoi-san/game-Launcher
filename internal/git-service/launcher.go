package gitService

import (
	"SilverWolf999-launcher/pkg/constant"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"time"
)

type GitService struct{}

type launcherManifest struct {
	Version string `json:"version"`
}

var launcherVersionPattern = regexp.MustCompile(`^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$`)

func (g *GitService) GetLatestLauncherVersion() (bool, string, string) {
	manifest, err := fetchLauncherManifest(constant.LauncherManifestURL)
	if err != nil {
		return false, "", err.Error()
	}
	return true, manifest.Version, ""
}

func fetchLauncherManifest(manifestURL string) (launcherManifest, error) {
	client := &http.Client{Timeout: 20 * time.Second}
	parsedURL, err := url.Parse(manifestURL)
	if err != nil || (parsedURL.Scheme != "https" && parsedURL.Scheme != "http") {
		return launcherManifest{}, fmt.Errorf("invalid launcher manifest URL")
	}
	query := parsedURL.Query()
	query.Set("_", fmt.Sprintf("%d", time.Now().UnixNano()))
	parsedURL.RawQuery = query.Encode()
	request, err := http.NewRequest(http.MethodGet, parsedURL.String(), nil)
	if err != nil {
		return launcherManifest{}, fmt.Errorf("create launcher manifest request: %w", err)
	}
	request.Header.Set("Cache-Control", "no-cache")
	response, err := client.Do(request)
	if err != nil {
		return launcherManifest{}, fmt.Errorf("check launcher updates: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return launcherManifest{}, fmt.Errorf("check launcher updates: server returned %s", response.Status)
	}

	var manifest launcherManifest
	if err := json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&manifest); err != nil {
		return launcherManifest{}, fmt.Errorf("read launcher update manifest: %w", err)
	}
	if !launcherVersionPattern.MatchString(manifest.Version) {
		return launcherManifest{}, fmt.Errorf("launcher update manifest has invalid version %q", manifest.Version)
	}
	return manifest, nil
}
