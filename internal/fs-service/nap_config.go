package fsService

import (
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const (
	napOffsetsURL        = "https://git.xeondev.com/CovenantOfDayat/storyteller/raw/branch/beta-3.5.1/assets/offsets.zon"
	maxNAPConfigSize     = 2 << 20
	maxNAPConfigReadSize = maxNAPConfigSize + 1
)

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

func (f *FSService) FetchUpstreamOffsetsFile() (string, error) {
	client := &http.Client{Timeout: 20 * time.Second}
	response, err := client.Get(napOffsetsURL)
	if err != nil {
		return "", fmt.Errorf("fetch upstream offsets.zon: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return "", fmt.Errorf("fetch upstream offsets.zon: server returned %s", response.Status)
	}
	content, err := io.ReadAll(io.LimitReader(response.Body, maxNAPConfigReadSize))
	if err != nil {
		return "", fmt.Errorf("read upstream offsets.zon: %w", err)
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
