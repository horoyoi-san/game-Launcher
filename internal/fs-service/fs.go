package fsService

import (
	"SilverWolf999-launcher/pkg/constant"
	"SilverWolf999-launcher/pkg/sevenzip"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"

	"SilverWolf999-launcher/internal/sophon"
	"github.com/wailsapp/wails/v3/pkg/application"
)

type FSService struct {
	downloadMu     sync.Mutex
	downloadCancel context.CancelFunc
	downloadResume chan struct{}
}

func (f *FSService) PickFolder() (string, error) {
	dialog := application.Get().Dialog.OpenFile().
		CanChooseDirectories(true).
		CanCreateDirectories(true).
		ResolvesAliases(true)
	if runtime.GOOS == "darwin" {
		dialog.SetMessage("Select a file/directory")
	} else {
		dialog.SetTitle("Select a file/directory")
	}
	return dialogSelection(dialog.PromptForSingleSelection())
}

func (f *FSService) PickFile(filter string) (string, error) {
	dialog := application.Get().Dialog.OpenFile().
		CanChooseFiles(true).
		ResolvesAliases(true)
	if runtime.GOOS == "darwin" {
		dialog.SetMessage("Select a file/directory")
	} else {
		dialog.SetTitle("Select a file/directory")
	}
	if filter == "exe" {
		dialog.AddFilter("Executable Files (*.exe)", "*.exe")
	} else if filter == "json" {
		dialog.AddFilter("JSON files (*.json)", "*.json")
	} else if filter == "zip" {
		dialog.AddFilter("ZIP archives (*.zip)", "*.zip")
	} else if filter == "patch" {
		dialog.AddFilter("Patch files (*.zip;*.7z;*.ziff)", "*.zip;*.7z;*.ziff")
	} else if filter == "config" {
		dialog.AddFilter("Config and text files (*.txt;*.zon;*.json;*.ini;*.cfg)", "*.txt;*.zon;*.json;*.ini;*.cfg")
		dialog.AddFilter("All files (*.*)", "*.*")
	}
	return dialogSelection(dialog.PromptForSingleSelection())
}

// Wails reports cancellation as an error on Windows. Preserve other errors so
// the caller can show why a file picker failed.
func dialogSelection(path string, err error) (string, error) {
	if err != nil && strings.EqualFold(err.Error(), "cancelled by user") {
		return "", nil
	}
	return path, err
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
	cmd.Dir = filepath.Dir(path)
	err := cmd.Start()
	if err != nil {
		return false, err.Error()
	}

	go func() {
		_ = cmd.Wait()
		application.Get().Event.Emit("game:exit")
	}()

	return true, ""
}

func (f *FSService) StartWithConsole(path string) (bool, string) {
	command, absPath, err := startNAPConsoleProcess(path)
	if err != nil {
		return false, err.Error()
	}
	if err := command.Start(); err != nil {
		return false, err.Error()
	}
	launcherDone := make(chan struct{})
	go func() {
		_ = command.Wait()
		close(launcherDone)
		switch strings.ToLower(filepath.Base(absPath)) {
		case "firefly-go_win.exe", constant.NAPServerExecutable, constant.NAPSDKServerExecutable:
			application.Get().Event.Emit("server:exit")
		}
	}()
	starRailLauncher := false
	if strings.EqualFold(filepath.Base(absPath), "launcher.exe") {
		if info, statErr := os.Stat(filepath.Join(filepath.Dir(absPath), "StarRail.exe")); statErr == nil && info.Mode().IsRegular() {
			starRailLauncher = true
		}
	}
	if starRailLauncher {
		go monitorHKRPGGame(filepath.Dir(absPath), launcherDone)
	} else {
		go monitorLaunchedGame(filepath.Dir(absPath), launcherDone)
	}
	return true, ""
}

func (f *FSService) StartHKRPGServer() (bool, string) {
	serverRoot, err := filepath.Abs(constant.ServerStorageUrl)
	if err != nil {
		return false, "resolve server directory: " + err.Error()
	}
	designOverrideDir := filepath.Join(serverRoot, "design_override")
	executables := []string{
		filepath.Join(constant.ServerStorageUrl, constant.HKRPGSDKServerExecutable),
		filepath.Join(constant.ServerStorageUrl, constant.HKRPGServerExecutable),
	}

	commands := make([]*exec.Cmd, 0, len(executables))
	for _, executable := range executables {
		command, _, err := startNAPConsoleProcess(executable)
		if err != nil {
			stopHKRPGProcesses(commands)
			return false, fmt.Sprintf("prepare server process %s: %v", executable, err)
		}
		command.Env = append(os.Environ(), "HOYO_DESIGN_OVERRIDE_DIR="+designOverrideDir)
		if err := command.Start(); err != nil {
			stopHKRPGProcesses(commands)
			return false, fmt.Sprintf("start server process %s: %v", executable, err)
		}
		commands = append(commands, command)
	}

	go func() {
		var waitGroup sync.WaitGroup
		for _, command := range commands {
			waitGroup.Add(1)
			go func() {
				defer waitGroup.Done()
				_ = command.Wait()
			}()
		}
		waitGroup.Wait()
		application.Get().Event.Emit("server:exit")
	}()
	return true, ""
}

func stopHKRPGProcesses(commands []*exec.Cmd) {
	for _, command := range commands {
		if command.Process != nil {
			_ = command.Process.Kill()
			_, _ = command.Process.Wait()
		}
	}
}

func (f *FSService) OpenFolder(path string) (bool, string) {
	absPath, err := filepath.Abs(path)
	if err != nil {
		return false, "failed to resolve absolute path: " + err.Error()
	}

	if !f.DirExists(absPath) {
		return false, "directory not found: " + absPath
	}

	if runtime.GOOS == "windows" {
		_ = exec.Command("explorer", absPath).Start()
		return true, ""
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

func (f *FSService) GetLauncherDir() (string, error) {
	exePath, err := os.Executable()
	if err != nil {
		return "", err
	}
	return filepath.Dir(exePath), nil
}

func (f *FSService) ResolveLauncherPath(relative string) (string, error) {
	relative = strings.TrimSpace(relative)
	if relative == "" {
		return "", fmt.Errorf("relative launcher path is required")
	}
	if filepath.IsAbs(relative) {
		if f.FileExists(relative) || f.DirExists(relative) {
			return filepath.Abs(relative)
		}
		return "", fmt.Errorf("path not found: %s", relative)
	}

	workDir, err := os.Getwd()
	if err != nil {
		workDir = ""
	}
	executable, _ := os.Executable()
	executableDir := filepath.Dir(executable)
	candidates := []string{
		filepath.Join(workDir, relative),
		filepath.Join(executableDir, relative),
		filepath.Join(executableDir, "..", relative),
		filepath.Join(executableDir, "..", "..", relative),
		filepath.Join(workDir, "..", relative),
		filepath.Join(workDir, "..", "..", relative),
	}
	for _, candidate := range candidates {
		cleanCandidate, err := filepath.Abs(candidate)
		if err != nil {
			continue
		}
		if f.FileExists(cleanCandidate) || f.DirExists(cleanCandidate) {
			return cleanCandidate, nil
		}
	}
	return "", fmt.Errorf("launcher path not found: %s", relative)
}

func (f *FSService) RunDownloader(gameID string, pkg string, version string, output string, region string, branch string, launcherID string, mode string, sourceVersion string) (bool, error) {
	f.downloadMu.Lock()
	if f.downloadCancel != nil {
		f.downloadMu.Unlock()
		return false, fmt.Errorf("a download is already running")
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	f.downloadCancel = cancel
	f.downloadResume = nil
	f.downloadMu.Unlock()
	defer func() {
		f.downloadMu.Lock()
		f.downloadCancel = nil
		f.downloadResume = nil
		f.downloadMu.Unlock()
	}()

	if output == "" {
		return false, fmt.Errorf("output directory is required")
	}
	if !filepath.IsAbs(output) {
		launcherDir, err := f.GetLauncherDir()
		if err != nil {
			return false, err
		}
		output = filepath.Join(launcherDir, output)
	}
	application.Get().Event.Emit("download:started")

	config, ok := sophonRegionEndpoints[strings.ToUpper(region)]
	if !ok {
		return false, fmt.Errorf("unsupported Sophon region: %s", region)
	}
	controls := sophon.Controls{
		Wait: func(ctx context.Context) error {
			for {
				f.downloadMu.Lock()
				resume := f.downloadResume
				f.downloadMu.Unlock()
				if resume == nil {
					return ctx.Err()
				}
				select {
				case <-ctx.Done():
					return ctx.Err()
				case <-resume:
				}
			}
		},
	}
	err := sophon.Download(ctx, sophon.Request{
		Config: sophon.BuildConfig{
			BranchesURL: config.url,
			BuildURL:    config.buildURL,
			PlatformApp: config.platformApp,
		},
		GameID:        gameID,
		Package:       pkg,
		Version:       version,
		SourceVersion: sourceVersion,
		Output:        output,
		Region:        strings.ToUpper(region),
		Branch:        branch,
		Launcher:      launcherID,
		Mode:          mode,
	}, controls, func(progress sophon.Progress) {
		application.Get().Event.Emit("download:progress", progress)
	})
	if err != nil {
		if ctx.Err() != nil {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

func (f *FSService) PauseDownloader() (bool, error) {
	f.downloadMu.Lock()
	defer f.downloadMu.Unlock()
	if f.downloadCancel == nil {
		return false, fmt.Errorf("no active download to pause")
	}
	if f.downloadResume != nil {
		return true, nil
	}
	f.downloadResume = make(chan struct{})
	return true, nil
}

func (f *FSService) ResumeDownloader() (bool, error) {
	f.downloadMu.Lock()
	defer f.downloadMu.Unlock()
	if f.downloadCancel == nil {
		return false, fmt.Errorf("no active download to resume")
	}
	if f.downloadResume == nil {
		return true, nil
	}
	close(f.downloadResume)
	f.downloadResume = nil
	return true, nil
}

func (f *FSService) CancelDownloader() (bool, error) {
	f.downloadMu.Lock()
	defer f.downloadMu.Unlock()
	if f.downloadCancel == nil {
		return false, fmt.Errorf("no active download to cancel")
	}
	f.downloadCancel()
	return true, nil
}
