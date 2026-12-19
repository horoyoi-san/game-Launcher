package kafka

import (
	"context"
	"errors"
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"

	"SilverWolf999-launcher/pkg/constant"
	"SilverWolf999-launcher/pkg/hiddenexec"
)

func withPlayerSave(playerUID uint32, update func(*zonNode) (bool, error)) (string, error) {
	if playerUID == 0 {
		return "", errors.New("player UID must be greater than zero")
	}
	serverDir, err := filepath.Abs(constant.KafkaStorageDir)
	if err != nil {
		return "", fmt.Errorf("resolve Kafka folder: %w", err)
	}
	executable := filepath.Join(serverDir, "zig-out", "bin", "cecilia.exe")
	savePath := filepath.Join(serverDir, "cecilia-storage", "players", strconv.FormatUint(uint64(playerUID), 10)+".bin")
	if info, err := os.Stat(executable); err != nil || !info.Mode().IsRegular() {
		return "", fmt.Errorf("Kafka save tools are missing; build the Kafka server first (%s)", executable)
	}

	// Validate the edit first. Before writing, confirm there are no game
	// connections that could keep this UID save cached in a live session.
	root, err := loadPlayerZON(playerUID)
	if err != nil {
		return "", err
	}
	changed, err := update(root)
	if err != nil {
		return "", err
	}
	if !changed {
		return "", nil
	}
	if _, err := packPlayerZON(executable, serverDir, root); err != nil {
		return "", fmt.Errorf("validate edited Kafka UID %d save: %w", playerUID, err)
	}
	if err := ensureKafkaNoConnectedClients(); err != nil {
		return "", err
	}
	root, err = loadPlayerZON(playerUID)
	if err != nil {
		return "", err
	}
	changed, err = update(root)
	if err != nil {
		return "", fmt.Errorf("re-check Kafka UID %d save after verifying connections: %w", playerUID, err)
	}
	if !changed {
		return "", nil
	}
	original, err := os.ReadFile(savePath)
	if err != nil {
		return "", fmt.Errorf("could not read Kafka UID %d save %s: %w", playerUID, savePath, err)
	}
	workDir, err := os.MkdirTemp("", "sunbringer-kafka-save-*")
	if err != nil {
		return "", fmt.Errorf("create Kafka save workspace: %w", err)
	}
	defer os.RemoveAll(workDir)
	packed, err := packPlayerZONInDir(executable, serverDir, root, workDir)
	if err != nil {
		return "", fmt.Errorf("pack edited Kafka UID %d save: %w", playerUID, err)
	}
	if err := ensureKafkaNoConnectedClients(); err != nil {
		return "", err
	}
	backupPath := savePath + ".backup-" + time.Now().Format("20060102-150405.000000000")
	if err := copySaveFile(backupPath, original); err != nil {
		return "", fmt.Errorf("back up Kafka UID %d save: %w", playerUID, err)
	}
	staged, err := os.CreateTemp(filepath.Dir(savePath), ".kafka-player-save-*.tmp")
	if err != nil {
		return "", fmt.Errorf("stage edited Kafka UID %d save: %w", playerUID, err)
	}
	stagedPath := staged.Name()
	defer os.Remove(stagedPath)
	_, err = staged.Write(packed)
	if err == nil {
		err = staged.Sync()
	}
	if closeErr := staged.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return "", fmt.Errorf("write staged Kafka UID save: %w", err)
	}
	rollbackFile, err := os.CreateTemp(filepath.Dir(savePath), ".kafka-player-rollback-*")
	if err != nil {
		return "", fmt.Errorf("prepare Kafka UID save rollback: %w", err)
	}
	rollbackPath := rollbackFile.Name()
	if err := rollbackFile.Close(); err != nil {
		_ = os.Remove(rollbackPath)
		return "", fmt.Errorf("prepare Kafka UID save rollback: %w", err)
	}
	if err := os.Remove(rollbackPath); err != nil {
		return "", fmt.Errorf("prepare Kafka UID save rollback: %w", err)
	}
	if err := os.Rename(savePath, rollbackPath); err != nil {
		return "", fmt.Errorf("prepare Kafka UID save replacement (backup: %s): %w", backupPath, err)
	}
	if err := os.Rename(stagedPath, savePath); err != nil {
		if rollbackErr := os.Rename(rollbackPath, savePath); rollbackErr != nil {
			return "", fmt.Errorf("replace Kafka UID save failed: %w; restore also failed: %v; backup: %s", err, rollbackErr, backupPath)
		}
		return "", fmt.Errorf("replace Kafka UID save failed; original restored; backup: %s: %w", backupPath, err)
	}
	if err := os.Remove(rollbackPath); err != nil {
		return backupPath, fmt.Errorf("save updated but temporary rollback file could not be removed: %w", err)
	}
	return backupPath, nil
}

func loadPlayerZON(playerUID uint32) (*zonNode, error) {
	if playerUID == 0 {
		return nil, errors.New("player UID must be greater than zero")
	}
	serverDir, err := filepath.Abs(constant.KafkaStorageDir)
	if err != nil {
		return nil, fmt.Errorf("resolve Kafka folder: %w", err)
	}
	executable := filepath.Join(serverDir, "zig-out", "bin", "cecilia.exe")
	savePath := filepath.Join(serverDir, "cecilia-storage", "players", strconv.FormatUint(uint64(playerUID), 10)+".bin")
	if info, err := os.Stat(executable); err != nil || !info.Mode().IsRegular() {
		return nil, fmt.Errorf("Kafka save tools are missing; build the Kafka server first (%s)", executable)
	}
	if _, err := os.Stat(savePath); err != nil {
		return nil, fmt.Errorf("could not find Kafka UID %d save %s: %w", playerUID, savePath, err)
	}
	workDir, err := os.MkdirTemp("", "sunbringer-kafka-read-*")
	if err != nil {
		return nil, fmt.Errorf("create Kafka save workspace: %w", err)
	}
	defer os.RemoveAll(workDir)
	zonPath := filepath.Join(workDir, "player.zon")
	if err := runCeciliaTool(executable, serverDir, "print-player", savePath, "--output="+zonPath); err != nil {
		return nil, fmt.Errorf("decode Kafka UID %d save: %w", playerUID, err)
	}
	zonData, err := os.ReadFile(zonPath)
	if err != nil {
		return nil, fmt.Errorf("read decoded Kafka UID %d save: %w", playerUID, err)
	}
	root, err := parseZON(string(zonData))
	if err != nil {
		return nil, fmt.Errorf("parse decoded Kafka UID %d save: %w", playerUID, err)
	}
	return root, nil
}

func packPlayerZON(executable, serverDir string, root *zonNode) ([]byte, error) {
	workDir, err := os.MkdirTemp("", "sunbringer-kafka-validate-*")
	if err != nil {
		return nil, fmt.Errorf("create Kafka validation workspace: %w", err)
	}
	defer os.RemoveAll(workDir)
	return packPlayerZONInDir(executable, serverDir, root, workDir)
}

func packPlayerZONInDir(executable, serverDir string, root *zonNode, workDir string) ([]byte, error) {
	zonPath := filepath.Join(workDir, "player.zon")
	packedPath := filepath.Join(workDir, "player.bin")
	if err := os.WriteFile(zonPath, []byte(root.encode()+"\n"), 0600); err != nil {
		return nil, fmt.Errorf("write edited ZON file: %w", err)
	}
	if err := runCeciliaTool(executable, serverDir, "pack-player", zonPath, "--output="+packedPath); err != nil {
		return nil, err
	}
	if _, err := os.Stat(packedPath); err != nil {
		return nil, fmt.Errorf("Cecilia did not produce the edited UID save: %w", err)
	}
	packed, err := os.ReadFile(packedPath)
	if err != nil {
		return nil, fmt.Errorf("read packed UID save: %w", err)
	}
	return packed, nil
}

func runCeciliaTool(executable, serverDir string, arguments ...string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	args := append([]string(nil), arguments...)
	command := exec.CommandContext(ctx, executable, args...)
	command.Dir = serverDir
	hiddenexec.HideWindow(command)
	output, err := command.CombinedOutput()
	if ctx.Err() != nil {
		return fmt.Errorf("Cecilia tool timed out: %s", strings.TrimSpace(string(output)))
	}
	if err != nil {
		return fmt.Errorf("Cecilia tool failed: %w\n%s", err, strings.TrimSpace(string(output)))
	}
	return nil
}

func ensureKafkaNoConnectedClients() error {
	if !tcpPortOpen("127.0.0.1:20501") {
		return nil
	}
	if runtime.GOOS != "windows" {
		return errors.New("Kafka is running; disconnect the game client before editing a UID save. The server will remain running")
	}
	serverDir, err := filepath.Abs(constant.KafkaStorageDir)
	if err != nil {
		return fmt.Errorf("resolve Kafka folder: %w", err)
	}
	executable := filepath.Join(serverDir, "zig-out", "bin", "cecilia.exe")
	quotedPath := strings.ReplaceAll(executable, "'", "''")
	script := `
$ErrorActionPreference='Stop'
$target='` + quotedPath + `'
$processes=@(Get-CimInstance Win32_Process -Filter "Name='cecilia.exe'" | Where-Object { $_.ExecutablePath -ieq $target })
if ($processes.Count -eq 0) { 'UNKNOWN'; exit 0 }
$serverProcessId=[uint32]$processes[0].ProcessId
$clients=@(Get-NetTCPConnection -LocalPort 20501 -State Established -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -eq $serverProcessId })
if ($clients.Count -gt 0) { "CONNECTED:$($clients.Count)" } else { 'READY' }
`
	command := exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script)
	hiddenexec.HideWindow(command)
	output, err := command.CombinedOutput()
	if err != nil {
		return fmt.Errorf("could not verify Kafka connections; UID save was not changed and the server was left running: %w\n%s", err, strings.TrimSpace(string(output)))
	}
	switch strings.TrimSpace(string(output)) {
	case "READY":
		return nil
	case "UNKNOWN":
		return errors.New("Kafka port 20501 is active, but the running Cecilia process could not be identified; UID save was not changed and the server was left running")
	default:
		if strings.HasPrefix(strings.TrimSpace(string(output)), "CONNECTED:") {
			return errors.New("a game client is connected to Kafka. Disconnect the game client, then retry; Cecilia will stay running and the UID save was not changed")
		}
		return errors.New("could not verify Kafka connections; UID save was not changed and the server was left running")
	}
}

func tcpPortOpen(address string) bool {
	connection, err := net.DialTimeout("tcp", address, 200*time.Millisecond)
	if err != nil {
		return false
	}
	_ = connection.Close()
	return true
}

func copySaveFile(destination string, contents []byte) error {
	file, err := os.OpenFile(destination, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return err
	}
	if _, err := file.Write(contents); err != nil {
		_ = file.Close()
		_ = os.Remove(destination)
		return err
	}
	if err := file.Sync(); err != nil {
		_ = file.Close()
		_ = os.Remove(destination)
		return err
	}
	return file.Close()
}
