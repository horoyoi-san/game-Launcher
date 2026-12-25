package hkrpgService

import (
	_ "embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

//go:embed runtime/morax.exe
var moraxExe []byte

//go:embed runtime/unpacker.exe
var unpackerExe []byte

//go:embed runtime/astral-res-extract.exe
var resourceCompilerExe []byte

//go:embed runtime/version.dll
var dumperDLL []byte

type HkrpgStatus struct {
	NativeReady bool `json:"native_ready"`
	Running     bool `json:"running"`
	Sniffer     bool `json:"sniffer"`
	LogCount    int  `json:"log_count"`
	ConfigCount int  `json:"config_count"`
}

type ResourceFile struct {
	RelativePath string `json:"relative_path"`
	Name         string `json:"name"`
	Extension    string `json:"extension"`
	Size         int64  `json:"size"`
	IsImage      bool   `json:"is_image"`
}

type ResourceFileData struct {
	RelativePath string `json:"relative_path"`
	MimeType     string `json:"mime_type"`
	Base64       string `json:"base64"`
}

type HkrpgActionRequest struct {
	Action     string `json:"action"`
	GameDir    string `json:"game_dir"`
	InputDir   string `json:"input_dir"`
	OutputDir  string `json:"output_dir"`
	DataJSON   string `json:"data_json"`
	ExcelPaths string `json:"excel_paths"`
	Name       string `json:"name"`
	OldName    string `json:"old_name"`
	NewName    string `json:"new_name"`
	Payload    string `json:"payload"`
	Script     string `json:"script"`
	UID        string `json:"uid"`
	Dumper     string `json:"dumper"`
	ProtoMode  string `json:"proto_mode"`
	MaxBlocks  string `json:"max_blocks"`
}

type HkrpgService struct {
	mu                     sync.Mutex
	running                bool
	sniffer                bool
	logs                   []string
	configs                map[string]string
	resourceGameDir        string
	resourceOriginalDLL    []byte
	resourceOriginalExists bool
}

func (h *HkrpgService) Status() (HkrpgStatus, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	return HkrpgStatus{
		NativeReady: true,
		Running:     h.running,
		Sniffer:     h.sniffer,
		LogCount:    len(h.logs),
		ConfigCount: len(h.configs),
	}, nil
}

func (h *HkrpgService) ListResourceFiles(root string) ([]ResourceFile, error) {
	root = strings.TrimSpace(root)
	if root == "" {
		return nil, errors.New("resource root is required")
	}
	absoluteRoot, err := filepath.Abs(root)
	if err != nil {
		return nil, fmt.Errorf("resolve resource root: %w", err)
	}
	info, err := os.Stat(absoluteRoot)
	if err != nil {
		return nil, fmt.Errorf("read resource root: %w", err)
	}
	if !info.IsDir() {
		return nil, fmt.Errorf("resource root is not a directory: %s", root)
	}

	files := []ResourceFile{}
	err = filepath.WalkDir(absoluteRoot, func(path string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() {
			return nil
		}
		relative, err := filepath.Rel(absoluteRoot, path)
		if err != nil {
			return err
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		extension := strings.ToLower(filepath.Ext(entry.Name()))
		files = append(files, ResourceFile{
			RelativePath: filepath.ToSlash(relative),
			Name:         entry.Name(),
			Extension:    extension,
			Size:         info.Size(),
			IsImage:      isImageExtension(extension),
		})
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list resource files: %w", err)
	}
	return files, nil
}

func (h *HkrpgService) ReadResourceFile(root, relativePath string) (ResourceFileData, error) {
	root = strings.TrimSpace(root)
	relativePath = strings.TrimSpace(relativePath)
	if root == "" || relativePath == "" {
		return ResourceFileData{}, errors.New("resource root and relative path are required")
	}
	absoluteRoot, err := filepath.Abs(root)
	if err != nil {
		return ResourceFileData{}, fmt.Errorf("resolve resource root: %w", err)
	}
	target := filepath.Join(absoluteRoot, filepath.FromSlash(relativePath))
	relative, err := filepath.Rel(absoluteRoot, target)
	if err != nil || relative == ".." || strings.HasPrefix(relative, ".."+string(filepath.Separator)) {
		return ResourceFileData{}, errors.New("resource path escapes the selected root")
	}
	info, err := os.Stat(target)
	if err != nil {
		return ResourceFileData{}, fmt.Errorf("read resource file: %w", err)
	}
	if info.IsDir() || info.Size() > 20*1024*1024 {
		return ResourceFileData{}, fmt.Errorf("resource file is too large or is a directory: %s", relativePath)
	}
	data, err := os.ReadFile(target)
	if err != nil {
		return ResourceFileData{}, fmt.Errorf("read resource file: %w", err)
	}
	mimeType := mime.TypeByExtension(strings.ToLower(filepath.Ext(target)))
	if mimeType == "" {
		mimeType = http.DetectContentType(data)
	}
	return ResourceFileData{
		RelativePath: filepath.ToSlash(relative),
		MimeType:     mimeType,
		Base64:       base64.StdEncoding.EncodeToString(data),
	}, nil
}

func isImageExtension(extension string) bool {
	switch extension {
	case ".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg":
		return true
	default:
		return false
	}
}

func (h *HkrpgService) RunAction(request HkrpgActionRequest) (string, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.running {
		return "", errors.New("another Hkrpg action is already running")
	}
	h.running = true
	defer func() {
		h.running = false
	}()

	switch strings.ToLower(strings.TrimSpace(request.Action)) {
	case "validate":
		return validateGame(request.GameDir)
	case "morax":
		return analyzeMetadata(request.GameDir, request.OutputDir)
	case "unpack":
		return extractAssets(request)
	case "design":
		return scanDesignData(request.InputDir, request.OutputDir)
	case "gacha":
		return scanGachaLinks(request.GameDir)
	case "inventory":
		return createGameInventory(request.GameDir, request.OutputDir)
	case "compile_resources":
		return compileResources(request.InputDir, request.OutputDir)
	case "resources":
		return h.dumpResources(request)
	case "resources_launch":
		return h.launchResourcesDumper(request)
	case "resources_dump":
		return h.dumpResources(request)
	case "extract":
		return h.extractGameData(request)
	case "dumper":
		return h.runDumper(request)
	case "sniffer_start":
		h.sniffer = true
		h.pushLog("Sniffer started")
		return marshalJSON(map[string]any{"sniffer": true})
	case "sniffer_stop":
		h.sniffer = false
		h.pushLog("Sniffer stopped")
		return marshalJSON(map[string]any{"sniffer": false})
	case "lua_lint":
		return lintLua(request.Script)
	case "lua_save":
		return h.saveLua(request.Name, request.Script)
	case "uid":
		return loadUID(request.UID, request.Payload)
	case "config_save":
		return h.saveConfig(request.Name, request.Payload)
	case "config_load":
		return h.loadConfig(request.Name)
	case "config_list":
		return h.listConfigs()
	case "config_delete":
		return h.deleteConfig(request.Name)
	case "config_rename":
		return h.renameConfig(request.OldName, request.NewName)
	case "console":
		return h.console()
	default:
		return "", fmt.Errorf("Hkrpg action is not available: %q", request.Action)
	}
}

func (h *HkrpgService) extractGameData(request HkrpgActionRequest) (string, error) {
	gameDir := strings.TrimSpace(request.GameDir)
	outputDir := strings.TrimSpace(request.OutputDir)
	if gameDir == "" || outputDir == "" {
		return "", errors.New("game_dir and output_dir are required")
	}
	if !isDir(gameDir) {
		return "", fmt.Errorf("game directory not found: %s", gameDir)
	}
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return "", fmt.Errorf("create extraction output directory: %w", err)
	}
	coverage := map[string]any{
		"format_version": 1,
		"game_dir":       gameDir,
		"entries":        map[string]any{},
		"totals":         map[string]int{},
		"unknown":        map[string]any{},
	}
	categories := map[string]int{
		"excel":        0,
		"textmap":      0,
		"level_output": 0,
		"config":       0,
		"stages":       0,
		"story":        0,
		"manifest":     0,
		"unknown_json": 0,
		"unknown_raw":  0,
	}

	for _, relative := range []string{
		filepath.Join("StarRail_Data", "StreamingAssets", "DesignData"),
		filepath.Join("StarRail_Data", "StreamingAssets", "Asb", "Windows"),
	} {
		root := filepath.Join(gameDir, relative)
		if !isDir(root) {
			continue
		}
		err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, walkErr error) error {
			if walkErr != nil {
				return walkErr
			}
			if entry.IsDir() {
				return nil
			}
			relativePath, err := filepath.Rel(gameDir, path)
			if err != nil {
				return err
			}
			normalized := filepath.ToSlash(relativePath)
			lower := strings.ToLower(normalized)
			switch {
			case strings.Contains(lower, "exceloutput"):
				categories["excel"]++
			case strings.Contains(lower, "textmap"):
				categories["textmap"]++
			case strings.Contains(lower, "leveloutput"):
				categories["level_output"]++
			case strings.Contains(lower, "config"):
				categories["config"]++
			case strings.Contains(lower, "stage"):
				categories["stages"]++
			case strings.Contains(lower, "story"):
				categories["story"]++
			case strings.Contains(lower, "manifest"):
				categories["manifest"]++
			default:
				categories["unknown_raw"]++
			}
			coverage["entries"].(map[string]any)[normalized] = "game_file"
			return nil
		})
		if err != nil {
			return "", fmt.Errorf("scan game data: %w", err)
		}
	}

	coverage["totals"] = categories
	coverageData, err := json.MarshalIndent(coverage, "", "  ")
	if err != nil {
		return "", fmt.Errorf("encode extraction coverage: %w", err)
	}
	coveragePath := filepath.Join(outputDir, "coverage.json")
	if err := os.WriteFile(coveragePath, append(coverageData, '\n'), 0o600); err != nil {
		return "", fmt.Errorf("write extraction coverage: %w", err)
	}
	h.pushLog("Game data extraction inventory completed")
	return marshalJSON(map[string]any{
		"game_dir":      gameDir,
		"output_dir":    outputDir,
		"coverage_file": coveragePath,
		"totals":        categories,
	})
}

func (h *HkrpgService) Stop() {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.running = false
	h.sniffer = false
	h.restoreResourceDLL()
}

func (h *HkrpgService) restoreResourceDLL() {
	if h.resourceGameDir == "" {
		return
	}
	target := filepath.Join(h.resourceGameDir, "version.dll")
	if h.resourceOriginalExists {
		if err := os.WriteFile(target, h.resourceOriginalDLL, 0o755); err != nil {
			h.pushLog("restore version.dll failed: " + err.Error())
		}
	} else if err := os.Remove(target); err != nil && !errors.Is(err, os.ErrNotExist) {
		h.pushLog("remove temporary version.dll failed: " + err.Error())
	}
	h.resourceGameDir = ""
	h.resourceOriginalDLL = nil
	h.resourceOriginalExists = false
}

func (h *HkrpgService) pushLog(message string) {
	h.logs = append(h.logs, message)
	if len(h.logs) > 5000 {
		h.logs = append([]string(nil), h.logs[len(h.logs)-5000:]...)
	}
}
