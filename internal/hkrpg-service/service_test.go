package hkrpgService

import (
	"bytes"
	"encoding/json"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestValidateGameRequiresGameAssembly(t *testing.T) {
	root := t.TempDir()
	if _, err := validateGame(root); err == nil {
		t.Fatal("validateGame() accepted a folder without GameAssembly.dll")
	}
}

func TestListAndReadResourceFiles(t *testing.T) {
	root := t.TempDir()
	image := filepath.Join(root, "Textures", "avatar.png")
	if err := os.MkdirAll(filepath.Dir(image), 0o700); err != nil {
		t.Fatal(err)
	}
	png := []byte("\x89PNG\r\n\x1a\n")
	if err := os.WriteFile(image, png, 0o600); err != nil {
		t.Fatal(err)
	}

	service := &HkrpgService{}
	files, err := service.ListResourceFiles(root)
	if err != nil {
		t.Fatal(err)
	}
	if len(files) != 1 || !files[0].IsImage || files[0].RelativePath != "Textures/avatar.png" {
		t.Fatalf("ListResourceFiles() = %+v", files)
	}
	data, err := service.ReadResourceFile(root, "Textures/avatar.png")
	if err != nil {
		t.Fatal(err)
	}
	if data.MimeType != "image/png" || data.Base64 == "" {
		t.Fatalf("ReadResourceFile() = %+v", data)
	}
}

func TestReadResourceFileRejectsTraversal(t *testing.T) {
	service := &HkrpgService{}
	if _, err := service.ReadResourceFile(t.TempDir(), "../outside.png"); err == nil {
		t.Fatal("ReadResourceFile() accepted path traversal")
	}
}

func TestValidateGameReportsNativeFiles(t *testing.T) {
	root := t.TempDir()
	assembly := filepath.Join(root, "GameAssembly.dll")
	if err := os.WriteFile(assembly, []byte("assembly"), 0o600); err != nil {
		t.Fatal(err)
	}
	metadata := filepath.Join(root, "StarRail_Data", "il2cpp_data", "Metadata")
	if err := os.MkdirAll(metadata, 0o700); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"global-metadata.dat", "startup-metadata.dat"} {
		if err := os.WriteFile(filepath.Join(metadata, name), []byte(name), 0o600); err != nil {
			t.Fatal(err)
		}
	}

	result, err := validateGame(root)
	if err != nil {
		t.Fatal(err)
	}
	var decoded map[string]any
	if err := json.Unmarshal([]byte(result), &decoded); err != nil {
		t.Fatal(err)
	}
	if decoded["valid"] != true || decoded["has_game_assembly"] != true {
		t.Fatalf("validateGame() = %s", result)
	}
}

func TestAnalyzeMetadataWritesSummary(t *testing.T) {
	root := t.TempDir()
	output := t.TempDir()
	for _, relative := range []string{
		"GameAssembly.dll",
		filepath.Join("StarRail_Data", "il2cpp_data", "Metadata", "global-metadata.dat"),
		filepath.Join("StarRail_Data", "il2cpp_data", "Metadata", "startup-metadata.dat"),
	} {
		path := filepath.Join(root, relative)
		if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(relative), 0o600); err != nil {
			t.Fatal(err)
		}
	}

	result, err := analyzeMetadata(root, output)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(output, "metadata-summary.json")); err != nil {
		t.Fatal(err)
	}
	var decoded map[string]any
	if err := json.Unmarshal([]byte(result), &decoded); err != nil {
		t.Fatal(err)
	}
	if decoded["summary_file"] == "" {
		t.Fatalf("analyzeMetadata() = %s", result)
	}
}

func TestRunActionRejectsUnknownAction(t *testing.T) {
	service := &HkrpgService{}
	if _, err := service.RunAction(HkrpgActionRequest{Action: "unknown"}); err == nil {
		t.Fatal("RunAction() accepted an unknown action")
	}
}

func TestRunProtoDumperAgainstConfiguredGame(t *testing.T) {
	if os.Getenv("HKRPG_REAL_PROTO_TEST") == "" {
		t.Skip("set HKRPG_REAL_PROTO_TEST=1 to launch the configured game and dump Proto")
	}

	gameDir := os.Getenv("HKRPG_REAL_GAME_DIR")
	if gameDir == "" {
		gameDir = `D:\Horoyoisan\PS\StarRail`
	}
	outputDir := t.TempDir()
	service := &HkrpgService{}
	result, err := service.runProtoDumper(HkrpgActionRequest{
		GameDir:   gameDir,
		OutputDir: outputDir,
	}, "write_to")
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"StarRail.proto", "packetIds.json"} {
		if info, err := os.Stat(filepath.Join(outputDir, name)); err != nil || info.Size() == 0 {
			t.Fatalf("Proto output %s was not created: %v", name, err)
		}
	}
	if result == "" {
		t.Fatal("runProtoDumper() returned an empty result")
	}
}

func TestExtractAssetsAgainstConfiguredGame(t *testing.T) {
	if os.Getenv("HKRPG_REAL_ASSET_TEST") == "" {
		t.Skip("set HKRPG_REAL_ASSET_TEST=1 to extract one asset block")
	}
	gameDir := os.Getenv("HKRPG_REAL_GAME_DIR")
	if gameDir == "" {
		gameDir = `D:\Horoyoisan\PS\StarRail`
	}
	outputDir := t.TempDir()
	result, err := extractAssets(HkrpgActionRequest{
		GameDir:   gameDir,
		OutputDir: outputDir,
		MaxBlocks: "1",
	})
	if err != nil {
		t.Fatal(err)
	}
	if result == "" {
		t.Fatal("extractAssets() returned an empty result")
	}
}

func TestCreateGameInventoryAgainstConfiguredGame(t *testing.T) {
	if os.Getenv("HKRPG_REAL_INVENTORY_TEST") == "" {
		t.Skip("set HKRPG_REAL_INVENTORY_TEST=1 to inventory the configured game")
	}
	gameDir := os.Getenv("HKRPG_REAL_GAME_DIR")
	if gameDir == "" {
		gameDir = `D:\Horoyoisan\PS\StarRail`
	}
	outputDir := t.TempDir()
	if _, err := createGameInventory(gameDir, outputDir); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(outputDir, "game-inventory.json")); err != nil {
		t.Fatal(err)
	}
}

func TestSendDumperCommandWritesResourcesAction(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:42857")
	if err != nil {
		t.Skipf("Dumper IPC port is unavailable: %v", err)
	}
	defer listener.Close()

	received := make(chan []byte, 1)
	go func() {
		connection, acceptErr := listener.Accept()
		if acceptErr != nil {
			return
		}
		defer connection.Close()
		payload, readErr := readIPCFrame(connection)
		if readErr == nil {
			received <- payload
		}
		reply, _ := json.Marshal(map[string]any{
			"Reply": map[string]any{
				"id": 1,
				"event": map[string]any{
					"type":    "dumper_finished",
					"action":  "resources",
					"seconds": 1,
				},
			},
		})
		_ = writeIPCFrame(connection, reply)
	}()

	if err := sendDumperCommand("resources", 2*time.Second); err != nil {
		t.Fatal(err)
	}

	select {
	case payload := <-received:
		var frame map[string]any
		if err := json.Unmarshal(payload, &frame); err != nil {
			t.Fatal(err)
		}
		command := frame["Command"].(map[string]any)
		action := command["command"].(map[string]any)
		if action["type"] != "run_dumper" || action["action"] != "resources" {
			t.Fatalf("Dumper IPC command = %v", action)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for Dumper IPC command")
	}
}

func TestIPCFrameRoundTrip(t *testing.T) {
	var buffer bytes.Buffer
	payload := []byte(`{"Command":{"id":1}}`)
	if err := writeIPCFrame(&buffer, payload); err != nil {
		t.Fatal(err)
	}
	got, err := readIPCFrame(&buffer)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, payload) {
		t.Fatalf("readIPCFrame() = %q, want %q", got, payload)
	}
}

func TestRunResourcesDumperAgainstConfiguredGame(t *testing.T) {
	if os.Getenv("HKRPG_REAL_RESOURCE_TEST") == "" {
		t.Skip("set HKRPG_REAL_RESOURCE_TEST=1 to launch the configured game and dump Resources")
	}

	gameDir := os.Getenv("HKRPG_REAL_GAME_DIR")
	if gameDir == "" {
		gameDir = `D:\Horoyoisan\PS\StarRail`
	}
	outputDir := t.TempDir()
	service := &HkrpgService{}
	if _, err := service.launchResourcesDumper(HkrpgActionRequest{
		GameDir: gameDir,
	}); err != nil {
		t.Fatal(err)
	}
	t.Log("enter the game world, then wait for the Resources dump")
	time.Sleep(30 * time.Second)
	result, err := service.dumpResources(HkrpgActionRequest{
		GameDir:   gameDir,
		OutputDir: outputDir,
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(outputDir, "Resources")); err != nil {
		t.Fatal(err)
	}
	if result == "" {
		t.Fatal("runResourcesDumper() returned an empty result")
	}
}

func TestLaunchResourcesDumperAgainstConfiguredGame(t *testing.T) {
	if os.Getenv("HKRPG_REAL_RESOURCE_LAUNCH_TEST") == "" {
		t.Skip("set HKRPG_REAL_RESOURCE_LAUNCH_TEST=1 to launch the configured game with Dumper")
	}
	gameDir := os.Getenv("HKRPG_REAL_GAME_DIR")
	if gameDir == "" {
		gameDir = `D:\Horoyoisan\PS\StarRail`
	}
	service := &HkrpgService{}
	result, err := service.launchResourcesDumper(HkrpgActionRequest{GameDir: gameDir})
	if err != nil {
		t.Fatal(err)
	}
	if result == "" {
		t.Fatal("launchResourcesDumper() returned an empty result")
	}
}
