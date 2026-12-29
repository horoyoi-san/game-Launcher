package fsService

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"SilverWolf999-launcher/pkg/constant"
	"SilverWolf999-launcher/pkg/hiddenexec"

	"github.com/wailsapp/wails/v3/pkg/application"
	"golang.org/x/sys/windows"
)

func (f *FSService) StartNAPServer() (bool, string) {
	command, _, err := startNAPConsoleProcess(constant.ZigExecutable)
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
		return false, fmt.Errorf("start Remielle server: %w", err).Error()
	}
	go func() {
		_ = command.Wait()
		application.Get().Event.Emit("server:exit")
	}()
	return true, ""
}

func (f *FSService) StartKafkaServer() (bool, string) {
	serverPath := filepath.Join(constant.KafkaStorageDir, "zig-out", "bin", "zinni.exe")
	command, _, err := startNAPConsoleProcess(serverPath)
	if err != nil {
		return false, fmt.Errorf("prepare Kafka server executable: %w", err).Error()
	}
	serverDir, err := filepath.Abs(constant.KafkaStorageDir)
	if err != nil {
		return false, fmt.Errorf("resolve Kafka source folder: %w", err).Error()
	}
	command.Dir = serverDir
	if err := command.Start(); err != nil {
		return false, fmt.Errorf("start Kafka server: %w", err).Error()
	}
	go func() {
		_ = command.Wait()
		application.Get().Event.Emit("server:exit")
	}()
	return true, ""
}

func startNAPConsoleProcess(path string) (*exec.Cmd, string, error) {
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

	command := exec.Command(absPath)
	command.Dir = filepath.Dir(absPath)
	command.SysProcAttr = &windows.SysProcAttr{
		CreationFlags:    windows.CREATE_NEW_CONSOLE | windows.CREATE_BREAKAWAY_FROM_JOB,
		NoInheritHandles: true,
	}
	return command, absPath, nil
}

func monitorLaunchedGame(gameDir string, launcherDone <-chan struct{}) {
	if runtime.GOOS != "windows" {
		return
	}
	timer := time.NewTimer(2 * time.Minute)
	defer timer.Stop()
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()

	detected := false
	var launchGraceTimer *time.Timer
	var launchGrace <-chan time.Time
	defer func() {
		if launchGraceTimer != nil {
			launchGraceTimer.Stop()
		}
	}()
	for {
		if gameExecutableRunning(gameDir) {
			detected = true
		} else if detected {
			application.Get().Event.Emit("game:exit")
			return
		}

		select {
		case <-launcherDone:
			if !detected {
				launchGraceTimer = time.NewTimer(20 * time.Second)
				launchGrace = launchGraceTimer.C
			}
			launcherDone = nil
		case <-launchGrace:
			if !detected {
				application.Get().Event.Emit("game:exit")
				return
			}
			launchGrace = nil
		case <-timer.C:
			if !detected {
				application.Get().Event.Emit("game:exit")
				return
			}
		case <-ticker.C:
		}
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
	command := exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script)
	hiddenexec.HideWindow(command)
	output, err := command.CombinedOutput()
	return err == nil && strings.TrimSpace(string(output)) == "RUNNING"
}
