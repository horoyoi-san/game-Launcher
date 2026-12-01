package fsService

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const (
	backgroundArchiveAPI    = "https://autopatch.hk4e.com/hoyoplay_background"
	backgroundArchiveMirror = "https://hyp-bg.amarea.cn"
)

type ArchivedGameBackground struct {
	Type     string                     `json:"type"`
	Category string                     `json:"category"`
	URL      string                     `json:"url"`
	CoverURL string                     `json:"cover_url,omitempty"`
	Metadata ArchivedBackgroundMetadata `json:"metadata"`
	Time     string                     `json:"time"`
}

type ArchivedBackgroundMetadata struct {
	Format    string  `json:"format"`
	Width     int     `json:"width,omitempty"`
	Height    int     `json:"height,omitempty"`
	Mode      string  `json:"mode,omitempty"`
	Size      int64   `json:"size,omitempty"`
	Framerate float64 `json:"framerate,omitempty"`
	Codec     string  `json:"codec,omitempty"`
	Duration  float64 `json:"duration,omitempty"`
	Bitrate   int64   `json:"bitrate,omitempty"`
}

func archivedBackgroundFilename(region, source string) (string, error) {
	regionPrefix := ""
	switch strings.ToUpper(region) {
	case "OS":
		regionPrefix = "os"
	case "CN":
		regionPrefix = "cn"
	default:
		return "", fmt.Errorf("unsupported background archive region: %s", region)
	}

	switch source {
	case "game":
		return "hyp_" + regionPrefix + "_games.json", nil
	case "launcher":
		return "hyp_" + regionPrefix + "_game_basic_info.json", nil
	default:
		return "", fmt.Errorf("unsupported background archive source: %s", source)
	}
}

// GetArchivedGameBackgrounds reads the historic image/video catalog maintained
// by hoyoplay-background. The archive is split by region and background source.
func (f *FSService) GetArchivedGameBackgrounds(region, source string) ([]ArchivedGameBackground, error) {
	file, err := archivedBackgroundFilename(region, source)
	if err != nil {
		return nil, err
	}

	client := &http.Client{Timeout: 30 * time.Second}
	var lastErr error
	for _, base := range []string{backgroundArchiveAPI, backgroundArchiveMirror} {
		request, err := http.NewRequest(http.MethodGet, base+"/"+file, nil)
		if err != nil {
			lastErr = err
			continue
		}
		request.Header.Set("User-Agent", "SilverWolf999-Launcher")
		response, err := client.Do(request)
		if err != nil {
			lastErr = err
			continue
		}
		body, readErr := io.ReadAll(io.LimitReader(response.Body, 64<<20))
		_ = response.Body.Close()
		if readErr != nil {
			lastErr = readErr
			continue
		}
		if response.StatusCode < 200 || response.StatusCode >= 300 {
			lastErr = fmt.Errorf("background archive returned %s", response.Status)
			continue
		}
		trimmedBody := strings.TrimSpace(strings.TrimPrefix(string(body), "\ufeff"))
		if strings.HasPrefix(strings.ToLower(trimmedBody), "<!doctype html") || strings.HasPrefix(strings.ToLower(trimmedBody), "<html") {
			lastErr = fmt.Errorf("background archive endpoint %s returned HTML instead of JSON", file)
			continue
		}
		var records []ArchivedGameBackground
		if err := json.Unmarshal([]byte(trimmedBody), &records); err != nil {
			lastErr = fmt.Errorf("could not decode background archive %s: %w", file, err)
			continue
		}
		return records, nil
	}
	return nil, fmt.Errorf("could not load background archive %s: %w", file, lastErr)
}
