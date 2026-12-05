package fsService

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sunbringer-launcher/pkg/constant"
	"sunbringer-launcher/pkg/sevenzip"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"golang.org/x/sys/windows"
)

type FSService struct{}

const thaumielOffsetsURL = "https://git.xeondev.com/CovenantOfDayat/storyteller/raw/branch/beta-3.5.1/assets/offsets.zon"

func napConfigFile(gameDir, name string) (string, error) {
	if strings.TrimSpace(gameDir) == "" {
		return "", fmt.Errorf("select the NAP game folder first")
	}
	root, err := filepath.Abs(gameDir)
	if err != nil {
		return "", fmt.Errorf("resolve NAP game folder %q: %w", gameDir, err)
	}
	info, err := os.Stat(root)
	if err != nil {
		return "", fmt.Errorf("open NAP game folder %s: %w", root, err)
	}
	if !info.IsDir() {
		return "", fmt.Errorf("NAP game path is not a folder: %s", root)
	}
	return filepath.Join(root, name), nil
}

func (f *FSService) FetchUpstreamOffsetsFile() (string, error) {
	client := &http.Client{Timeout: 20 * time.Second}
	response, err := client.Get(thaumielOffsetsURL)
	if err != nil {
		return "", fmt.Errorf("fetch upstream offsets.zon: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return "", fmt.Errorf("fetch upstream offsets.zon: server returned %s", response.Status)
	}
	content, err := io.ReadAll(io.LimitReader(response.Body, 2<<20))
	if err != nil {
		return "", fmt.Errorf("read upstream offsets.zon: %w", err)
	}
	if len(content) == 0 {
		return "", fmt.Errorf("upstream offsets.zon is empty")
	}
	return string(content), nil
}

func (f *FSService) ReadOffsetsFile(gameDir string) (string, error) {
	filePath, err := napConfigFile(gameDir, "offsets.zon")
	if err != nil {
		return "", err
	}
	content, err := os.ReadFile(filePath)
	if err != nil {
		return "", fmt.Errorf("read offsets.zon at %s: %w", filePath, err)
	}
	return string(content), nil
}

func (f *FSService) WriteOffsetsFile(gameDir, content string) error {
	filePath, err := napConfigFile(gameDir, "offsets.zon")
	if err != nil {
		return err
	}
	info, err := os.Stat(filePath)
	if err != nil {
		return fmt.Errorf("locate offsets.zon at %s: %w", filePath, err)
	}
	if !info.Mode().IsRegular() {
		return fmt.Errorf("offsets.zon is not a regular file: %s", filePath)
	}
	if err := os.WriteFile(filePath, []byte(content), info.Mode().Perm()); err != nil {
		return fmt.Errorf("save offsets.zon at %s: %w", filePath, err)
	}
	return nil
}

func resolveCustomConfigFile(gameDir, target string) (string, error) {
	target = strings.TrimSpace(target)
	if target == "" {
		return "", fmt.Errorf("no file specified")
	}
	if filepath.IsAbs(target) {
		return filepath.Clean(target), nil
	}
	return napConfigFile(gameDir, target)
}

func (f *FSService) ReadCustomConfigFile(gameDir, target string) (string, error) {
	filePath, err := resolveCustomConfigFile(gameDir, target)
	if err != nil {
		return "", err
	}
	content, err := os.ReadFile(filePath)
	if os.IsNotExist(err) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("read %s at %s: %w", filepath.Base(filePath), filePath, err)
	}
	return string(content), nil
}

func (f *FSService) WriteCustomConfigFile(gameDir, target, content string) error {
	filePath, err := resolveCustomConfigFile(gameDir, target)
	if err != nil {
		return err
	}
	mode := os.FileMode(0644)
	if info, err := os.Stat(filePath); err == nil {
		if !info.Mode().IsRegular() {
			return fmt.Errorf("%s is not a regular file: %s", filepath.Base(filePath), filePath)
		}
		mode = info.Mode().Perm()
	} else if !os.IsNotExist(err) {
		return fmt.Errorf("locate %s at %s: %w", filepath.Base(filePath), filePath, err)
	}
	if err := os.MkdirAll(filepath.Dir(filePath), 0755); err != nil {
		return fmt.Errorf("create directory for %s: %w", filepath.Base(filePath), err)
	}
	if err := os.WriteFile(filePath, []byte(content), mode); err != nil {
		return fmt.Errorf("save %s at %s: %w", filepath.Base(filePath), filePath, err)
	}
	return nil
}

func (f *FSService) GetExistingConfigFiles(gameDir string, fileNames []string) []string {
	var found []string
	if strings.TrimSpace(gameDir) == "" {
		return found
	}
	entries, err := os.ReadDir(gameDir)
	if err != nil {
		return found
	}
	lookup := make(map[string]bool)
	for _, entry := range entries {
		if !entry.IsDir() {
			lookup[entry.Name()] = true
		}
	}
	for _, name := range fileNames {
		if lookup[name] {
			found = append(found, name)
		}
	}
	return found
}

func (f *FSService) ReadUIDCustomFile(gameDir string) (string, error) {
	return f.ReadCustomConfigFile(gameDir, "uid_custom.txt")
}

func (f *FSService) WriteUIDCustomFile(gameDir, content string) error {
	return f.WriteCustomConfigFile(gameDir, "uid_custom.txt", content)
}

func (f *FSService) PickFolder() (string, error) {
	dialog := application.Get().Dialog.OpenFile().
		CanChooseDirectories(true).
		CanChooseFiles(false).
		ResolvesAliases(true)
	if runtime.GOOS == "darwin" {
		dialog.SetMessage("Select the game folder")
	} else {
		dialog.SetTitle("Select the game folder")
	}
	return dialog.PromptForSingleSelection()
}

func (f *FSService) PickFileWithDirectory(filter, defaultDir string) (string, error) {
	dialog := application.Get().Dialog.OpenFile().
		CanChooseFiles(true).
		ResolvesAliases(true)
	if strings.TrimSpace(defaultDir) != "" {
		if abs, err := filepath.Abs(defaultDir); err == nil && f.DirExists(abs) {
			dialog.SetDirectory(abs)
		}
	}
	if runtime.GOOS == "darwin" {
		dialog.SetMessage("Select a file")
	} else {
		dialog.SetTitle("Select a file")
	}
	if filter == "exe" {
		dialog.AddFilter("Executable Files (*.exe)", "*.exe")
	} else if filter == "zip" {
		dialog.AddFilter("ZIP archives (*.zip)", "*.zip")
	} else if filter == "patch" {
		dialog.AddFilter("Patch files (*.zip;*.7z;*.ziff)", "*.zip;*.7z;*.ziff")
	} else if filter == "config" || filter == "txt" {
		dialog.AddFilter("Config and Text Files (*.txt;*.zon;*.json;*.ini;*.cfg;*)", "*.txt;*.zon;*.json;*.ini;*.cfg;*.*")
		dialog.AddFilter("All Files (*.*)", "*.*")
	} else {
		dialog.AddFilter("All Files (*.*)", "*.*")
	}
	if path, err := dialog.PromptForSingleSelection(); err == nil {
		return path, nil
	}
	return "", nil
}

func (f *FSService) PickFile(filter string) (string, error) {
	return f.PickFileWithDirectory(filter, "")
}

func (f *FSService) ExportDiscRecommendations(content string) (string, error) {
	if len(content) == 0 || len(content) > 1<<20 || !json.Valid([]byte(content)) {
		return "", fmt.Errorf("Drive Disc recommendations must be valid JSON under 1 MiB")
	}

	dialog := application.Get().Dialog.SaveFile()
	dialog.SetOptions(&application.SaveFileDialogOptions{
		Title:    "Save Drive Disc recommendations for build",
		Filename: "disc-recommendations.json",
	})
	dialog.AddFilter("JSON files (*.json)", "*.json")
	filePath, err := dialog.PromptForSingleSelection()
	if err != nil {
		return "", fmt.Errorf("choose a Drive Disc recommendations file: %w", err)
	}
	if filePath == "" {
		return "", nil
	}
	if filepath.Ext(filePath) == "" {
		filePath += ".json"
	}
	if err := os.WriteFile(filePath, []byte(content), 0644); err != nil {
		return "", fmt.Errorf("save Drive Disc recommendations to %s: %w", filePath, err)
	}
	return filePath, nil
}

func (f *FSService) DirExists(path string) bool {
	info, err := os.Stat(path)
	if err != nil {
		return false
	}
	return info.IsDir()
}

func (f *FSService) FileExists(path string) bool {
	if info, err := os.Stat(path); err == nil {
		return info.Mode().IsRegular()
	}
	return false
}

func (f *FSService) GetDir(path string) string {
	return filepath.Dir(path)
}

func (f *FSService) Join(paths ...string) string {
	return filepath.Join(paths...)
}

func (f *FSService) RemoveFile(path string) error {
	return os.Remove(path)
}

func (f *FSService) StartApp(path string) (bool, string) {
	cmd := exec.Command(path)
	err := cmd.Start()
	if err != nil {
		return false, err.Error()
	}

	if strings.HasSuffix(path, "ZenlessZoneZeroBeta.exe") {
		go func() {
			_ = cmd.Wait()
			application.Get().Event.Emit("game:exit")
		}()
	}

	return true, ""
}

func (f *FSService) StartWithConsole(path string) (bool, string) {
	cmd, absPath, err := startConsoleProcess(path)
	if err != nil {
		return false, err.Error()
	}

	if err := cmd.Start(); err != nil {
		return false, err.Error()
	}

	go func() {
		_ = cmd.Wait()
		if strings.ToLower(filepath.Base(absPath)) == "firefly-go_win.exe" ||
			strings.EqualFold(filepath.Base(absPath), constant.NAPServerExecutable) ||
			strings.EqualFold(filepath.Base(absPath), constant.NAPSDKServerExecutable) {
			application.Get().Event.Emit("server:exit")
		}
	}()
	go monitorLaunchedGame(filepath.Dir(absPath))
	return true, ""
}

func monitorLaunchedGame(gameDir string) {
	if runtime.GOOS != "windows" {
		return
	}

	detected := false
	for {
		running := gameExecutableRunning(gameDir)
		if running {
			detected = true
		} else if detected {
			application.Get().Event.Emit("game:exit")
			return
		}
		time.Sleep(500 * time.Millisecond)
	}
}

func gameExecutableRunning(gameDir string) bool {
	absDir, err := filepath.Abs(gameDir)
	if err != nil {
		return false
	}
	quotedDir := strings.ReplaceAll(absDir, "'", "''")
	script := `
$ErrorActionPreference='SilentlyContinue'
$target='` + quotedDir + `'
$names=@('ZenlessZoneZeroBeta.exe','ZenlessZoneZero.exe')
$processes=Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
	$_.ExecutablePath -and $names -contains [System.IO.Path]::GetFileName($_.ExecutablePath)
} | Where-Object { $_.ExecutablePath.StartsWith($target, [System.StringComparison]::OrdinalIgnoreCase) }
if ($processes) { 'RUNNING' }
`
	output, err := exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script).CombinedOutput()
	return err == nil && strings.TrimSpace(string(output)) == "RUNNING"
}

func (f *FSService) StartNAPServer() (bool, string) {
	command, _, err := startConsoleProcess(constant.ZigExecutable)
	if err != nil {
		return false, fmt.Errorf("prepare Remielle server command: %w", err).Error()
	}
	serverDir, err := filepath.Abs(constant.RemielleStorageDir)
	if err != nil {
		return false, fmt.Errorf("resolve Remielle source folder: %w", err).Error()
	}
	command.Dir = serverDir
	command.Args = append(command.Args, "build", "serve-all")
	if err := command.Start(); err != nil {
		return false, fmt.Errorf("start Remielle with zig build serve-all: %w", err).Error()
	}
	go func() {
		_ = command.Wait()
		application.Get().Event.Emit("server:exit")
	}()
	return true, ""
}

func (f *FSService) StartKafkaServer() (bool, string) {
	serverExecutable := filepath.Join(constant.KafkaStorageDir, "zig-out", "bin", "cecilia.exe")
	command, _, err := startConsoleProcess(serverExecutable)
	if err != nil {
		return false, fmt.Errorf("prepare Kafka server executable: %w", err).Error()
	}
	serverDir, err := filepath.Abs(constant.KafkaStorageDir)
	if err != nil {
		return false, fmt.Errorf("resolve Kafka source folder: %w", err).Error()
	}
	command.Dir = serverDir
	if err := command.Start(); err != nil {
		return false, fmt.Errorf("start Kafka server executable: %w", err).Error()
	}
	go func() {
		_ = command.Wait()
		application.Get().Event.Emit("server:exit")
	}()
	return true, ""
}

func startConsoleProcess(path string) (*exec.Cmd, string, error) {
	absPath, err := filepath.Abs(path)
	if err != nil {
		return nil, "", err
	}

	info, err := os.Stat(absPath)
	if err != nil {
		return nil, "", fmt.Errorf("file not found: %s: %w", absPath, err)
	}
	if !info.Mode().IsRegular() {
		return nil, "", fmt.Errorf("not a file: %s", absPath)
	}
	cmd := exec.Command(absPath)
	cmd.Dir = filepath.Dir(absPath)
	cmd.Stdin = nil
	cmd.Stdout = nil
	cmd.Stderr = nil

	cmd.SysProcAttr = &windows.SysProcAttr{
		CreationFlags: windows.CREATE_NEW_CONSOLE |
			windows.CREATE_BREAKAWAY_FROM_JOB,
		NoInheritHandles: true,
	}
	return cmd, absPath, nil
}

func (f *FSService) OpenFolder(path string) (bool, string) {
	absPath, err := filepath.Abs(path)
	if err != nil {
		return false, "failed to resolve absolute path: " + err.Error()
	}

	if !f.DirExists(absPath) {
		return false, "directory not found: " + absPath
	}

	url := "file:///" + filepath.ToSlash(absPath)
	application.Get().Browser.OpenURL(url)

	return true, ""
}

func (f *FSService) FileExistsInZip(archivePath, fileInside string) (bool, string) {
	exists, err := sevenzip.IsFileIn7z(archivePath, fileInside)
	if err != nil {
		return false, err.Error()
	}
	return exists, ""
}
