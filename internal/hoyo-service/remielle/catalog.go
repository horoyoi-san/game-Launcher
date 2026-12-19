package remielle

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"SilverWolf999-launcher/pkg/constant"
)

const (
	nanokaManifestURL = "https://static.nanoka.cc/manifest.json"
	nanokaDataBaseURL = "https://static.nanoka.cc/zzz"
)

type nanokaManifest struct {
	ZZZ struct {
		Latest string `json:"latest"`
	} `json:"zzz"`
}

type CatalogItem struct {
	ID              uint32   `json:"id"`
	Name            string   `json:"name"`
	ImageID         string   `json:"imageId"`
	ImagePath       string   `json:"imagePath"`
	Rank            uint32   `json:"rank"`
	Specialty       uint32   `json:"specialty,omitempty"`
	Element         uint32   `json:"element,omitempty"`
	TwoPieceEffect  string   `json:"twoPieceEffect,omitempty"`
	FourPieceEffect string   `json:"fourPieceEffect,omitempty"`
	PotentialIDs    []uint32 `json:"potentialIds,omitempty"`
	SkinIDs         []uint32 `json:"skinIds,omitempty"`
}

type HoyoCatalog struct {
	Characters    []CatalogItem `json:"characters"`
	Weapons       []CatalogItem `json:"weapons"`
	Disks         []CatalogItem `json:"disks"`
	SkinDataError string        `json:"skinDataError,omitempty"`
}

var avatarSkinEntryPattern = regexp.MustCompile(`\{\s*\.id\s*=\s*(\d+)\s*,\s*\.avatar_id\s*=\s*(\d+)\s*\}`)

type remoteIcon struct {
	Icon      string   `json:"icon"`
	Name      string   `json:"en"`
	Rank      uint32   `json:"rank"`
	Specialty uint32   `json:"type"`
	Element   uint32   `json:"element"`
	Potential []uint32 `json:"potential"`
}

type remoteEquipment struct {
	Icon string `json:"icon"`
	Name struct {
		Name  string `json:"name"`
		Desc2 string `json:"desc2"`
		Desc4 string `json:"desc4"`
	} `json:"en"`
}

type HoyoService struct {
	catalogMu      sync.Mutex
	cachedCatalog  HoyoCatalog
	catalogExpires time.Time
}

func (s *HoyoService) GetCatalog() (HoyoCatalog, string) {
	s.catalogMu.Lock()
	if time.Now().Before(s.catalogExpires) {
		catalog := s.cachedCatalog
		s.catalogMu.Unlock()
		return catalog, ""
	}
	s.catalogMu.Unlock()

	catalog, err := loadCatalog()
	if err != nil {
		return HoyoCatalog{}, err.Error()
	}
	if err := addAvatarSkins(&catalog, filepath.Join(constant.RemielleStorageDir, "assets", "filecfg", "AvatarSkinBaseTemplateTb.zon")); err != nil {
		catalog.SkinDataError = err.Error()
	}

	s.catalogMu.Lock()
	s.cachedCatalog = catalog
	s.catalogExpires = time.Now().Add(30 * time.Minute)
	s.catalogMu.Unlock()

	return catalog, ""
}

func addAvatarSkins(catalog *HoyoCatalog, templatePath string) error {
	data, err := os.ReadFile(templatePath)
	if err != nil {
		return fmt.Errorf("could not load Remielle skin data from %s: %w", templatePath, err)
	}

	skins, err := parseAvatarSkinIDs(data)
	if err != nil {
		return fmt.Errorf("could not parse Remielle skin data from %s: %w", templatePath, err)
	}
	for index := range catalog.Characters {
		catalog.Characters[index].SkinIDs = append([]uint32(nil), skins[catalog.Characters[index].ID]...)
	}
	return nil
}

func parseAvatarSkinIDs(data []byte) (map[uint32][]uint32, error) {
	matches := avatarSkinEntryPattern.FindAllSubmatch(data, -1)
	if len(matches) == 0 {
		return nil, fmt.Errorf("template contains no avatar skin entries")
	}

	skins := make(map[uint32][]uint32)
	seen := make(map[uint32]struct{}, len(matches))
	for _, match := range matches {
		skinID, err := strconv.ParseUint(string(match[1]), 10, 32)
		if err != nil || skinID == 0 {
			return nil, fmt.Errorf("template contains invalid skin ID %q", match[1])
		}
		avatarID, err := strconv.ParseUint(string(match[2]), 10, 32)
		if err != nil || avatarID == 0 {
			return nil, fmt.Errorf("template contains invalid avatar ID %q", match[2])
		}
		if _, exists := seen[uint32(skinID)]; exists {
			return nil, fmt.Errorf("template contains duplicate skin ID %d", skinID)
		}
		seen[uint32(skinID)] = struct{}{}
		skins[uint32(avatarID)] = append(skins[uint32(avatarID)], uint32(skinID))
	}
	for avatarID := range skins {
		sort.Slice(skins[avatarID], func(i, j int) bool {
			return skins[avatarID][i] < skins[avatarID][j]
		})
	}
	return skins, nil
}

func loadCatalog() (HoyoCatalog, error) {
	dataURL, err := latestNanokaDataURL(nanokaManifestURL)
	if err != nil {
		return HoyoCatalog{}, err
	}
	return loadCatalogFrom(dataURL)
}

func latestNanokaDataURL(manifestURL string) (string, error) {
	manifest, err := fetchJSON[nanokaManifest](manifestURL)
	if err != nil {
		return "", err
	}

	version := strings.TrimSpace(manifest.ZZZ.Latest)
	if version == "" {
		return "", fmt.Errorf("Nanoka manifest has no latest ZZZ version")
	}
	hasDigit := false
	for _, character := range version {
		switch {
		case character >= '0' && character <= '9':
			hasDigit = true
		case character == '.' || character == '+' || character == '-':
		default:
			return "", fmt.Errorf("Nanoka manifest has invalid latest ZZZ version %q", version)
		}
	}
	if !hasDigit || version == "." || version == ".." {
		return "", fmt.Errorf("Nanoka manifest has invalid latest ZZZ version %q", version)
	}

	return nanokaDataBaseURL + "/" + version, nil
}

func loadCatalogFrom(dataURL string) (HoyoCatalog, error) {
	var characters map[string]remoteIcon
	var weapons map[string]remoteIcon
	var disks map[string]remoteEquipment
	var characterErr, weaponErr, diskErr error

	var wait sync.WaitGroup
	wait.Add(3)
	go func() {
		defer wait.Done()
		characters, characterErr = fetchJSON[map[string]remoteIcon](dataURL + "/character.json")
	}()
	go func() {
		defer wait.Done()
		weapons, weaponErr = fetchJSON[map[string]remoteIcon](dataURL + "/weapon.json")
	}()
	go func() {
		defer wait.Done()
		disks, diskErr = fetchJSON[map[string]remoteEquipment](dataURL + "/equipment.json")
	}()
	wait.Wait()

	for _, fetchErr := range []error{characterErr, weaponErr, diskErr} {
		if fetchErr != nil {
			return HoyoCatalog{}, fetchErr
		}
	}

	catalog := HoyoCatalog{Characters: make([]CatalogItem, 0, len(characters)), Weapons: make([]CatalogItem, 0, len(weapons)), Disks: make([]CatalogItem, 0, len(disks))}
	for rawID, record := range characters {
		id64, err := strconv.ParseUint(rawID, 10, 32)
		if err != nil || id64 == 0 {
			continue
		}
		id := uint32(id64)
		item, err := newCatalogItem(id, record.Name, record.Icon)
		if err != nil {
			return HoyoCatalog{}, fmt.Errorf("character %d: %w", id, err)
		}

		item.Rank = record.Rank
		item.Specialty = record.Specialty
		item.Element = record.Element
		item.PotentialIDs = append([]uint32(nil), record.Potential...)
		catalog.Characters = append(catalog.Characters, item)
	}
	for rawID, record := range weapons {
		id64, err := strconv.ParseUint(rawID, 10, 32)
		if err != nil || id64 == 0 {
			continue
		}
		id := uint32(id64)
		item, err := newCatalogItem(id, record.Name, record.Icon)
		if err != nil {
			return HoyoCatalog{}, fmt.Errorf("weapon %d: %w", id, err)
		}
		item.ImagePath = weaponLocalImagePath(record.Name, item.ImagePath)
		item.Rank = record.Rank
		catalog.Weapons = append(catalog.Weapons, item)
	}
	for rawID, record := range disks {
		id64, err := strconv.ParseUint(rawID, 10, 32)
		if err != nil || id64 == 0 {
			continue
		}
		id := uint32(id64)
		item, err := newCatalogItem(id, record.Name.Name, record.Icon)
		if err != nil {
			return HoyoCatalog{}, fmt.Errorf("disk set %d: %w", id, err)
		}
		item.TwoPieceEffect = cleanEquipmentDescription(record.Name.Desc2)
		item.FourPieceEffect = cleanEquipmentDescription(record.Name.Desc4)
		catalog.Disks = append(catalog.Disks, item)
	}
	sort.Slice(catalog.Characters, func(i, j int) bool {
		return catalog.Characters[i].Name < catalog.Characters[j].Name
	})
	sort.Slice(catalog.Weapons, func(i, j int) bool {
		return catalog.Weapons[i].Name < catalog.Weapons[j].Name
	})
	sort.Slice(catalog.Disks, func(i, j int) bool {
		return catalog.Disks[i].Name < catalog.Disks[j].Name
	})

	return catalog, nil
}

var equipmentMarkupPattern = regexp.MustCompile(`<[^>]*>`)

func cleanEquipmentDescription(description string) string {
	return strings.TrimSpace(equipmentMarkupPattern.ReplaceAllString(description, ""))
}

func fetchJSON[T any](endpoint string) (T, error) {
	var data T
	client := &http.Client{Timeout: 8 * time.Second}
	response, err := client.Get(endpoint)
	if err != nil {
		return data, fmt.Errorf("could not load Nanoka data from %s: %w", endpoint, err)
	}
	defer response.Body.Close()

	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return data, fmt.Errorf("Nanoka returned HTTP %d for %s", response.StatusCode, endpoint)
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, 16<<20)).Decode(&data); err != nil {
		return data, fmt.Errorf("could not decode Nanoka data from %s: %w", endpoint, err)
	}
	return data, nil
}

func newCatalogItem(id uint32, name, icon string) (CatalogItem, error) {
	imageID, imagePath, err := catalogImagePath(icon)
	if err != nil {
		return CatalogItem{}, err
	}
	if strings.TrimSpace(name) == "" {
		name = fmt.Sprintf("Item %d", id)
	}
	return CatalogItem{ID: id, Name: name, ImageID: imageID, ImagePath: imagePath}, nil
}

func catalogImagePath(icon string) (string, string, error) {
	icon = strings.TrimSpace(icon)
	if icon == "" {
		return "", "", nil
	}
	if strings.Contains(icon, "\\") || strings.HasPrefix(icon, "/") {
		return "", "", fmt.Errorf("invalid Nanoka image path %q", icon)
	}
	for _, segment := range strings.Split(icon, "/") {
		if segment == ".." {
			return "", "", fmt.Errorf("invalid Nanoka image path %q", icon)
		}
	}

	filename := path.Base(icon)
	extension := strings.ToLower(path.Ext(filename))
	switch extension {
	case ".png", ".webp", ".jpg", ".jpeg":
		filename = strings.TrimSuffix(filename, path.Ext(filename))
	}
	if filename == "" || filename == "." || filename == ".." {
		return "", "", fmt.Errorf("invalid Nanoka image name %q", icon)
	}
	for _, character := range filename {
		if !(character >= 'a' && character <= 'z') &&
			!(character >= 'A' && character <= 'Z') &&
			!(character >= '0' && character <= '9') &&
			character != '_' && character != '-' && character != '.' && character != '&' {
			return "", "", fmt.Errorf("invalid Nanoka image name %q", icon)
		}
	}

	category := "disks"
	switch {
	case strings.HasPrefix(filename, "IconRole"):
		category = "characters"
	case strings.HasPrefix(filename, "Weapon_"):
		category = "weapons"
	}
	return filename, "/hoyo/" + category + "/" + filename + ".webp", nil
}

func weaponLocalImagePath(name, fallbackPath string) string {
	filename := strings.TrimSpace(strings.ReplaceAll(name, "'", ""))
	if filename == "" || filename == "." || filename == ".." || strings.HasPrefix(filename, "Item_") {
		return fallbackPath
	}
	for _, character := range filename {
		if !(character >= 'a' && character <= 'z') && !(character >= 'A' && character <= 'Z') && !(character >= '0' && character <= '9') && character != ' ' && character != '_' && character != '-' && character != '.' && character != '&' && character != '[' && character != ']' && character != '(' && character != ')' {
			return fallbackPath
		}
	}
	return "/hoyo/weapons/" + filename + ".webp"
}
