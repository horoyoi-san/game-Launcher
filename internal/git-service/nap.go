package gitService

import (
	"SilverWolf999-launcher/pkg/constant"
	"SilverWolf999-launcher/pkg/hiddenexec"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func (g *GitService) DownloadNAPServerProgress() (bool, string) {
	if err := os.MkdirAll(constant.ServerStorageUrl, 0755); err != nil {
		return false, err.Error()
	}

	if err := ensureRemielleSource(); err != nil {
		return false, err.Error()
	}

	zigExecutable, err := filepath.Abs(constant.ZigExecutable)
	if err != nil {
		return false, fmt.Errorf("resolve Zig 0.16.0 path: %w", err).Error()
	}
	if regularFileExists(zigExecutable) {
		versionCommand := exec.Command(zigExecutable, "version")
		hiddenexec.HideWindow(versionCommand)
		version, err := versionCommand.Output()
		if err == nil && strings.TrimSpace(string(version)) == "0.16.0" {
			return true, ""
		}
		if err := os.RemoveAll(constant.ZigStorageDir); err != nil {
			return false, fmt.Errorf("replace existing Zig compiler: %w", err).Error()
		}
	}

	archivePath := filepath.Join(constant.ServerStorageUrl, constant.ZigArchiveFile)
	if err := g.downloadNAPAsset(constant.ZigDownloadURL, archivePath, "download:server", 0, 100); err != nil {
		return false, err.Error()
	}
	return true, ""
}

func (g *GitService) ExtractNAPServer() (bool, string) {
	zigExecutable, err := filepath.Abs(constant.ZigExecutable)
	if err != nil {
		return false, fmt.Errorf("resolve Zig 0.16.0 path: %w", err).Error()
	}
	if !regularFileExists(zigExecutable) {
		archivePath := filepath.Join(constant.ServerStorageUrl, constant.ZigArchiveFile)
		if err := os.RemoveAll(constant.ZigStorageDir); err != nil {
			return false, fmt.Errorf("clear incomplete Zig installation: %w", err).Error()
		}
		if err := g.unzipParallel(archivePath, constant.ZigStorageDir); err != nil {
			return false, fmt.Errorf("extract Zig 0.16.0: %w", err).Error()
		}
		if err := os.Remove(archivePath); err != nil && !os.IsNotExist(err) {
			return false, fmt.Errorf("remove Zig archive: %w", err).Error()
		}
	}

	if !regularFileExists(filepath.Join(constant.RemielleStorageDir, "build.zig")) {
		return false, fmt.Sprintf("Remielle source is missing build.zig: %s", constant.RemielleStorageDir)
	}
	versionCommand := exec.Command(zigExecutable, "version")
	hiddenexec.HideWindow(versionCommand)
	version, err := versionCommand.Output()
	if err != nil || strings.TrimSpace(string(version)) != "0.16.0" {
		return false, fmt.Sprintf("Zig 0.16.0 was not found at %s", zigExecutable)
	}

	build := exec.Command(zigExecutable, "build")
	hiddenexec.HideWindow(build)
	build.Dir = constant.RemielleStorageDir
	output, err := build.CombinedOutput()
	if err != nil {
		return false, fmt.Sprintf("build Remielle with Zig 0.16.0: %v\n%s", err, strings.TrimSpace(string(output)))
	}
	return true, ""
}

func ensureRemielleSource() error {
	gitPath, err := ensureGit()
	if err != nil {
		return fmt.Errorf("Git is required to download the Remielle source: %w", err)
	}
	repositoryDir := constant.RemielleStorageDir
	if regularFileExists(filepath.Join(repositoryDir, "build.zig")) {
		gitFetch := gitCommand(gitPath, "-C", repositoryDir, "fetch", "--progress", "origin", constant.RemielleBranch)
		if output, err := runGitWithProgress(gitFetch, "Updating Remielle source"); err != nil {
			return fmt.Errorf("fetch Remielle branch %s: %w\n%s", constant.RemielleBranch, err, strings.TrimSpace(string(output)))
		}
		gitReset := gitCommand(gitPath, "-C", repositoryDir, "reset", "--hard", "FETCH_HEAD")
		if output, err := gitReset.CombinedOutput(); err != nil {
			return fmt.Errorf("replace Remielle source with branch %s: %w\n%s", constant.RemielleBranch, err, strings.TrimSpace(string(output)))
		}
		gitClean := gitCommand(gitPath, "-C", repositoryDir, "clean", "-fdx")
		if output, err := gitClean.CombinedOutput(); err != nil {
			return fmt.Errorf("remove files not in Remielle branch %s: %w\n%s", constant.RemielleBranch, err, strings.TrimSpace(string(output)))
		}
		return nil
	}

	if _, err := os.Stat(repositoryDir); err == nil {
		return fmt.Errorf("Remielle folder exists but is not a valid checkout: %s", repositoryDir)
	} else if !os.IsNotExist(err) {
		return fmt.Errorf("inspect Remielle folder %s: %w", repositoryDir, err)
	}

	stagingRoot, err := os.MkdirTemp(constant.ServerStorageUrl, "remielle-clone-*")
	if err != nil {
		return fmt.Errorf("create Remielle staging folder: %w", err)
	}
	defer os.RemoveAll(stagingRoot)
	stagingRepository := filepath.Join(stagingRoot, "remielle")
	clone := gitCommand(gitPath, "clone", "--progress", "--branch", constant.RemielleBranch, "--single-branch", constant.RemielleRepositoryURL, stagingRepository)
	output, err := runGitWithProgress(clone, "Downloading Remielle source")
	if err != nil {
		return fmt.Errorf("clone Remielle branch %s: %w\n%s", constant.RemielleBranch, err, strings.TrimSpace(string(output)))
	}
	if !regularFileExists(filepath.Join(stagingRepository, "build.zig")) {
		return fmt.Errorf("Remielle branch %s did not contain build.zig", constant.RemielleBranch)
	}
	if err := os.Rename(stagingRepository, repositoryDir); err != nil {
		return fmt.Errorf("install Remielle source: %w", err)
	}
	return nil
}

func (g *GitService) DownloadNAPPatchProgress(patchChoice string) (bool, string) {
	patchFiles, err := napPatchFiles(patchChoice)
	if err != nil {
		return false, err.Error()
	}
	assetNames := patchAssetNames(patchFiles)
	manifestURL, err := napPatchManifestURL(patchChoice)
	if err != nil {
		return false, err.Error()
	}
	manifest, err := fetchNAPPatchManifest(assetNames, manifestURL)
	if err != nil {
		return false, err.Error()
	}
	for index, patchFile := range patchFiles {
		progressStart := float64(index) * 50
		assetURL := patchFile.url + "?_=" + fmt.Sprintf("%d", time.Now().UnixNano())
		if err := g.downloadNAPAsset(
			assetURL,
			filepath.Join(constant.NAPPatchStorageUrl, patchFile.name),
			"download:patch",
			progressStart,
			50,
		); err != nil {
			return false, fmt.Errorf("download %s: %w", patchFile.name, err).Error()
		}
		asset, ok := manifest.Assets[patchFile.name]
		if !ok {
			return false, fmt.Sprintf("patch manifest is missing %s", patchFile.name)
		}
		if err := verifyNAPPatchAsset(filepath.Join(constant.NAPPatchStorageUrl, patchFile.name), asset); err != nil {
			_ = os.Remove(filepath.Join(constant.NAPPatchStorageUrl, patchFile.name))
			return false, fmt.Errorf("verify downloaded %s: %w", patchFile.name, err).Error()
		}
	}
	manifestBytes, err := json.MarshalIndent(manifest, "", "  ")
	if err != nil {
		return false, fmt.Errorf("encode patch manifest: %w", err).Error()
	}
	if err := os.WriteFile(filepath.Join(constant.NAPPatchStorageUrl, napPatchManifestFilename(patchChoice)), manifestBytes, 0644); err != nil {
		return false, fmt.Errorf("save patch manifest: %w", err).Error()
	}
	return true, ""
}

type napPatchManifest struct {
	Version string                   `json:"version"`
	Assets  map[string]napPatchAsset `json:"assets"`
}

type napPatchAsset struct {
	SHA256 string `json:"sha256"`
	Size   int64  `json:"size"`
}

var errNAPPatchMismatch = errors.New("installed patch does not match the current release")

type napPatchFile struct {
	name string
	url  string
}

func napPatchFiles(patchChoice string) ([]napPatchFile, error) {
	switch strings.ToLower(strings.TrimSpace(patchChoice)) {
	case "sunbringer":
		return []napPatchFile{
			{name: "Sunbringer.exe", url: constant.NAPPatchSunbringerURL},
			{name: "Roscaelifer.dll", url: constant.NAPPatchCovenantDLLURL},
		}, nil
	case "kafka":
		return []napPatchFile{
			{name: "Kafka.exe", url: constant.NAPPatchKafkaURL},
			{name: "Unknown_Realm.dll", url: constant.NAPPatchUnknownRealmDLLURL},
		}, nil
	default:
		return nil, fmt.Errorf("unsupported NAP client patch: %s", patchChoice)
	}
}

func napPatchManifestFilename(patchChoice string) string {
	if strings.EqualFold(strings.TrimSpace(patchChoice), "kafka") {
		return "Kafka-patch-latest.json"
	}
	return "patch-latest.json"
}

func napPatchManifestURL(patchChoice string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(patchChoice)) {
	case "sunbringer":
		return constant.NAPPatchSunbringerManifestURL, nil
	case "kafka":
		return constant.NAPPatchKafkaManifestURL, nil
	default:
		return "", fmt.Errorf("unsupported NAP client patch: %s", patchChoice)
	}
}

func patchAssetNames(files []napPatchFile) []string {
	names := make([]string, len(files))
	for index, file := range files {
		names[index] = file.name
	}
	return names
}

func (g *GitService) IsNAPPatchCurrent(gameDir, patchChoice string) (bool, string) {
	if strings.TrimSpace(gameDir) == "" {
		return false, "game directory is not selected"
	}
	patchFiles, err := napPatchFiles(patchChoice)
	if err != nil {
		return false, err.Error()
	}
	manifestURL, err := napPatchManifestURL(patchChoice)
	if err != nil {
		return false, err.Error()
	}
	manifest, err := fetchNAPPatchManifest(patchAssetNames(patchFiles), manifestURL)
	if err != nil {
		return false, err.Error()
	}
	absoluteGameDir, err := filepath.Abs(gameDir)
	if err != nil {
		return false, fmt.Errorf("resolve game directory: %w", err).Error()
	}
	for _, name := range patchAssetNames(patchFiles) {
		asset, ok := manifest.Assets[name]
		if !ok {
			return false, fmt.Sprintf("patch manifest is missing %s", name)
		}
		if err := verifyNAPPatchAsset(filepath.Join(absoluteGameDir, name), asset); err != nil {
			if os.IsNotExist(err) || errors.Is(err, errNAPPatchMismatch) {
				return false, ""
			}
			return false, err.Error()
		}
	}
	return true, ""
}

func fetchNAPPatchManifest(assetNames []string, manifestURL string) (napPatchManifest, error) {
	parsedURL, err := url.Parse(manifestURL)
	if err != nil || parsedURL.Scheme != "https" {
		return napPatchManifest{}, fmt.Errorf("invalid NAP patch manifest URL")
	}
	query := parsedURL.Query()
	query.Set("_", fmt.Sprintf("%d", time.Now().UnixNano()))
	parsedURL.RawQuery = query.Encode()
	request, err := http.NewRequest(http.MethodGet, parsedURL.String(), nil)
	if err != nil {
		return napPatchManifest{}, fmt.Errorf("create patch manifest request: %w", err)
	}
	request.Header.Set("Cache-Control", "no-cache")
	client := &http.Client{Timeout: 20 * time.Second}
	response, err := client.Do(request)
	if err == nil {
		responseBytes, readErr := io.ReadAll(io.LimitReader(response.Body, 1<<20))
		_ = response.Body.Close()
		if response.StatusCode >= http.StatusOK && response.StatusCode < http.StatusMultipleChoices {
			var manifest napPatchManifest
			if decodeErr := json.Unmarshal(responseBytes, &manifest); readErr == nil && decodeErr == nil && strings.TrimSpace(manifest.Version) != "" {
				if manifest.Assets == nil {
					manifest.Assets = make(map[string]napPatchAsset)
				}
				missingMetadata := false
				for _, name := range assetNames {
					asset := manifest.Assets[name]
					if !validNAPPatchAssetMetadata(asset) {
						missingMetadata = true
						continue
					}
					asset.SHA256 = strings.ToLower(asset.SHA256)
					manifest.Assets[name] = asset
				}
				if !missingMetadata {
					return manifest, nil
				}
				apiAssets, apiErr := fetchNAPPatchReleaseAssets(assetNames)
				if apiErr == nil {
					for name, asset := range apiAssets {
						manifest.Assets[name] = asset
					}
					return manifest, nil
				}
				return napPatchManifest{}, fmt.Errorf("patch manifest is missing valid metadata for one or more selected files, and GitHub release metadata could not be read: %w", apiErr)
			}
		}
	}

	// The release manifest may not have been published yet. GitHub's release API
	// exposes each asset's size and SHA-256 digest, so patch switching and updates
	// can still work without copying the manifest to every release.
	manifest, apiErr := fetchNAPPatchReleaseManifest(assetNames)
	if apiErr != nil {
		if err != nil {
			return napPatchManifest{}, fmt.Errorf("check NAP patch updates: %w; read GitHub release metadata: %v", err, apiErr)
		}
		return napPatchManifest{}, apiErr
	}
	return manifest, nil
}

func validNAPPatchAssetMetadata(asset napPatchAsset) bool {
	if asset.Size <= 0 || len(asset.SHA256) != sha256.Size*2 {
		return false
	}
	_, err := hex.DecodeString(asset.SHA256)
	return err == nil
}

type napGitHubRelease struct {
	TagName string `json:"tag_name"`
	Assets  []struct {
		Name   string `json:"name"`
		Size   int64  `json:"size"`
		Digest string `json:"digest"`
	} `json:"assets"`
}

func fetchNAPPatchReleaseManifest(assetNames []string) (napPatchManifest, error) {
	assets, err := fetchNAPPatchReleaseAssets(assetNames)
	if err != nil {
		return napPatchManifest{}, err
	}
	return napPatchManifest{Version: "nap", Assets: assets}, nil
}

func fetchNAPPatchReleaseAssets(assetNames []string) (map[string]napPatchAsset, error) {
	request, err := http.NewRequest(http.MethodGet, constant.NAPPatchReleaseAPIURL, nil)
	if err != nil {
		return nil, fmt.Errorf("create GitHub release metadata request: %w", err)
	}
	request.Header.Set("Accept", "application/vnd.github+json")
	request.Header.Set("X-GitHub-Api-Version", "2022-11-28")
	client := &http.Client{Timeout: 20 * time.Second}
	response, err := client.Do(request)
	if err != nil {
		return nil, fmt.Errorf("request GitHub release metadata: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return nil, fmt.Errorf("GitHub release metadata returned %s", response.Status)
	}
	var release napGitHubRelease
	if err := json.NewDecoder(io.LimitReader(response.Body, 4<<20)).Decode(&release); err != nil {
		return nil, fmt.Errorf("decode GitHub release metadata: %w", err)
	}
	assetsByName := make(map[string]napPatchAsset, len(release.Assets))
	for _, asset := range release.Assets {
		if !strings.HasPrefix(strings.ToLower(asset.Digest), "sha256:") {
			continue
		}
		metadata := napPatchAsset{SHA256: strings.TrimPrefix(strings.ToLower(asset.Digest), "sha256:"), Size: asset.Size}
		if validNAPPatchAssetMetadata(metadata) {
			assetsByName[asset.Name] = metadata
		}
	}
	selected := make(map[string]napPatchAsset, len(assetNames))
	for _, name := range assetNames {
		asset, ok := assetsByName[name]
		if !ok {
			return nil, fmt.Errorf("GitHub release nap is missing SHA-256 metadata for %s", name)
		}
		selected[name] = asset
	}
	return selected, nil
}

func verifyNAPPatchAsset(path string, asset napPatchAsset) error {
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() {
		return fmt.Errorf("not a regular file: %s", path)
	}
	if info.Size() != asset.Size {
		return fmt.Errorf("%w: file size mismatch for %s", errNAPPatchMismatch, path)
	}
	hash := sha256.New()
	if _, err := io.Copy(hash, file); err != nil {
		return fmt.Errorf("hash %s: %w", path, err)
	}
	if !strings.EqualFold(hex.EncodeToString(hash.Sum(nil)), asset.SHA256) {
		return fmt.Errorf("%w: SHA-256 mismatch for %s", errNAPPatchMismatch, path)
	}
	return nil
}

func (g *GitService) InstallNAPPatch(gameDir, patchChoice string) (bool, string) {
	if strings.TrimSpace(gameDir) == "" {
		return false, "game directory is not selected"
	}
	absoluteGameDir, err := filepath.Abs(gameDir)
	if err != nil {
		return false, fmt.Errorf("resolve game directory: %w", err).Error()
	}
	info, err := os.Stat(absoluteGameDir)
	if err != nil {
		return false, fmt.Errorf("open game directory: %w", err).Error()
	}
	if !info.IsDir() {
		return false, "game path is not a directory"
	}
	patchFiles, err := napPatchFiles(patchChoice)
	if err != nil {
		return false, err.Error()
	}
	manifestData, err := os.ReadFile(filepath.Join(constant.NAPPatchStorageUrl, napPatchManifestFilename(patchChoice)))
	if err != nil {
		return false, fmt.Errorf("read downloaded patch manifest: %w", err).Error()
	}
	var manifest napPatchManifest
	if err := json.Unmarshal(manifestData, &manifest); err != nil {
		return false, fmt.Errorf("parse downloaded patch manifest: %w", err).Error()
	}

	assetNames := patchAssetNames(patchFiles)
	installFiles := make([]patchFile, 0, len(patchFiles))
	for _, file := range patchFiles {
		installFiles = append(installFiles, patchFile{
			source:      filepath.Join(constant.NAPPatchStorageUrl, file.name),
			destination: filepath.Join(absoluteGameDir, file.name),
		})
	}
	for _, name := range assetNames {
		asset, ok := manifest.Assets[name]
		if !ok {
			return false, fmt.Sprintf("patch manifest is missing %s", name)
		}
		if err := verifyNAPPatchAsset(filepath.Join(constant.NAPPatchStorageUrl, name), asset); err != nil {
			return false, fmt.Errorf("verify patch asset %s: %w", name, err).Error()
		}
	}
	if err := installPatchFiles(absoluteGameDir, installFiles); err != nil {
		return false, fmt.Errorf("install %s patch: %w", patchChoice, err).Error()
	}
	for _, name := range assetNames {
		asset := manifest.Assets[name]
		if err := verifyNAPPatchAsset(filepath.Join(absoluteGameDir, name), asset); err != nil {
			return false, fmt.Errorf("verify installed patch %s: %w", name, err).Error()
		}
	}
	return true, ""
}

func (g *GitService) downloadNAPAsset(
	assetURL string,
	destination string,
	eventName string,
	progressStart float64,
	progressScale float64,
) error {
	if !strings.HasPrefix(assetURL, "https://") {
		return fmt.Errorf("refusing non-HTTPS asset URL")
	}
	if err := os.MkdirAll(filepath.Dir(destination), 0755); err != nil {
		return fmt.Errorf("create download directory: %w", err)
	}

	request, err := http.NewRequest(http.MethodGet, assetURL, nil)
	if err != nil {
		return fmt.Errorf("create download request: %w", err)
	}
	client := &http.Client{
		Timeout: 20 * time.Minute,
		CheckRedirect: func(request *http.Request, _ []*http.Request) error {
			if request.URL.Scheme != "https" {
				return fmt.Errorf("refusing non-HTTPS asset redirect")
			}
			return nil
		},
	}
	response, err := client.Do(request)
	if err != nil {
		return fmt.Errorf("download asset: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return fmt.Errorf("download asset: server returned %s", response.Status)
	}

	temporaryFile, err := os.CreateTemp(filepath.Dir(destination), filepath.Base(destination)+".tmp-*")
	if err != nil {
		return fmt.Errorf("create temporary download: %w", err)
	}
	temporaryPath := temporaryFile.Name()
	defer os.Remove(temporaryPath)

	buffer := make([]byte, 128*1024)
	var downloaded int64
	started := time.Now()
	for {
		count, readErr := response.Body.Read(buffer)
		if count > 0 {
			written, writeErr := temporaryFile.Write(buffer[:count])
			if writeErr != nil {
				temporaryFile.Close()
				return fmt.Errorf("write downloaded asset: %w", writeErr)
			}
			if written != count {
				temporaryFile.Close()
				return io.ErrShortWrite
			}
			downloaded += int64(written)
			if response.ContentLength > 0 {
				percent := progressStart + float64(downloaded)/float64(response.ContentLength)*progressScale
				speed := float64(downloaded) / max(time.Since(started).Seconds(), 0.001)
				application.Get().Event.Emit(eventName, map[string]interface{}{
					"percent": fmt.Sprintf("%.2f", min(percent, progressStart+progressScale)),
					"speed":   fmt.Sprintf("%s/s", HumanFormat(speed)),
				})
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			temporaryFile.Close()
			return fmt.Errorf("read downloaded asset: %w", readErr)
		}
	}
	if err := temporaryFile.Close(); err != nil {
		return fmt.Errorf("close downloaded asset: %w", err)
	}
	if response.ContentLength >= 0 && downloaded != response.ContentLength {
		return fmt.Errorf("incomplete download: received %d of %d bytes", downloaded, response.ContentLength)
	}
	if err := os.Remove(destination); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("replace existing asset: %w", err)
	}
	if err := os.Rename(temporaryPath, destination); err != nil {
		return fmt.Errorf("save downloaded asset: %w", err)
	}
	application.Get().Event.Emit(eventName, map[string]interface{}{
		"percent": fmt.Sprintf("%.2f", progressStart+progressScale),
		"speed":   "",
	})
	return nil
}

func regularFileExists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.Mode().IsRegular()
}

type patchFile struct {
	source      string
	destination string
}

type patchInstallEntry struct {
	patchFile
	stagedPath       string
	originalPath     string
	originalMoved    bool
	newFileInstalled bool
}

func installPatchFiles(gameDir string, patchFiles []patchFile) error {
	entries := make([]patchInstallEntry, 0, len(patchFiles))
	defer func() {
		for _, entry := range entries {
			if entry.stagedPath != "" {
				_ = os.Remove(entry.stagedPath)
			}
			if entry.originalPath != "" && !entry.originalMoved {
				_ = os.Remove(entry.originalPath)
			}
		}
	}()

	for _, patch := range patchFiles {
		if !regularFileExists(patch.source) {
			return fmt.Errorf("patch asset not found: %s", patch.source)
		}
		entry := patchInstallEntry{patchFile: patch}
		stagedFile, err := os.CreateTemp(gameDir, ".sunbringer-patch-stage-*")
		if err != nil {
			return fmt.Errorf("stage patch file: %w", err)
		}
		entry.stagedPath = stagedFile.Name()
		if err := copyFileContents(stagedFile, patch.source); err != nil {
			stagedFile.Close()
			entries = append(entries, entry)
			return err
		}
		if err := stagedFile.Close(); err != nil {
			entries = append(entries, entry)
			return fmt.Errorf("close staged patch file: %w", err)
		}
		if err := preserveOriginalPatchFile(patch.destination); err != nil {
			entries = append(entries, entry)
			return err
		}
		entries = append(entries, entry)
	}

	for index := range entries {
		entry := &entries[index]
		if info, err := os.Stat(entry.destination); err == nil {
			if !info.Mode().IsRegular() {
				return rollbackPatchFiles(entries, fmt.Errorf("patch destination is not a file: %s", entry.destination))
			}
			originalFile, err := os.CreateTemp(gameDir, ".sunbringer-patch-original-*")
			if err != nil {
				return rollbackPatchFiles(entries, fmt.Errorf("prepare patch rollback: %w", err))
			}
			entry.originalPath = originalFile.Name()
			if err := originalFile.Close(); err != nil {
				return rollbackPatchFiles(entries, fmt.Errorf("close patch rollback file: %w", err))
			}
			if err := os.Remove(entry.originalPath); err != nil {
				return rollbackPatchFiles(entries, fmt.Errorf("prepare patch rollback: %w", err))
			}
			if err := os.Rename(entry.destination, entry.originalPath); err != nil {
				return rollbackPatchFiles(entries, fmt.Errorf("move existing patch destination: %w", err))
			}
			entry.originalMoved = true
		} else if !os.IsNotExist(err) {
			return rollbackPatchFiles(entries, fmt.Errorf("inspect patch destination: %w", err))
		}

		if err := os.Rename(entry.stagedPath, entry.destination); err != nil {
			return rollbackPatchFiles(entries, fmt.Errorf("install patch file: %w", err))
		}
		entry.stagedPath = ""
		entry.newFileInstalled = true
	}

	for _, entry := range entries {
		if entry.originalMoved {
			if err := os.Remove(entry.originalPath); err != nil {
				return fmt.Errorf("remove temporary patch rollback file: %w", err)
			}
		}
	}
	return nil
}

func preserveOriginalPatchFile(destination string) error {
	info, err := os.Stat(destination)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("inspect existing patch destination: %w", err)
	}
	if !info.Mode().IsRegular() {
		return fmt.Errorf("patch destination is not a file: %s", destination)
	}

	backupPath := destination + ".sunbringer-backup"
	if backupInfo, err := os.Stat(backupPath); err == nil {
		if !backupInfo.Mode().IsRegular() {
			return fmt.Errorf("patch backup is not a file: %s", backupPath)
		}
		return nil
	} else if !os.IsNotExist(err) {
		return fmt.Errorf("inspect patch backup: %w", err)
	}

	backupFile, err := os.CreateTemp(filepath.Dir(destination), ".sunbringer-patch-backup-*")
	if err != nil {
		return fmt.Errorf("create patch backup: %w", err)
	}
	temporaryBackupPath := backupFile.Name()
	defer os.Remove(temporaryBackupPath)
	if err := copyFileContents(backupFile, destination); err != nil {
		backupFile.Close()
		return fmt.Errorf("write patch backup: %w", err)
	}
	if err := backupFile.Close(); err != nil {
		return fmt.Errorf("close patch backup: %w", err)
	}
	if err := os.Rename(temporaryBackupPath, backupPath); err != nil {
		return fmt.Errorf("save patch backup: %w", err)
	}
	return nil
}

func copyFileContents(destination *os.File, sourcePath string) error {
	source, err := os.Open(sourcePath)
	if err != nil {
		return fmt.Errorf("open patch source: %w", err)
	}
	defer source.Close()
	if _, err := io.Copy(destination, source); err != nil {
		return fmt.Errorf("copy patch file: %w", err)
	}
	return nil
}

func rollbackPatchFiles(entries []patchInstallEntry, cause error) error {
	for index := len(entries) - 1; index >= 0; index-- {
		entry := &entries[index]
		if entry.newFileInstalled {
			if err := os.Remove(entry.destination); err != nil && !os.IsNotExist(err) {
				cause = fmt.Errorf("%w; remove partially installed file: %v", cause, err)
			}
		}
		if entry.originalMoved {
			if err := os.Rename(entry.originalPath, entry.destination); err != nil {
				cause = fmt.Errorf("%w; restore original patch file: %v", cause, err)
			} else {
				entry.originalMoved = false
			}
		}
	}
	return cause
}
