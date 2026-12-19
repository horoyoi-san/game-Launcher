package kafka

import (
	"errors"
	"fmt"
	"strconv"
	"strings"
	"sync"

	"SilverWolf999-launcher/internal/hoyo-service/remielle"
)

type HoyoService struct {
	mu sync.Mutex
}

var remielleCatalog = &remielle.HoyoService{}

func (s *HoyoService) GetCatalog() (HoyoCatalog, string) {
	source, message := remielleCatalog.GetCatalog()
	if message != "" {
		return HoyoCatalog{}, message
	}
	catalog := HoyoCatalog{SkinDataError: source.SkinDataError}
	catalog.Characters = make([]CatalogItem, 0, len(source.Characters))
	catalog.Weapons = make([]CatalogItem, 0, len(source.Weapons))
	catalog.Disks = make([]CatalogItem, 0, len(source.Disks))
	for _, item := range source.Characters {
		catalog.Characters = append(catalog.Characters, kafkaCatalogItem(item))
	}
	for _, item := range source.Weapons {
		catalog.Weapons = append(catalog.Weapons, kafkaCatalogItem(item))
	}
	for _, item := range source.Disks {
		catalog.Disks = append(catalog.Disks, kafkaCatalogItem(item))
	}
	return catalog, ""
}

func kafkaCatalogItem(item remielle.CatalogItem) CatalogItem {
	return CatalogItem{
		ID: item.ID, Name: item.Name, ImageID: item.ImageID, ImagePath: item.ImagePath,
		Rank: item.Rank, Specialty: item.Specialty, Element: item.Element,
		TwoPieceEffect: item.TwoPieceEffect, FourPieceEffect: item.FourPieceEffect,
		PotentialIDs: append([]uint32(nil), item.PotentialIDs...), SkinIDs: append([]uint32(nil), item.SkinIDs...),
	}
}

func (s *HoyoService) GetSaveInventory(playerUID uint32) (SaveInventory, string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	root, err := loadPlayerZON(playerUID)
	if err != nil {
		return SaveInventory{}, err.Error()
	}
	catalog, message := s.GetCatalog()
	if message != "" {
		return SaveInventory{}, message
	}
	return inventoryFromZON(root, catalog)
}

func inventoryFromZON(root *zonNode, catalog HoyoCatalog) (SaveInventory, string) {
	avatars := root.field("avatars")
	if avatars == nil || avatars.kind != zonArray {
		return SaveInventory{}, "Kafka player file has no avatar list"
	}
	inventory := SaveInventory{
		Characters: make([]uint32, 0, len(avatars.items)),
		Weapons:    make([]SaveInventoryItem, 0),
		Disks:      make([]SaveInventoryItem, 0),
	}
	avatarByName := make(map[string]uint32, len(avatars.items))
	for _, avatar := range avatars.items {
		name := nodeString(avatar.field("name"))
		character, ok := catalogItemByName(catalog.Characters, name)
		if !ok {
			return SaveInventory{}, fmt.Sprintf("Kafka save contains an Agent not present in the launcher catalog: %q", name)
		}
		avatarID := character.ID
		inventory.Characters = append(inventory.Characters, avatarID)
		avatarByName[nameKey(name)] = avatarID
	}
	var weaponUID, diskUID uint32
	addWeapon := func(weapon *zonNode, equippedTo uint32) error {
		if weapon == nil || weapon.kind == zonNull {
			return nil
		}
		item, ok := catalogItemByName(catalog.Weapons, nodeString(weapon.field("name")))
		if !ok {
			return fmt.Errorf("Kafka save contains a W-Engine not present in the launcher catalog: %q", nodeString(weapon.field("name")))
		}
		weaponUID++
		entry := SaveInventoryItem{UID: weaponUID, ID: item.ID, Level: 1, Rank: item.Rank, Refinement: nodeUint(weapon.field("refine"))}
		if equippedTo != 0 {
			entry.EquippedToAgentIDs = []uint32{equippedTo}
		}
		inventory.Weapons = append(inventory.Weapons, entry)
		return nil
	}
	addDisk := func(disk *zonNode, slot, equippedTo uint32) error {
		if disk == nil || disk.kind == zonNull {
			return nil
		}
		id := disk.field("id")
		name := nodeString(id.field("name"))
		item, ok := catalogDiskItemByName(catalog.Disks, name)
		if !ok {
			return fmt.Errorf("Kafka save contains a Drive Disc set not present in the launcher catalog: %q", name)
		}
		if slot == 0 {
			_, slot = catalogDiskNameAndSlot(name)
		}
		rank := map[string]uint32{"s": 4, "a": 3, "b": 2}[nodeString(id.field("rarity"))]
		diskUID++
		entry := SaveInventoryItem{UID: diskUID, ID: item.ID, Rank: rank, Slot: slot, SetID: item.ID}
		if equippedTo != 0 {
			entry.EquippedToAgentIDs = []uint32{equippedTo}
		}
		inventory.Disks = append(inventory.Disks, entry)
		return nil
	}
	for _, avatar := range avatars.items {
		avatarID := avatarByName[nameKey(nodeString(avatar.field("name")))]
		if err := addWeapon(avatar.field("weapon"), avatarID); err != nil {
			return SaveInventory{}, err.Error()
		}
		equipment := avatar.field("equipment")
		for slot := uint32(1); slot <= 6; slot++ {
			if err := addDisk(equipment.field(strconv.FormatUint(uint64(slot), 10)), slot, avatarID); err != nil {
				return SaveInventory{}, err.Error()
			}
		}
	}
	for _, weapon := range nodeItems(root.field("weapons_undressed")) {
		if err := addWeapon(weapon, 0); err != nil {
			return SaveInventory{}, err.Error()
		}
	}
	for _, disk := range nodeItems(root.field("equipment_undressed")) {
		if err := addDisk(disk, 0, 0); err != nil {
			return SaveInventory{}, err.Error()
		}
	}
	return inventory, ""
}

func catalogDiskItemByName(items []CatalogItem, name string) (CatalogItem, bool) {
	setName, _ := catalogDiskNameAndSlot(name)
	return catalogItemByName(items, setName)
}

func catalogDiskNameAndSlot(name string) (string, uint32) {
	setName := strings.TrimSpace(name)
	if !strings.HasSuffix(setName, "]") {
		return setName, 0
	}
	slotStart := strings.LastIndex(setName, "[")
	if slotStart < 0 {
		return setName, 0
	}
	slot, err := strconv.ParseUint(strings.TrimSpace(setName[slotStart+1:len(setName)-1]), 10, 8)
	if err != nil || slot < 1 || slot > 6 {
		return setName, 0
	}
	return strings.TrimSpace(setName[:slotStart]), uint32(slot)
}

func nodeItems(node *zonNode) []*zonNode {
	if node == nil || node.kind != zonArray {
		return nil
	}
	return node.items
}

func nodeString(node *zonNode) string {
	if node == nil {
		return ""
	}
	if node.kind == zonEnum || node.kind == zonString || node.kind == zonNumber || node.kind == zonBoolean {
		return node.text
	}
	return ""
}

func nodeUint(node *zonNode) uint32 {
	value, _ := strconv.ParseUint(nodeString(node), 10, 32)
	return uint32(value)
}

func nameKey(value string) string {
	var key strings.Builder
	for _, r := range strings.ToLower(strings.TrimSpace(value)) {
		if r >= 'a' && r <= 'z' || r >= '0' && r <= '9' {
			key.WriteRune(r)
		}
	}
	return key.String()
}

func catalogItemByName(items []CatalogItem, name string) (CatalogItem, bool) {
	key := nameKey(name)
	if key == "" {
		return CatalogItem{}, false
	}
	lookupKeys := []string{key}
	const avatarInternalNamePrefix = "avatarfemalesize"
	if strings.HasPrefix(key, avatarInternalNamePrefix) {
		alias := strings.TrimPrefix(key, avatarInternalNamePrefix)
		// Cecilia encodes the avatar size between the common prefix and
		// the character alias (for example Size02_Robin_En).
		for len(alias) > 0 && alias[0] >= '0' && alias[0] <= '9' {
			alias = alias[1:]
		}
		alias = strings.TrimSuffix(alias, "en")
		if alias != "" {
			lookupKeys = append(lookupKeys, alias)
		}
	}
	for _, item := range items {
		itemKey := nameKey(item.Name)
		for _, lookupKey := range lookupKeys {
			if itemKey == lookupKey {
				return item, true
			}
		}
	}
	if len(lookupKeys[len(lookupKeys)-1]) < 3 {
		return CatalogItem{}, false
	}
	key = lookupKeys[len(lookupKeys)-1]
	var match CatalogItem
	matches := 0
	for _, item := range items {
		nameMatches := strings.HasPrefix(nameKey(item.Name), key)
		if !nameMatches {
			for _, token := range strings.FieldsFunc(strings.ToLower(item.Name), func(character rune) bool {
				return !(character >= 'a' && character <= 'z' || character >= '0' && character <= '9')
			}) {
				if token == key {
					nameMatches = true
					break
				}
			}
		}
		if nameMatches {
			match = item
			matches++
		}
	}
	return match, matches == 1
}

func result(err error) (bool, string) {
	if err != nil {
		return false, err.Error()
	}
	return true, ""
}

func (s *HoyoService) CreateDisk(playerUID, setID, rank, slot, mainStat uint32, subStatIDs, subRolls []uint32) (bool, string) {
	return s.mutate(playerUID, "Drive Disc added to inventory", func(root *zonNode, catalog HoyoCatalog) (bool, error) {
		return addOrEquipDisks(root, catalog, 0, []uint32{setID}, []uint32{rank}, []uint32{slot}, []uint32{mainStat}, [][]uint32{subStatIDs}, [][]uint32{subRolls})
	})
}

func (s *HoyoService) EquipDiskSet(playerUID, avatarID uint32, setIDs, ranks, slots, mainStats []uint32, subStatIDs, subRolls [][]uint32) (bool, string) {
	return s.mutate(playerUID, "Drive Discs equipped to the Agent", func(root *zonNode, catalog HoyoCatalog) (bool, error) {
		return addOrEquipDisks(root, catalog, avatarID, setIDs, ranks, slots, mainStats, subStatIDs, subRolls)
	})
}

func (s *HoyoService) EquipAgentBuild(playerUID, avatarID uint32, setIDs, ranks, slots, mainStats []uint32, subStatIDs, subRolls [][]uint32, weaponID, level, refinement uint32) (bool, string) {
	return s.mutate(playerUID, "Drive Discs and W-Engine equipped to the Agent", func(root *zonNode, catalog HoyoCatalog) (bool, error) {
		if _, err := catalogName(catalog.Weapons, weaponID); err != nil {
			return false, err
		}
		avatar, _, err := getOrAddAvatar(root, catalog, avatarID)
		if err != nil {
			return false, err
		}
		weapon, err := weaponNode(mustCatalogItem(catalog.Weapons, weaponID), refinement)
		if err != nil {
			return false, err
		}
		if level < 1 || level > 60 {
			return false, errors.New("W-Engine level must be between 1 and 60")
		}
		if err := addWeaponToAvatar(root, avatar, weapon); err != nil {
			return false, err
		}
		return addOrEquipDisks(root, catalog, avatarID, setIDs, ranks, slots, mainStats, subStatIDs, subRolls)
	})
}

func (s *HoyoService) CreateWeapon(playerUID, weaponID, level, refinement uint32) (bool, string) {
	return s.mutate(playerUID, "W-Engine added to inventory", func(root *zonNode, catalog HoyoCatalog) (bool, error) {
		if level < 1 || level > 60 {
			return false, errors.New("W-Engine level must be between 1 and 60")
		}
		item, err := catalogName(catalog.Weapons, weaponID)
		if err != nil {
			return false, err
		}
		weapon, err := weaponNode(item, refinement)
		if err != nil {
			return false, err
		}
		return true, appendNode(root, "weapons_undressed", weapon)
	})
}

func (s *HoyoService) EquipWeapon(playerUID, avatarID, weaponID, level, refinement uint32) (bool, string) {
	return s.mutate(playerUID, "W-Engine equipped to the Agent", func(root *zonNode, catalog HoyoCatalog) (bool, error) {
		if level < 1 || level > 60 {
			return false, errors.New("W-Engine level must be between 1 and 60")
		}
		item, err := catalogName(catalog.Weapons, weaponID)
		if err != nil {
			return false, err
		}
		avatar, _, err := getOrAddAvatar(root, catalog, avatarID)
		if err != nil {
			return false, err
		}
		weapon, err := weaponNode(item, refinement)
		if err != nil {
			return false, err
		}
		return true, addWeaponToAvatar(root, avatar, weapon)
	})
}

func (s *HoyoService) UnlockCharacter(playerUID, avatarID uint32) (bool, string) {
	return s.mutate(playerUID, "Agent unlocked", func(root *zonNode, catalog HoyoCatalog) (bool, error) {
		_, added, err := getOrAddAvatar(root, catalog, avatarID)
		if err != nil || !added {
			return false, err
		}
		return true, nil
	})
}

func (s *HoyoService) DeleteCharacterSave(playerUID, avatarID uint32) (bool, string) {
	return s.mutate(playerUID, "Agent and its equipped gear removed", func(root *zonNode, catalog HoyoCatalog) (bool, error) {
		avatar, index, err := findAvatar(root, catalog, avatarID)
		if err != nil {
			return false, err
		}
		if avatar == nil {
			return false, fmt.Errorf("Agent %d is not unlocked", avatarID)
		}
		if err := moveAvatarGearToInventory(root, avatar); err != nil {
			return false, err
		}
		avatars := root.field("avatars")
		avatars.items = append(avatars.items[:index], avatars.items[index+1:]...)
		return true, nil
	})
}

func (s *HoyoService) DeleteAllCharactersSave(playerUID, keepAvatarID uint32) (bool, string) {
	return s.mutate(playerUID, "Other Agents and their equipped gear removed", func(root *zonNode, catalog HoyoCatalog) (bool, error) {
		if _, err := catalogName(catalog.Characters, keepAvatarID); err != nil {
			return false, err
		}
		avatars := root.field("avatars")
		if avatars == nil || avatars.kind != zonArray {
			return false, errors.New("Kafka save has no avatar list")
		}
		keepName, _ := catalogName(catalog.Characters, keepAvatarID)
		kept := false
		remaining := make([]*zonNode, 0, len(avatars.items))
		for _, avatar := range avatars.items {
			if stored, ok := catalogItemByName(catalog.Characters, nodeString(avatar.field("name"))); ok && stored.ID == keepName.ID {
				kept = true
				remaining = append(remaining, avatar)
				continue
			}
			if err := moveAvatarGearToInventory(root, avatar); err != nil {
				return false, err
			}
		}
		if !kept {
			return false, fmt.Errorf("Agent %d is not unlocked", keepAvatarID)
		}
		avatars.items = remaining
		return true, nil
	})
}

func (s *HoyoService) DeleteInventoryItem(playerUID uint32, itemType string, itemUID uint32) (bool, string) {
	return s.mutate(playerUID, "Inventory item deleted", func(root *zonNode, catalog HoyoCatalog) (bool, error) {
		return deleteOneInventoryItem(root, catalog, itemType, itemUID)
	})
}

func (s *HoyoService) DeleteAllInventoryItems(playerUID uint32) (bool, string) {
	return s.mutate(playerUID, "All Drive Discs and W-Engines deleted", func(root *zonNode, _ HoyoCatalog) (bool, error) {
		changed := false
		avatars := root.field("avatars")
		if avatars != nil && avatars.kind == zonArray {
			for _, avatar := range avatars.items {
				if weapon := avatar.field("weapon"); weapon != nil && weapon.kind != zonNull {
					_ = avatar.setField("weapon", zonNullValue())
					changed = true
				}
				if equipment := avatar.field("equipment"); equipment != nil && equipment.kind == zonStruct {
					for slot := 1; slot <= 6; slot++ {
						key := strconv.Itoa(slot)
						if item := equipment.field(key); item != nil && item.kind != zonNull {
							_ = equipment.setField(key, zonNullValue())
							changed = true
						}
					}
				}
			}
		}
		for _, field := range []string{"weapons_undressed", "equipment_undressed"} {
			if items := root.field(field); items != nil && len(items.items) > 0 {
				items.items = nil
				changed = true
			}
		}
		if !changed {
			return false, errors.New("No Drive Discs or W-Engines were found in this account save")
		}
		return true, nil
	})
}

func (s *HoyoService) ModifyCharacter(playerUID, avatarID, level uint32, skillLevels []uint32, mindscape, potentialLevel int32, skinID uint32) (bool, string) {
	return s.mutate(playerUID, "Agent settings updated", func(root *zonNode, catalog HoyoCatalog) (bool, error) {
		return modifyAvatarSettings(root, catalog, avatarID, level, skillLevels, mindscape, potentialLevel, skinID)
	})
}

func modifyAvatarSettings(root *zonNode, catalog HoyoCatalog, avatarID, level uint32, skillLevels []uint32, mindscape, potentialLevel int32, skinID uint32) (bool, error) {
	// Cecilia's UID format has no per-skill level fields. Ignore values from
	// the shared UI while still applying the fields this server does store.
	avatar, _, err := getOrAddAvatar(root, catalog, avatarID)
	if err != nil {
		return false, err
	}
	changed := false
	if level > 0 {
		if level > 60 {
			return false, errors.New("Agent level must be between 1 and 60")
		}
		rank := (level + 9) / 10
		_ = avatar.setField("level", zonNum(level))
		_ = avatar.setField("rank", zonNum(rank))
		changed = true
	}
	if mindscape >= 0 {
		if mindscape > 6 {
			return false, errors.New("mindscape must be between 0 and 6")
		}
		state := make([]*zonNode, 6)
		for index := range state {
			state[index] = zonBool(false)
		}
		_ = avatar.setField("unlocked_mindscape", zonNum(uint32(mindscape)))
		_ = avatar.setField("mindscape_tab_state", zonArrayOf(state...))
		changed = true
	}
	if potentialLevel >= 0 {
		if potentialLevel > 6 {
			return false, errors.New("Potential Vision level must be between P0 and P6")
		}
		awake := avatar.field("awake")
		if awake == nil || awake.kind != zonStruct {
			return false, errors.New("Kafka Agent has invalid awake data")
		}
		_ = awake.setField("level", zonNum(uint32(potentialLevel)))
		_ = awake.setField("enabled", zonBool(potentialLevel > 0))
		changed = true
	}
	if skinID > 0 {
		_ = avatar.setField("skin_id", zonNum(skinID))
		changed = true
	}
	if !changed {
		return false, errors.New("choose an Agent level, mindscape, Potential Vision, or skin to change")
	}
	return true, nil
}

func addWeaponToAvatar(root, avatar, weapon *zonNode) error {
	if current := avatar.field("weapon"); current != nil && current.kind != zonNull {
		if err := appendNode(root, "weapons_undressed", current.clone()); err != nil {
			return err
		}
	}
	return avatar.setField("weapon", weapon)
}

func mustCatalogItem(items []CatalogItem, id uint32) CatalogItem {
	item, _ := catalogName(items, id)
	return item
}

func deleteOneInventoryItem(root *zonNode, catalog HoyoCatalog, itemType string, targetUID uint32) (bool, error) {
	if targetUID == 0 {
		return false, errors.New("inventory UID must be greater than zero")
	}
	if itemType != "disk" && itemType != "weapon" {
		return false, fmt.Errorf("unsupported inventory item type %q", itemType)
	}
	avatars := root.field("avatars")
	var uid uint32
	if itemType == "weapon" {
		for _, avatar := range nodeItems(avatars) {
			if weapon := avatar.field("weapon"); weapon != nil && weapon.kind != zonNull {
				uid++
				if uid == targetUID {
					_ = avatar.setField("weapon", zonNullValue())
					return true, nil
				}
			}
		}
		items := root.field("weapons_undressed")
		for index := range nodeItems(items) {
			uid++
			if uid == targetUID {
				items.items = append(items.items[:index], items.items[index+1:]...)
				return true, nil
			}
		}
	} else {
		for _, avatar := range nodeItems(avatars) {
			equipment := avatar.field("equipment")
			for slot := 1; slot <= 6; slot++ {
				key := strconv.Itoa(slot)
				if item := equipment.field(key); item != nil && item.kind != zonNull {
					uid++
					if uid == targetUID {
						_ = equipment.setField(key, zonNullValue())
						return true, nil
					}
				}
			}
		}
		items := root.field("equipment_undressed")
		for index := range nodeItems(items) {
			uid++
			if uid == targetUID {
				items.items = append(items.items[:index], items.items[index+1:]...)
				return true, nil
			}
		}
	}
	_ = catalog
	return false, fmt.Errorf("inventory item UID %d was not found", targetUID)
}
