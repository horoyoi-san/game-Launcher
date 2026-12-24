package fsService

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestNAPConfigFilesReadAndWriteInsideGameFolder(t *testing.T) {
	gameDir := t.TempDir()
	offsetsPath := filepath.Join(gameDir, "offsets.zon")
	if err := os.WriteFile(offsetsPath, []byte("old offsets"), 0600); err != nil {
		t.Fatal(err)
	}

	service := &FSService{}
	content, err := service.ReadOffsetsFile(gameDir)
	if err != nil {
		t.Fatalf("ReadOffsetsFile() error = %v", err)
	}
	if content != "old offsets" {
		t.Fatalf("ReadOffsetsFile() = %q, want old offsets", content)
	}
	if err := service.WriteOffsetsFile(gameDir, "new offsets"); err != nil {
		t.Fatalf("WriteOffsetsFile() error = %v", err)
	}
	savedOffsets, err := os.ReadFile(offsetsPath)
	if err != nil {
		t.Fatal(err)
	}
	if string(savedOffsets) != "new offsets" {
		t.Fatalf("saved offsets = %q, want new offsets", savedOffsets)
	}

	if err := service.WriteCustomConfigFile(gameDir, "uid_custom.txt", "UID=123"); err != nil {
		t.Fatalf("WriteCustomConfigFile() error = %v", err)
	}
	content, err = service.ReadCustomConfigFile(gameDir, "uid_custom.txt")
	if err != nil {
		t.Fatalf("ReadCustomConfigFile() error = %v", err)
	}
	if string(content) != "UID=123" {
		t.Fatalf("ReadCustomConfigFile() = %q, want UID=123", content)
	}

	found, err := service.GetExistingConfigFiles(gameDir, []string{"uid_custom.txt", "message.txt"})
	if err != nil {
		t.Fatalf("GetExistingConfigFiles() error = %v", err)
	}
	if !reflect.DeepEqual(found, []string{"uid_custom.txt"}) {
		t.Fatalf("GetExistingConfigFiles() = %v, want [uid_custom.txt]", found)
	}
}

func TestNAPConfigFilesRejectPathsOutsideGameFolder(t *testing.T) {
	gameDir := t.TempDir()
	outsideDir := t.TempDir()
	outsideFile := filepath.Join(outsideDir, "secret.txt")
	if err := os.WriteFile(outsideFile, []byte("unchanged"), 0600); err != nil {
		t.Fatal(err)
	}

	service := &FSService{}
	if _, err := service.ReadCustomConfigFile(gameDir, outsideFile); err == nil {
		t.Fatal("ReadCustomConfigFile() accepted a file outside the game folder")
	}
	if err := service.WriteCustomConfigFile(gameDir, "..\\secret.txt", "changed"); err == nil {
		t.Fatal("WriteCustomConfigFile() accepted a path traversal")
	}
	content, err := os.ReadFile(outsideFile)
	if err != nil {
		t.Fatal(err)
	}
	if string(content) != "unchanged" {
		t.Fatalf("outside file changed to %q", content)
	}
}

func TestReadCustomConfigFileReturnsEmptyForNewFiles(t *testing.T) {
	service := &FSService{}
	content, err := service.ReadCustomConfigFile(t.TempDir(), "uid_custom.txt")
	if err != nil {
		t.Fatalf("ReadCustomConfigFile() error = %v", err)
	}
	if content != "" {
		t.Fatalf("ReadCustomConfigFile() = %q, want empty", content)
	}
}

func TestNormalizeNAPOffsetFilename(t *testing.T) {
	tests := map[string]string{
		"3.5.3":              "CNBetaWin3.5.3.zon",
		"CNBetaWin3.5.3":     "CNBetaWin3.5.3.zon",
		"CNBetaWin3.5.3.zon": "CNBetaWin3.5.3.zon",
		"CNPRODWin3.4.0":     "CNPRODWin3.4.0.zon",
	}
	for input, want := range tests {
		got, err := normalizeNAPOffsetFilename(input)
		if err != nil {
			t.Fatalf("normalizeNAPOffsetFilename(%q) error = %v", input, err)
		}
		if got != want {
			t.Fatalf("normalizeNAPOffsetFilename(%q) = %q, want %q", input, got, want)
		}
	}

	if _, err := normalizeNAPOffsetFilename("../3.5.3"); err == nil {
		t.Fatal("normalizeNAPOffsetFilename() accepted an unsafe version")
	}
}
