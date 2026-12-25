package fsService

import (
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"SilverWolf999-launcher/pkg/hiddenexec"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// monitorHKRPGGame tracks the game started by the patched launcher. That
// launcher can exit before StarRail.exe, so its process lifetime is not the
// same as the game's lifetime.
func monitorHKRPGGame(gameDir string, launcherDone <-chan struct{}) {
	if runtime.GOOS != "windows" {
		return
	}

	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()
	deadline := time.NewTimer(3 * time.Minute)
	defer deadline.Stop()
	deadlineCh := deadline.C

	var graceTimer *time.Timer
	var launchGrace <-chan time.Time
	detected := false
	for {
		if starRailExecutableRunning(gameDir) {
			if !detected {
				detected = true
				deadline.Stop()
				deadlineCh = nil
			}
		} else if detected {
			application.Get().Event.Emit("game:exit")
			return
		}

		select {
		case <-launcherDone:
			launcherDone = nil
			if !detected && graceTimer == nil {
				graceTimer = time.NewTimer(45 * time.Second)
				launchGrace = graceTimer.C
			}
		case <-launchGrace:
			if !detected {
				application.Get().Event.Emit("game:exit")
				return
			}
			launchGrace = nil
		case <-deadlineCh:
			application.Get().Event.Emit("game:exit")
			return
		case <-ticker.C:
		}
	}
}

func starRailExecutableRunning(gameDir string) bool {
	absDir, err := filepath.Abs(gameDir)
	if err != nil {
		return false
	}
	target := strings.ReplaceAll(absDir, "'", "''")
	script := `
$ErrorActionPreference='SilentlyContinue'
$target='` + target + `'
$processes=Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
	$_.ExecutablePath -and [System.IO.Path]::GetFileName($_.ExecutablePath) -ieq 'StarRail.exe' -and
	$_.ExecutablePath.StartsWith($target, [System.StringComparison]::OrdinalIgnoreCase)
}
if ($processes) { 'RUNNING' } else {
	$process=Get-Process -Name 'StarRail' -ErrorAction SilentlyContinue
	if ($process) { 'RUNNING' }
}
`
	command := exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script)
	hiddenexec.HideWindow(command)
	output, err := command.CombinedOutput()
	return err == nil && strings.TrimSpace(string(output)) == "RUNNING"
}
