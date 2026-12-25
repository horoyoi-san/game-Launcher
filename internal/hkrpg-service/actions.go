package hkrpgService

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

type fileSummary struct {
	Path   string `json:"path"`
	Size   int64  `json:"size"`
	SHA256 string `json:"sha256"`
}

type metadataSummary struct {
	GameDir     string        `json:"game_dir"`
	Files       []fileSummary `json:"files"`
	SummaryFile string        `json:"summary_file"`
}

func validateGame(gameDir string) (string, error) {
	gameDir = strings.TrimSpace(gameDir)
	if gameDir == "" {
		return "", errors.New("game_dir is required")
	}
	info, err := os.Stat(gameDir)
	if err != nil {
		return "", fmt.Errorf("check game directory: %w", err)
	}
	if !info.IsDir() {
		return "", fmt.Errorf("game_dir is not a directory: %s", gameDir)
	}
	assembly := filepath.Join(gameDir, "GameAssembly.dll")
	metadataDir := filepath.Join(gameDir, "StarRail_Data", "il2cpp_data", "Metadata")
	globalMetadata := filepath.Join(metadataDir, "global-metadata.dat")
	startupMetadata := filepath.Join(metadataDir, "startup-metadata.dat")
	asbDir := filepath.Join(gameDir, "StarRail_Data", "StreamingAssets", "Asb", "Windows")

	result := map[string]any{
		"valid":                isFile(assembly) || isFile(globalMetadata) || isDir(asbDir),
		"game_dir":             gameDir,
		"has_game_assembly":    isFile(assembly),
		"has_global_metadata":  isFile(globalMetadata),
		"has_startup_metadata": isFile(startupMetadata),
		"has_asset_blocks":     isDir(asbDir),
	}
	if result["valid"] != true {
		return "", fmt.Errorf("invalid game directory: %s", gameDir)
	}
	return marshalJSON(result)
}

func analyzeMetadata(gameDir, outputDir string) (string, error) {
	gameDir = strings.TrimSpace(gameDir)
	outputDir = strings.TrimSpace(outputDir)
	if gameDir == "" || outputDir == "" {
		return "", errors.New("game_dir and output_dir are required")
	}
	paths := []string{
		filepath.Join(gameDir, "GameAssembly.dll"),
		filepath.Join(gameDir, "StarRail_Data", "il2cpp_data", "Metadata", "global-metadata.dat"),
		filepath.Join(gameDir, "StarRail_Data", "il2cpp_data", "Metadata", "startup-metadata.dat"),
	}
	summaries := make([]fileSummary, 0, len(paths))
	for _, path := range paths {
		summary, err := summarizeFile(path)
		if err != nil {
			return "", err
		}
		summaries = append(summaries, summary)
	}
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return "", fmt.Errorf("create metadata output directory: %w", err)
	}
	summaryFile := filepath.Join(outputDir, "metadata-summary.json")
	summary := metadataSummary{GameDir: gameDir, Files: summaries, SummaryFile: summaryFile}
	data, err := json.MarshalIndent(summary, "", "  ")
	if err != nil {
		return "", fmt.Errorf("encode metadata summary: %w", err)
	}
	if err := os.WriteFile(summaryFile, append(data, '\n'), 0o600); err != nil {
		return "", fmt.Errorf("write metadata summary: %w", err)
	}
	return marshalJSON(summary)
}

func scanAssetBlocks(gameDir, outputDir string) (string, error) {
	gameDir = strings.TrimSpace(gameDir)
	outputDir = strings.TrimSpace(outputDir)
	if gameDir == "" || outputDir == "" {
		return "", errors.New("game_dir and output_dir are required")
	}
	inputDir := filepath.Join(gameDir, "StarRail_Data", "StreamingAssets", "Asb", "Windows")
	if !isDir(inputDir) {
		return "", fmt.Errorf("asset block directory not found: %s", inputDir)
	}
	files := []string{}
	err := filepath.WalkDir(inputDir, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() {
			return nil
		}
		if strings.EqualFold(filepath.Ext(path), ".block") {
			files = append(files, path)
		}
		return nil
	})
	if err != nil {
		return "", fmt.Errorf("scan asset blocks: %w", err)
	}
	return writeManifest(outputDir, "asset-block-manifest.json", map[string]any{
		"input_dir": inputDir,
		"total":     len(files),
		"files":     files,
	})
}

func extractAssets(request HkrpgActionRequest) (string, error) {
	gameDir := strings.TrimSpace(request.GameDir)
	outputDir := strings.TrimSpace(request.OutputDir)
	if gameDir == "" || outputDir == "" {
		return "", errors.New("game_dir and output_dir are required")
	}
	if !isDir(filepath.Join(gameDir, "StarRail_Data", "StreamingAssets", "Asb", "Windows")) {
		return "", fmt.Errorf("asset block directory not found under %s", gameDir)
	}
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return "", fmt.Errorf("create asset output directory: %w", err)
	}
	toolDir, err := os.MkdirTemp("", "hkrpg-unpacker-*")
	if err != nil {
		return "", fmt.Errorf("create unpacker directory: %w", err)
	}
	defer os.RemoveAll(toolDir)
	tool := filepath.Join(toolDir, "unpacker.exe")
	if err := os.WriteFile(tool, unpackerExe, 0o755); err != nil {
		return "", fmt.Errorf("extract unpacker: %w", err)
	}
	args := []string{"-g", gameDir, "-o", outputDir}
	if strings.TrimSpace(request.MaxBlocks) != "" {
		args = append(args, "--max-blocks", strings.TrimSpace(request.MaxBlocks))
	}
	command := exec.Command(tool, args...)
	command.Dir = toolDir
	output, err := command.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("run offline unpacker: %w: %s", err, strings.TrimSpace(string(output)))
	}
	return marshalJSON(map[string]any{
		"game_dir":   gameDir,
		"output_dir": outputDir,
		"completed":  true,
		"output":     strings.TrimSpace(string(output)),
	})
}

func createGameInventory(gameDir, outputDir string) (string, error) {
	gameDir = strings.TrimSpace(gameDir)
	outputDir = strings.TrimSpace(outputDir)
	if gameDir == "" || outputDir == "" {
		return "", errors.New("game_dir and output_dir are required")
	}
	if !isDir(gameDir) {
		return "", fmt.Errorf("game directory not found: %s", gameDir)
	}
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return "", fmt.Errorf("create inventory output directory: %w", err)
	}
	files := []fileSummary{}
	directories := []string{}
	err := filepath.WalkDir(gameDir, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() {
			directories = append(directories, path)
			return nil
		}
		if entry.Name() == "GameAssembly.dll" ||
			entry.Name() == "global-metadata.dat" ||
			entry.Name() == "startup-metadata.dat" ||
			entry.Name() == "StarRail.exe" ||
			entry.Name() == "UnityPlayer.dll" ||
			strings.EqualFold(filepath.Ext(path), ".block") ||
			strings.EqualFold(filepath.Ext(path), ".bytes") {
			summary, err := summarizeFile(path)
			if err != nil {
				return err
			}
			files = append(files, summary)
		}
		return nil
	})
	if err != nil {
		return "", fmt.Errorf("create game inventory: %w", err)
	}
	sort.Slice(files, func(i, j int) bool { return files[i].Path < files[j].Path })
	sort.Strings(directories)
	inventory := map[string]any{
		"game_dir":    gameDir,
		"files":       files,
		"file_total":  len(files),
		"directories": directories,
		"dir_total":   len(directories),
	}
	data, err := json.MarshalIndent(inventory, "", "  ")
	if err != nil {
		return "", fmt.Errorf("encode game inventory: %w", err)
	}
	path := filepath.Join(outputDir, "game-inventory.json")
	if err := os.WriteFile(path, append(data, '\n'), 0o600); err != nil {
		return "", fmt.Errorf("write game inventory: %w", err)
	}
	inventory["inventory_file"] = path
	return marshalJSON(inventory)
}

func compileResources(inputDir, outputDir string) (string, error) {
	inputDir = strings.TrimSpace(inputDir)
	outputDir = strings.TrimSpace(outputDir)
	if inputDir == "" || outputDir == "" {
		return "", errors.New("input_dir and output_dir are required")
	}
	if !isDir(inputDir) {
		return "", fmt.Errorf("dump directory not found: %s", inputDir)
	}
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return "", fmt.Errorf("create resource output directory: %w", err)
	}
	toolDir, err := os.MkdirTemp("", "hkrpg-resources-*")
	if err != nil {
		return "", fmt.Errorf("create resource compiler directory: %w", err)
	}
	defer os.RemoveAll(toolDir)
	tool := filepath.Join(toolDir, "astral-res-extract.exe")
	if err := os.WriteFile(tool, resourceCompilerExe, 0o755); err != nil {
		return "", fmt.Errorf("extract resource compiler: %w", err)
	}
	command := exec.Command(tool, "--which", "all", "--dump", inputDir, "--out-dir", outputDir)
	command.Dir = toolDir
	output, err := command.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("run offline resource compiler: %w: %s", err, strings.TrimSpace(string(output)))
	}
	return marshalJSON(map[string]any{
		"input_dir":  inputDir,
		"output_dir": outputDir,
		"completed":  true,
		"output":     strings.TrimSpace(string(output)),
	})
}

func scanDesignData(inputDir, outputDir string) (string, error) {
	inputDir = strings.TrimSpace(inputDir)
	outputDir = strings.TrimSpace(outputDir)
	if inputDir == "" || outputDir == "" {
		return "", errors.New("input_dir and output_dir are required")
	}
	if !isDir(inputDir) {
		return "", fmt.Errorf("DesignData directory not found: %s", inputDir)
	}
	files := []string{}
	err := filepath.WalkDir(inputDir, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if !entry.IsDir() && strings.EqualFold(filepath.Ext(path), ".bytes") {
			files = append(files, path)
		}
		return nil
	})
	if err != nil {
		return "", fmt.Errorf("scan DesignData: %w", err)
	}
	return writeManifest(outputDir, "design-data-manifest.json", map[string]any{
		"input_dir": inputDir,
		"total":     len(files),
		"files":     files,
	})
}

var httpURLPattern = regexp.MustCompile(`https?://[^\s"'<>]+`)

func scanGachaLinks(gameDir string) (string, error) {
	gameDir = strings.TrimSpace(gameDir)
	if gameDir == "" {
		return "", errors.New("game_dir is required")
	}
	return scanGachaLinksNative(gameDir)
}

func (h *HkrpgService) runDumper(request HkrpgActionRequest) (string, error) {
	action := strings.ToLower(strings.TrimSpace(request.Dumper))
	allowed := map[string]bool{
		"proto": true, "csharp": true, "parser_data": true,
		"script": true, "script_v2": true, "resources": true,
	}
	if !allowed[action] {
		return "", fmt.Errorf("Dumper action is not available: %q", request.Dumper)
	}
	if request.GameDir == "" {
		return "", errors.New("game_dir is required")
	}
	if !isDir(request.GameDir) {
		return "", fmt.Errorf("game directory not found: %s", request.GameDir)
	}
	mode := strings.ToLower(strings.TrimSpace(request.ProtoMode))
	if action == "proto" {
		if mode != "" {
			if !map[string]bool{
				"class_field_number": true,
				"merge_from":         true,
				"write_to":           true,
				"asm":                true,
			}[mode] {
				return "", fmt.Errorf("Proto dump mode is not available: %q", request.ProtoMode)
			}
		}
		return h.runProtoDumper(request, mode)
	}
	if action == "resources" {
		return h.dumpResources(request)
	}

	outputDir := strings.TrimSpace(request.OutputDir)
	if outputDir == "" {
		outputDir = filepath.Join(request.GameDir, "Dump_Output")
	}
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return "", fmt.Errorf("create Dumper output directory: %w", err)
	}
	payload := map[string]any{
		"action":     action,
		"mode":       mode,
		"game_dir":   request.GameDir,
		"output_dir": outputDir,
		"files": []string{
			filepath.Join(request.GameDir, "GameAssembly.dll"),
			filepath.Join(request.GameDir, "StarRail_Data", "il2cpp_data", "Metadata", "global-metadata.dat"),
		},
	}
	data, err := json.MarshalIndent(payload, "", "  ")
	if err != nil {
		return "", fmt.Errorf("encode Dumper request: %w", err)
	}
	path := filepath.Join(outputDir, "dumper-"+action+".json")
	if err := os.WriteFile(path, append(data, '\n'), 0o600); err != nil {
		return "", fmt.Errorf("write Dumper request: %w", err)
	}
	h.pushLog("Dumper request created: " + action)
	return marshalJSON(map[string]any{
		"action":       action,
		"mode":         mode,
		"request_file": path,
	})
}

func (h *HkrpgService) launchResourcesDumper(request HkrpgActionRequest) (string, error) {
	gameDir := strings.TrimSpace(request.GameDir)
	if gameDir == "" {
		return "", errors.New("game_dir is required")
	}
	gameExe := filepath.Join(gameDir, "StarRail.exe")
	for _, path := range []string{
		gameExe,
		filepath.Join(gameDir, "GameAssembly.dll"),
		filepath.Join(gameDir, "StarRail_Data", "il2cpp_data", "Metadata", "global-metadata.dat"),
	} {
		if !isFile(path) {
			return "", fmt.Errorf("required game file not found: %s", path)
		}
	}

	targetDLL := filepath.Join(gameDir, "version.dll")
	originalDLL, originalErr := os.ReadFile(targetDLL)
	if originalErr != nil && !errors.Is(originalErr, os.ErrNotExist) {
		return "", fmt.Errorf("read existing version.dll: %w", originalErr)
	}
	if err := os.WriteFile(targetDLL, dumperDLL, 0o755); err != nil {
		return "", fmt.Errorf("install Resources Dumper version.dll: %w", err)
	}
	h.resourceGameDir = gameDir
	h.resourceOriginalDLL = originalDLL
	h.resourceOriginalExists = originalErr == nil

	if err := startElevatedGame(gameExe, gameDir); err != nil {
		h.restoreResourceDLL()
		return "", err
	}
	h.pushLog("Resources Dumper launched; enter the game before dumping")
	return marshalJSON(map[string]any{
		"action":    "resources_launch",
		"game_dir":  gameDir,
		"launched":  true,
		"next_step": "enter the game world, then run resources_dump",
	})
}

func (h *HkrpgService) dumpResources(request HkrpgActionRequest) (string, error) {
	gameDir := strings.TrimSpace(request.GameDir)
	outputDir := strings.TrimSpace(request.OutputDir)
	if gameDir == "" || outputDir == "" {
		return "", errors.New("game_dir and output_dir are required")
	}
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return "", fmt.Errorf("create Resources output directory: %w", err)
	}
	defer h.restoreResourceDLL()
	if err := sendDumperCommand("resources", 10*time.Minute); err != nil {
		return "", err
	}

	sourceDir := filepath.Join(gameDir, "DUMP", "Resources")
	if !isDir(sourceDir) {
		return "", fmt.Errorf("Resources Dumper did not create %s", sourceDir)
	}
	resourceOutput := filepath.Join(outputDir, "Resources")
	if err := copyTree(sourceDir, resourceOutput); err != nil {
		return "", fmt.Errorf("copy Resources output: %w", err)
	}
	h.pushLog("Resources dump completed")
	return marshalJSON(map[string]any{
		"action":     "resources_dump",
		"game_dir":   gameDir,
		"output_dir": outputDir,
		"resources":  resourceOutput,
		"completed":  true,
	})
}

func startElevatedGame(gameExe, workingDir string) error {
	escape := func(value string) string {
		return strings.ReplaceAll(value, "'", "''")
	}
	script := fmt.Sprintf(
		"$p=Start-Process -FilePath '%s' -WorkingDirectory '%s' -Verb RunAs -PassThru; Write-Output $p.Id",
		escape(gameExe),
		escape(workingDir),
	)
	output, err := exec.Command("powershell.exe", "-NoProfile", "-Command", script).CombinedOutput()
	if err != nil {
		return fmt.Errorf("start elevated StarRail.exe: %w: %s", err, strings.TrimSpace(string(output)))
	}
	if strings.TrimSpace(string(output)) == "" {
		return errors.New("StarRail.exe did not return a process ID")
	}
	return nil
}

func sendDumperCommand(action string, timeout time.Duration) error {
	deadline := time.Now().Add(timeout)
	var connection net.Conn
	var err error
	for time.Now().Before(deadline) {
		connection, err = net.DialTimeout("tcp", "127.0.0.1:42857", 500*time.Millisecond)
		if err == nil {
			break
		}
		time.Sleep(250 * time.Millisecond)
	}
	if err != nil {
		return fmt.Errorf("connect to Hkrpg Dumper IPC: %w", err)
	}
	defer connection.Close()
	_ = connection.SetDeadline(deadline)

	command := map[string]any{
		"Command": map[string]any{
			"id": 1,
			"command": map[string]any{
				"type":   "run_dumper",
				"action": action,
			},
		},
	}
	payload, err := json.Marshal(command)
	if err != nil {
		return fmt.Errorf("encode Dumper IPC command: %w", err)
	}
	if err := writeIPCFrame(connection, payload); err != nil {
		return fmt.Errorf("send Dumper IPC command: %w", err)
	}
	reply, err := readIPCFrame(connection)
	if err != nil {
		return fmt.Errorf("read Dumper IPC reply: %w", err)
	}
	if bytes.Contains(reply, []byte("dumper_failed")) {
		return fmt.Errorf("Dumper failed: %s", strings.TrimSpace(string(reply)))
	}
	if !bytes.Contains(reply, []byte("dumper_finished")) {
		return fmt.Errorf("unexpected Dumper IPC reply: %s", strings.TrimSpace(string(reply)))
	}
	return nil
}

func writeIPCFrame(writer io.Writer, payload []byte) error {
	var length [4]byte
	length[0] = byte(len(payload))
	length[1] = byte(len(payload) >> 8)
	length[2] = byte(len(payload) >> 16)
	length[3] = byte(len(payload) >> 24)
	if _, err := writer.Write(length[:]); err != nil {
		return err
	}
	_, err := writer.Write(payload)
	return err
}

func readIPCFrame(reader io.Reader) ([]byte, error) {
	var length [4]byte
	if _, err := io.ReadFull(reader, length[:]); err != nil {
		return nil, err
	}
	size := int(length[0]) | int(length[1])<<8 | int(length[2])<<16 | int(length[3])<<24
	if size < 0 || size > 16*1024*1024 {
		return nil, fmt.Errorf("invalid IPC frame length: %d", size)
	}
	payload := make([]byte, size)
	if _, err := io.ReadFull(reader, payload); err != nil {
		return nil, err
	}
	return payload, nil
}

func copyTree(sourceRoot, targetRoot string) error {
	return filepath.WalkDir(sourceRoot, func(source string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		relative, err := filepath.Rel(sourceRoot, source)
		if err != nil {
			return err
		}
		target := filepath.Join(targetRoot, relative)
		if entry.IsDir() {
			return os.MkdirAll(target, 0o755)
		}
		data, err := os.ReadFile(source)
		if err != nil {
			return err
		}
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return err
		}
		return os.WriteFile(target, data, 0o600)
	})
}

func (h *HkrpgService) runProtoDumper(request HkrpgActionRequest, mode string) (string, error) {
	gameAssembly := filepath.Join(request.GameDir, "GameAssembly.dll")
	if !isFile(gameAssembly) {
		return "", fmt.Errorf("GameAssembly.dll not found: %s", gameAssembly)
	}
	if mode == "" {
		mode = "write_to"
	}
	outputDir := strings.TrimSpace(request.OutputDir)
	if outputDir == "" {
		outputDir = filepath.Join(request.GameDir, "Dump_Output")
	}
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return "", fmt.Errorf("create Proto output directory: %w", err)
	}

	engineDir, err := os.MkdirTemp("", "hkrpg-morax-*")
	if err != nil {
		return "", fmt.Errorf("create offline Morax directory: %w", err)
	}
	defer os.RemoveAll(engineDir)
	engine := filepath.Join(engineDir, "morax.exe")
	if err := os.WriteFile(engine, moraxExe, 0o755); err != nil {
		return "", fmt.Errorf("extract offline Morax engine: %w", err)
	}
	command := exec.Command(engine, "proto", "-g", request.GameDir, "-o", outputDir)
	command.Dir = engineDir
	output, err := command.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("run offline Morax Proto: %w: %s", err, strings.TrimSpace(string(output)))
	}
	for _, name := range []string{"StarRail.proto", "packetIds.json"} {
		path := filepath.Join(outputDir, name)
		if info, err := os.Stat(path); err != nil || info.Size() == 0 {
			return "", fmt.Errorf("offline Morax did not create %s: %w", name, err)
		}
	}
	h.pushLog("Offline Proto dump completed")
	return marshalJSON(map[string]any{
		"action":     "proto",
		"mode":       mode,
		"proto_file": filepath.Join(outputDir, "StarRail.proto"),
		"packet_ids": filepath.Join(outputDir, "packetIds.json"),
		"game_dir":   request.GameDir,
		"output_dir": outputDir,
	})
}

func lintLua(script string) (string, error) {
	if strings.TrimSpace(script) == "" {
		return "", errors.New("script is required")
	}
	var issues []string
	pairs := map[rune]rune{')': '(', ']': '[', '}': '{'}
	stack := []rune{}
	for index, char := range script {
		switch char {
		case '(', '[', '{':
			stack = append(stack, char)
		case ')', ']', '}':
			if len(stack) == 0 || stack[len(stack)-1] != pairs[char] {
				issues = append(issues, fmt.Sprintf("unmatched %q at character %d", char, index))
			} else {
				stack = stack[:len(stack)-1]
			}
		}
	}
	for _, char := range stack {
		issues = append(issues, fmt.Sprintf("unclosed %q", char))
	}
	return marshalJSON(map[string]any{
		"valid":  len(issues) == 0,
		"issues": issues,
	})
}

func (h *HkrpgService) saveLua(name, script string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" || strings.ContainsAny(name, `/\:*?"<>|`) {
		return "", errors.New("invalid Lua script name")
	}
	if strings.TrimSpace(script) == "" {
		return "", errors.New("script is required")
	}
	if h.configs == nil {
		h.configs = map[string]string{}
	}
	h.configs["lua:"+name] = script
	h.pushLog("Lua script saved: " + name)
	return marshalJSON(map[string]any{"name": name, "saved": true})
}

func loadUID(uid, payload string) (string, error) {
	uid = strings.TrimSpace(uid)
	if uid == "" {
		return "", errors.New("uid is required")
	}
	number, err := strconv.ParseUint(uid, 10, 64)
	if err != nil {
		return "", errors.New("uid must be numeric")
	}
	result := map[string]any{"uid": number, "loaded": false}
	if strings.TrimSpace(payload) != "" {
		var decoded any
		if err := json.Unmarshal([]byte(payload), &decoded); err != nil {
			return "", fmt.Errorf("parse UID JSON: %w", err)
		}
		result["loaded"] = true
		result["payload"] = decoded
	}
	return marshalJSON(result)
}

func (h *HkrpgService) saveConfig(name, payload string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" || strings.ContainsAny(name, `/\:*?"<>|`) {
		return "", errors.New("invalid config name")
	}
	var decoded any
	if err := json.Unmarshal([]byte(payload), &decoded); err != nil {
		return "", fmt.Errorf("parse config JSON: %w", err)
	}
	if h.configs == nil {
		h.configs = map[string]string{}
	}
	h.configs["config:"+name] = payload
	h.pushLog("Config saved: " + name)
	return marshalJSON(map[string]any{"name": name, "saved": true})
}

func (h *HkrpgService) loadConfig(name string) (string, error) {
	name = strings.TrimSpace(name)
	payload, ok := h.configs["config:"+name]
	if !ok {
		return "", fmt.Errorf("config not found: %s", name)
	}
	var decoded any
	if err := json.Unmarshal([]byte(payload), &decoded); err != nil {
		return "", fmt.Errorf("parse config JSON: %w", err)
	}
	h.pushLog("Config loaded: " + name)
	return marshalJSON(map[string]any{"name": name, "payload": decoded})
}

func (h *HkrpgService) listConfigs() (string, error) {
	names := []string{}
	for key := range h.configs {
		if strings.HasPrefix(key, "config:") {
			names = append(names, strings.TrimPrefix(key, "config:"))
		}
	}
	sort.Strings(names)
	return marshalJSON(map[string]any{"configs": names, "total": len(names)})
}

func (h *HkrpgService) deleteConfig(name string) (string, error) {
	name = strings.TrimSpace(name)
	key := "config:" + name
	if _, ok := h.configs[key]; !ok {
		return "", fmt.Errorf("config not found: %s", name)
	}
	delete(h.configs, key)
	h.pushLog("Config deleted: " + name)
	return marshalJSON(map[string]any{"name": name, "deleted": true})
}

func (h *HkrpgService) renameConfig(oldName, newName string) (string, error) {
	oldName = strings.TrimSpace(oldName)
	newName = strings.TrimSpace(newName)
	if oldName == "" || newName == "" || strings.ContainsAny(newName, `/\:*?"<>|`) {
		return "", errors.New("invalid config name")
	}
	oldKey, newKey := "config:"+oldName, "config:"+newName
	payload, ok := h.configs[oldKey]
	if !ok {
		return "", fmt.Errorf("config not found: %s", oldName)
	}
	if _, exists := h.configs[newKey]; exists {
		return "", fmt.Errorf("config already exists: %s", newName)
	}
	delete(h.configs, oldKey)
	h.configs[newKey] = payload
	h.pushLog("Config renamed: " + oldName + " -> " + newName)
	return marshalJSON(map[string]any{"old_name": oldName, "new_name": newName, "renamed": true})
}

func (h *HkrpgService) console() (string, error) {
	return marshalJSON(map[string]any{
		"logs":  h.logs,
		"total": len(h.logs),
	})
}

func scanGachaLinksNative(gameDir string) (string, error) {
	cacheDir := filepath.Join(gameDir, "StarRail_Data", "webCaches")
	if !isDir(cacheDir) {
		return "", fmt.Errorf("webCaches directory not found: %s", cacheDir)
	}
	found := map[string]struct{}{}
	err := filepath.WalkDir(cacheDir, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() {
			return nil
		}
		info, err := entry.Info()
		if err != nil || info.Size() > 16*1024*1024 {
			return nil
		}
		data, err := os.ReadFile(path)
		if err != nil {
			return nil
		}
		for _, match := range httpURLPattern.FindAll(data, -1) {
			candidate := strings.TrimRight(string(match), ".,;)")
			parsed, err := url.Parse(candidate)
			if err == nil && parsed.Scheme != "" && parsed.Host != "" {
				found[candidate] = struct{}{}
			}
		}
		return nil
	})
	if err != nil {
		return "", fmt.Errorf("scan gacha cache: %w", err)
	}
	links := make([]string, 0, len(found))
	for link := range found {
		links = append(links, link)
	}
	return marshalJSON(map[string]any{
		"cache_dir": cacheDir,
		"total":     len(links),
		"links":     links,
	})
}

func summarizeFile(path string) (fileSummary, error) {
	file, err := os.Open(path)
	if err != nil {
		return fileSummary{}, fmt.Errorf("read required file %s: %w", path, err)
	}
	defer file.Close()
	hash := sha256.New()
	info, err := file.Stat()
	if err != nil {
		return fileSummary{}, fmt.Errorf("stat required file %s: %w", path, err)
	}
	if _, err := io.Copy(hash, file); err != nil {
		return fileSummary{}, fmt.Errorf("hash required file %s: %w", path, err)
	}
	return fileSummary{
		Path:   path,
		Size:   info.Size(),
		SHA256: hex.EncodeToString(hash.Sum(nil)),
	}, nil
}

func writeManifest(outputDir, name string, value any) (string, error) {
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return "", fmt.Errorf("create output directory: %w", err)
	}
	data, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return "", fmt.Errorf("encode manifest: %w", err)
	}
	path := filepath.Join(outputDir, name)
	if err := os.WriteFile(path, append(data, '\n'), 0o600); err != nil {
		return "", fmt.Errorf("write manifest: %w", err)
	}
	result := map[string]any{
		"manifest_file": path,
		"total":         value.(map[string]any)["total"],
	}
	return marshalJSON(result)
}

func marshalJSON(value any) (string, error) {
	data, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return "", fmt.Errorf("encode Hkrpg result: %w", err)
	}
	return string(data), nil
}

func isFile(path string) bool {
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}

func isDir(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}
