package fsService

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"

	"SilverWolf999-launcher/pkg/constant"
)

type HKRPGUIDCustomConfig struct {
	BetaText    string `json:"beta_text"`
	VersionText string `json:"version_text"`
}

func defaultHKRPGUIDCustomConfig() HKRPGUIDCustomConfig {
	return HKRPGUIDCustomConfig{
		BetaText:    `<color=#0bffe0>Horoyoi-san</color> | <color=#0b3cff>Aeon</color> ★ <color=#ff0000>Aha</color>`,
		VersionText: `Current beta version: <color=#FF0000>Ho</color><color=#FF7F00>nk</color><color=#FFFF00>ai</color> <color=#00FF00>St</color><color=#0000FF>ar</color> <color=#4B0082>Rail</color>`,
	}
}

func hkrpgUIDCustomPath() string {
	return filepath.Join(constant.ServerStorageUrl, "UID_Custom.json")
}

func (f *FSService) ReadHKRPGUIDCustom() (HKRPGUIDCustomConfig, error) {
	path := hkrpgUIDCustomPath()
	data, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		config := defaultHKRPGUIDCustomConfig()
		if err := writeHKRPGUIDCustom(path, config); err != nil {
			return HKRPGUIDCustomConfig{}, err
		}
		return config, nil
	}
	if err != nil {
		return HKRPGUIDCustomConfig{}, fmt.Errorf("read %s: %w", path, err)
	}
	config := defaultHKRPGUIDCustomConfig()
	if err := json.Unmarshal(data, &config); err != nil {
		return HKRPGUIDCustomConfig{}, fmt.Errorf("parse %s: %w", path, err)
	}
	return config, nil
}

func (f *FSService) SaveHKRPGUIDCustom(config HKRPGUIDCustomConfig) error {
	return writeHKRPGUIDCustom(hkrpgUIDCustomPath(), config)
}

func writeHKRPGUIDCustom(path string, config HKRPGUIDCustomConfig) error {
	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		return fmt.Errorf("create server directory: %w", err)
	}
	data, err := json.MarshalIndent(config, "", "  ")
	if err != nil {
		return fmt.Errorf("serialize UID custom settings: %w", err)
	}
	if err := os.WriteFile(path, append(data, '\n'), 0644); err != nil {
		return fmt.Errorf("write %s: %w", path, err)
	}
	return nil
}
