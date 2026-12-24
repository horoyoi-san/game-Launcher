package fsService

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

const (
	napOffsetsAPIURL     = "https://git.xeondev.com/api/v1/repos/CovenantOfDayat/storyteller/contents/offsets?ref=kiddo"
	maxNAPConfigSize     = 2 << 20
	maxNAPConfigReadSize = maxNAPConfigSize + 1
)

var napOffsetFilenamePattern = regexp.MustCompile(`^(?:CN|OS)[A-Za-z]+Win[0-9]+\.[0-9]+\.[0-9]+\.zon$`)
var napOffsetStemPattern = regexp.MustCompile(`^(?:CN|OS)[A-Za-z]+Win[0-9]+\.[0-9]+\.[0-9]+$`)
var napOffsetVersionPattern = regexp.MustCompile(`^[0-9]+\.[0-9]+\.[0-9]+$`)

func napGameRoot(gameDir string) (string, error) {
	if strings.TrimSpace(gameDir) == "" {
		return "", fmt.Errorf("select the Zenless Zone Zero game folder first")
	}
	root, err := filepath.Abs(gameDir)
	if err != nil {
		return "", fmt.Errorf("resolve Zenless Zone Zero game folder: %w", err)
	}
	info, err := os.Stat(root)
	if err != nil {
		return "", fmt.Errorf("open Zenless Zone Zero game folder %s: %w", root, err)
	}
	if !info.IsDir() {
		return "", fmt.Errorf("Zenless Zone Zero game path is not a folder: %s", root)
	}
	return root, nil
}

func resolveNAPConfigFile(gameDir, target string) (string, error) {
	root, err := napGameRoot(gameDir)
	if err != nil {
		return "", err
	}
	target = strings.TrimSpace(target)
	if target == "" {
		return "", fmt.Errorf("select a configuration file")
	}

	path := target
	if !filepath.IsAbs(path) {
		if filepath.VolumeName(path) != "" {
			return "", fmt.Errorf("configuration file must be inside the game folder")
		}
		path = filepath.Join(root, path)
	}
	path, err = filepath.Abs(path)
	if err != nil {
		return "", fmt.Errorf("resolve configuration file path: %w", err)
	}
	relative, err := filepath.Rel(root, path)
	if err != nil || !filepath.IsLocal(relative) || relative == "." || filepath.Base(relative) != relative {
		return "", fmt.Errorf("configuration file must be directly inside the game folder")
	}
	return path, nil
}

func normalizeNAPOffsetFilename(version string) (string, error) {
	value := strings.TrimSpace(version)
	value = strings.TrimSuffix(value, ".zon")
	if napOffsetVersionPattern.MatchString(value) {
		return "CNBetaWin" + value + ".zon", nil
	}
	if !napOffsetStemPattern.MatchString(value) {
		return "", fmt.Errorf("invalid offsets version %q; use a version such as 3.5.3", version)
	}
	return value + ".zon", nil
}

func (f *FSService) ListNAPOffsetVersions() ([]string, error) {
	client := &http.Client{Timeout: 20 * time.Second}
	request, err := http.NewRequest(http.MethodGet, napOffsetsAPIURL, nil)
	if err != nil {
		return nil, fmt.Errorf("create offsets version request: %w", err)
	}
	request.Header.Set("Accept", "application/json")
	response, err := client.Do(request)
	if err != nil {
		return nil, fmt.Errorf("fetch offsets versions: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("fetch offsets versions: server returned %s", response.Status)
	}
	var entries []struct {
		Name string `json:"name"`
		Type string `json:"type"`
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, maxNAPConfigReadSize)).Decode(&entries); err != nil {
		return nil, fmt.Errorf("read offsets versions: %w", err)
	}
	versions := make([]string, 0, len(entries))
	for _, entry := range entries {
		if entry.Type == "file" && napOffsetFilenamePattern.MatchString(entry.Name) {
			versions = append(versions, entry.Name)
		}
	}
	sort.Strings(versions)
	if len(versions) == 0 {
		return nil, fmt.Errorf("no offsets.zon versions found")
	}
	return versions, nil
}

func (f *FSService) FetchUpstreamOffsetsFile(version string) (string, error) {
	filename, err := normalizeNAPOffsetFilename(version)
	if err != nil {
		return "", err
	}
	client := &http.Client{Timeout: 20 * time.Second}
	request, err := http.NewRequest(http.MethodGet, napOffsetsAPIURL, nil)
	if err != nil {
		return "", fmt.Errorf("create upstream offsets request: %w", err)
	}
	request.Header.Set("Accept", "application/json")
	response, err := client.Do(request)
	if err != nil {
		return "", fmt.Errorf("fetch upstream offsets.zon metadata: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return "", fmt.Errorf("fetch upstream offsets.zon metadata: server returned %s", response.Status)
	}
	var entries []struct {
		Name string `json:"name"`
		SHA  string `json:"sha"`
		Type string `json:"type"`
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, maxNAPConfigReadSize)).Decode(&entries); err != nil {
		return "", fmt.Errorf("read upstream offsets.zon metadata: %w", err)
	}
	sha := ""
	for _, entry := range entries {
		if entry.Type == "file" && entry.Name == filename {
			sha = entry.SHA
			break
		}
	}
	if sha == "" {
		return "", fmt.Errorf("upstream offsets.zon version %q was not found", filename)
	}

	blobURL := "https://git.xeondev.com/api/v1/repos/CovenantOfDayat/storyteller/git/blobs/" + sha
	blobResponse, err := client.Get(blobURL)
	if err != nil {
		return "", fmt.Errorf("fetch upstream offsets.zon blob: %w", err)
	}
	defer blobResponse.Body.Close()
	if blobResponse.StatusCode != http.StatusOK {
		return "", fmt.Errorf("fetch upstream offsets.zon blob: server returned %s", blobResponse.Status)
	}
	var blob struct {
		Content  string `json:"content"`
		Encoding string `json:"encoding"`
	}
	if err := json.NewDecoder(io.LimitReader(blobResponse.Body, maxNAPConfigReadSize)).Decode(&blob); err != nil {
		return "", fmt.Errorf("read upstream offsets.zon blob: %w", err)
	}
	if blob.Encoding != "base64" || strings.TrimSpace(blob.Content) == "" {
		return "", fmt.Errorf("upstream offsets.zon blob returned an unsupported encoding")
	}
	content, err := base64.StdEncoding.DecodeString(blob.Content)
	if err != nil {
		return "", fmt.Errorf("decode upstream offsets.zon blob: %w", err)
	}
	if len(content) == 0 {
		return "", fmt.Errorf("upstream offsets.zon is empty")
	}
	if len(content) > maxNAPConfigSize {
		return "", fmt.Errorf("upstream offsets.zon exceeds the %d-byte limit", maxNAPConfigSize)
	}
	return string(content), nil
}

func (f *FSService) ReadOffsetsFile(gameDir string) (string, error) {
	path, err := resolveNAPConfigFile(gameDir, "offsets.zon")
	if err != nil {
		return "", err
	}
	info, err := os.Lstat(path)
	if err != nil {
		return "", fmt.Errorf("read offsets.zon at %s: %w", path, err)
	}
	if !info.Mode().IsRegular() {
		return "", fmt.Errorf("offsets.zon is not a regular file: %s", path)
	}
	if info.Size() > maxNAPConfigSize {
		return "", fmt.Errorf("offsets.zon exceeds the %d-byte limit", maxNAPConfigSize)
	}
	content, err := os.ReadFile(path)
	if err != nil {
		return "", fmt.Errorf("read offsets.zon at %s: %w", path, err)
	}
	return string(content), nil
}

func (f *FSService) WriteOffsetsFile(gameDir, content string) error {
	if len(content) > maxNAPConfigSize {
		return fmt.Errorf("offsets.zon exceeds the %d-byte limit", maxNAPConfigSize)
	}
	path, err := resolveNAPConfigFile(gameDir, "offsets.zon")
	if err != nil {
		return err
	}
	info, err := os.Lstat(path)
	if err != nil {
		return fmt.Errorf("locate offsets.zon at %s: %w", path, err)
	}
	if !info.Mode().IsRegular() {
		return fmt.Errorf("offsets.zon is not a regular file: %s", path)
	}
	if err := os.WriteFile(path, []byte(content), info.Mode().Perm()); err != nil {
		return fmt.Errorf("save offsets.zon at %s: %w", path, err)
	}
	return nil
}

func (f *FSService) ReadCustomConfigFile(gameDir, target string) (string, error) {
	path, err := resolveNAPConfigFile(gameDir, target)
	if err != nil {
		return "", err
	}
	info, err := os.Lstat(path)
	if os.IsNotExist(err) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("locate configuration file %s: %w", path, err)
	}
	if !info.Mode().IsRegular() {
		return "", fmt.Errorf("configuration target is not a regular file: %s", path)
	}
	if info.Size() > maxNAPConfigSize {
		return "", fmt.Errorf("configuration file exceeds the %d-byte limit", maxNAPConfigSize)
	}
	content, err := os.ReadFile(path)
	if err != nil {
		return "", fmt.Errorf("read configuration file %s: %w", path, err)
	}
	return string(content), nil
}

func (f *FSService) WriteCustomConfigFile(gameDir, target, content string) error {
	if len(content) > maxNAPConfigSize {
		return fmt.Errorf("configuration file exceeds the %d-byte limit", maxNAPConfigSize)
	}
	path, err := resolveNAPConfigFile(gameDir, target)
	if err != nil {
		return err
	}
	mode := os.FileMode(0644)
	info, err := os.Lstat(path)
	switch {
	case err == nil:
		if !info.Mode().IsRegular() {
			return fmt.Errorf("configuration target is not a regular file: %s", path)
		}
		mode = info.Mode().Perm()
	case !os.IsNotExist(err):
		return fmt.Errorf("locate configuration file %s: %w", path, err)
	}
	if err := os.WriteFile(path, []byte(content), mode); err != nil {
		return fmt.Errorf("save configuration file %s: %w", path, err)
	}
	return nil
}

func (f *FSService) GetExistingConfigFiles(gameDir string, fileNames []string) ([]string, error) {
	root, err := napGameRoot(gameDir)
	if err != nil {
		return nil, err
	}
	found := make([]string, 0, len(fileNames))
	for _, name := range fileNames {
		path, err := resolveNAPConfigFile(root, name)
		if err != nil {
			return nil, err
		}
		info, err := os.Lstat(path)
		if os.IsNotExist(err) {
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("check configuration file %s: %w", path, err)
		}
		if info.Mode().IsRegular() {
			found = append(found, name)
		}
	}
	return found, nil
}
