package kafka

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"SilverWolf999-launcher/pkg/constant"
)

type zonField struct {
	name  string
	value *zonNode
}

func zonObject(fields ...zonField) *zonNode {
	node := &zonNode{kind: zonStruct, fields: make(map[string]*zonNode, len(fields))}
	for _, field := range fields {
		node.order = append(node.order, field.name)
		node.fields[field.name] = field.value
	}
	return node
}

func zonArrayOf(items ...*zonNode) *zonNode { return &zonNode{kind: zonArray, items: items} }
func zonText(value string) *zonNode         { return &zonNode{kind: zonString, text: value} }
func zonNum(value uint32) *zonNode {
	return &zonNode{kind: zonNumber, text: strconv.FormatUint(uint64(value), 10)}
}
func zonBool(value bool) *zonNode        { return &zonNode{kind: zonBoolean, text: strconv.FormatBool(value)} }
func zonEnumValue(value string) *zonNode { return &zonNode{kind: zonEnum, text: value} }
func zonNullValue() *zonNode             { return &zonNode{kind: zonNull} }

func appendNode(root *zonNode, field string, value *zonNode) error {
	list := root.field(field)
	if list == nil {
		list = zonArrayOf()
		if err := root.setField(field, list); err != nil {
			return err
		}
	}
	if list.kind != zonArray {
		return fmt.Errorf("Kafka save field %s is not a list", field)
	}
	list.items = append(list.items, value)
	return nil
}

func (s *HoyoService) mutate(playerUID uint32, operation string, edit func(*zonNode, HoyoCatalog) (bool, error)) (bool, string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	catalog, message := s.GetCatalog()
	if message != "" {
		return false, message
	}
	backup, err := withPlayerSave(playerUID, func(root *zonNode) (bool, error) {
		return edit(root, catalog)
	})
	if err != nil {
		return false, err.Error()
	}
	if backup == "" {
		return true, "No save changes were needed."
	}
	return true, fmt.Sprintf("%s. Cecilia stayed running; the edited UID save has a backup at %s", operation, backup)
}

func catalogName(items []CatalogItem, id uint32) (CatalogItem, error) {
	for _, item := range items {
		if item.ID == id {
			return item, nil
		}
	}
	return CatalogItem{}, fmt.Errorf("ID %d is not present in the current Kafka catalog", id)
}

func findAvatar(root *zonNode, catalog HoyoCatalog, avatarID uint32) (*zonNode, int, error) {
	if _, err := catalogName(catalog.Characters, avatarID); err != nil {
		return nil, -1, err
	}
	avatars := root.field("avatars")
	if avatars == nil || avatars.kind != zonArray {
		return nil, -1, errors.New("Kafka save has no avatar list")
	}
	for index, avatar := range avatars.items {
		if stored, ok := catalogItemByName(catalog.Characters, nodeString(avatar.field("name"))); ok && stored.ID == avatarID {
			return avatar, index, nil
		}
	}
	return nil, -1, nil
}

func newDefaultAvatar(name string) *zonNode {
	blankSlots := zonObject(
		zonField{"1", zonNullValue()}, zonField{"2", zonNullValue()},
		zonField{"3", zonNullValue()}, zonField{"4", zonNullValue()},
		zonField{"5", zonNullValue()}, zonField{"6", zonNullValue()},
	)
	return zonObject(
		zonField{"name", zonText(name)},
		zonField{"level", zonNum(1)},
		zonField{"rank", zonNum(1)},
		zonField{"favorite", zonBool(false)},
		zonField{"unlocked_mindscape", zonNum(0)},
		zonField{"mindscape_tab_state", zonArrayOf(zonBool(false), zonBool(false), zonBool(false), zonBool(false), zonBool(false), zonBool(false))},
		zonField{"show_weapon_status", zonEnumValue("locked")},
		zonField{"weapon", zonNullValue()},
		zonField{"equipment", blankSlots},
		zonField{"awake", zonObject(zonField{"level", zonNum(0)}, zonField{"enabled", zonBool(false)})},
		zonField{"skin_id", zonNum(0)},
		zonField{"form", zonNullValue()},
	)
}

func getOrAddAvatar(root *zonNode, catalog HoyoCatalog, avatarID uint32) (*zonNode, bool, error) {
	avatar, _, err := findAvatar(root, catalog, avatarID)
	if err != nil || avatar != nil {
		return avatar, false, err
	}
	item, err := catalogName(catalog.Characters, avatarID)
	if err != nil {
		return nil, false, err
	}
	if err := appendNode(root, "avatars", newDefaultAvatar(item.Name)); err != nil {
		return nil, false, err
	}
	avatars := root.field("avatars")
	return avatars.items[len(avatars.items)-1], true, nil
}

func moveAvatarGearToInventory(root, avatar *zonNode) error {
	if weapon := avatar.field("weapon"); weapon != nil && weapon.kind != zonNull {
		if err := appendNode(root, "weapons_undressed", weapon.clone()); err != nil {
			return err
		}
		if err := avatar.setField("weapon", zonNullValue()); err != nil {
			return err
		}
	}
	equipment := avatar.field("equipment")
	if equipment == nil || equipment.kind != zonStruct {
		return errors.New("Kafka avatar has invalid equipment slots")
	}
	for slot := uint32(1); slot <= 6; slot++ {
		key := strconv.FormatUint(uint64(slot), 10)
		item := equipment.field(key)
		if item == nil || item.kind == zonNull {
			continue
		}
		if err := appendNode(root, "equipment_undressed", item.clone()); err != nil {
			return err
		}
		if err := equipment.setField(key, zonNullValue()); err != nil {
			return err
		}
	}
	return nil
}

func weaponNode(item CatalogItem, refinement uint32) (*zonNode, error) {
	if refinement < 1 || refinement > 5 {
		return nil, errors.New("W-Engine refinement must be between 1 and 5")
	}
	return zonObject(zonField{"name", zonText(item.Name)}, zonField{"refine", zonNum(refinement)}), nil
}

var diskStatName = map[uint32]string{
	11103: "HP", 11102: "Percent HP", 12103: "ATK", 12102: "Percent ATK",
	13103: "DEF", 13102: "Percent DEF", 23203: "PEN", 23103: "PEN Ratio",
	31402: "Anomaly Mastery", 31203: "Anomaly Proficiency", 21103: "CRIT DMG",
	20103: "CRIT Rate", 30502: "Energy Regen", 12202: "Impact",
	31803: "Electric DMG Bonus", 31903: "Ether DMG Bonus", 31603: "Fire DMG Bonus",
	31703: "Ice DMG Bonus", 31503: "Physical DMG Bonus", 32303: "Wind DMG Bonus",
}

func kafkaEquipmentName(setName string, slot uint32) (string, error) {
	textMap, err := os.ReadFile(filepath.Join(constant.KafkaStorageDir, "assets", "textmap.bin"))
	if err != nil {
		return "", fmt.Errorf("read Kafka equipment text map: %w", err)
	}
	return kafkaEquipmentNameFromTextMap(setName, slot, textMap)
}

func kafkaEquipmentNameFromTextMap(setName string, slot uint32, textMap []byte) (string, error) {
	expectedName := fmt.Sprintf("%s [%d]", strings.TrimSpace(setName), slot)
	entries := strings.Split(string(textMap), "\x00")
	for index := 0; index+1 < len(entries); index += 2 {
		if entries[index+1] == expectedName {
			return expectedName, nil
		}
	}
	return "", fmt.Errorf("Kafka text map has no equipment name %q", expectedName)
}

func equipmentNode(item CatalogItem, rank, slot, mainStat uint32, subStats, subRolls []uint32) (*zonNode, error) {
	if rank < 2 || rank > 4 {
		return nil, errors.New("Drive Disc rank must be between 2 and 4")
	}
	if slot < 1 || slot > 6 {
		return nil, errors.New("Drive Disc slot must be between 1 and 6")
	}
	mainName, ok := diskStatName[mainStat]
	if !ok {
		return nil, fmt.Errorf("unknown Drive Disc main stat %d", mainStat)
	}
	if len(subStats) != 4 || len(subRolls) != 4 {
		return nil, errors.New("exactly four Drive Disc substats and roll counts are required")
	}
	subProperties := zonObject()
	used := map[uint32]bool{mainStat: true}
	for index, statID := range subStats {
		if statID == 0 {
			if subRolls[index] != 0 {
				return nil, errors.New("empty substats cannot have roll counts")
			}
			if err := subProperties.setField(strconv.Itoa(index+1), zonNullValue()); err != nil {
				return nil, err
			}
			continue
		}
		name, valid := diskStatName[statID]
		if !valid || statID == 23103 || statID == 31402 || statID == 30502 || statID == 12202 || statID >= 31500 && statID <= 32399 {
			return nil, fmt.Errorf("stat %d cannot be used as a Drive Disc substat", statID)
		}
		if used[statID] {
			return nil, fmt.Errorf("Drive Disc stats must be unique (duplicate stat %d)", statID)
		}
		if subRolls[index] > 14 {
			return nil, errors.New("each Drive Disc substat roll count must be between 0 and 14")
		}
		used[statID] = true
		property := zonObject(zonField{"key", zonText(name)}, zonField{"+", zonNum(subRolls[index])})
		if err := subProperties.setField(strconv.Itoa(index+1), property); err != nil {
			return nil, err
		}
	}
	rarity := map[uint32]string{2: "b", 3: "a", 4: "s"}[rank]
	equipmentName, err := kafkaEquipmentName(item.Name, slot)
	if err != nil {
		return nil, err
	}
	return zonObject(
		zonField{"id", zonObject(zonField{"name", zonText(equipmentName)}, zonField{"rarity", zonEnumValue(rarity)})},
		zonField{"main_property", zonObject(zonField{"key", zonText(mainName)})},
		zonField{"sub_properties", subProperties},
	), nil
}

var mainStatSlots = map[uint32][]uint32{
	11103: {1}, 12103: {2}, 13103: {3},
	21103: {4}, 20103: {4}, 31203: {4},
	23103: {5}, 31803: {5}, 31903: {5}, 31603: {5}, 31703: {5}, 31503: {5}, 32303: {5},
	11102: {4, 5, 6}, 12102: {4, 5, 6}, 13102: {4, 5, 6},
	31402: {6}, 30502: {6}, 12202: {6},
}

func diskMainStatAllowedInSlot(statID, slot uint32) bool {
	for _, allowedSlot := range mainStatSlots[statID] {
		if allowedSlot == slot {
			return true
		}
	}
	return false
}

func addOrEquipDisks(root *zonNode, catalog HoyoCatalog, avatarID uint32, setIDs, ranks, slots, mainStats []uint32, subStats, subRolls [][]uint32) (bool, error) {
	count := len(setIDs)
	if count == 0 || count > 6 || len(ranks) != count || len(slots) != count || len(mainStats) != count || len(subStats) != count || len(subRolls) != count {
		return false, errors.New("Drive Disc loadout data is incomplete or contains more than six discs")
	}
	var avatar *zonNode
	if avatarID != 0 {
		var err error
		avatar, _, err = getOrAddAvatar(root, catalog, avatarID)
		if err != nil {
			return false, err
		}
	}
	usedSlots := make(map[uint32]bool, count)
	for index := range setIDs {
		if slots[index] < 1 || slots[index] > 6 || usedSlots[slots[index]] {
			return false, fmt.Errorf("Drive Disc slot %d is invalid or duplicated", slots[index])
		}
		usedSlots[slots[index]] = true
		if !diskMainStatAllowedInSlot(mainStats[index], slots[index]) {
			return false, fmt.Errorf("main stat %d cannot be used in Drive Disc slot %d", mainStats[index], slots[index])
		}
		item, err := catalogName(catalog.Disks, setIDs[index])
		if err != nil {
			return false, err
		}
		disk, err := equipmentNode(item, ranks[index], slots[index], mainStats[index], subStats[index], subRolls[index])
		if err != nil {
			return false, fmt.Errorf("invalid Drive Disc for slot %d: %w", slots[index], err)
		}
		if avatarID == 0 {
			if err := appendNode(root, "equipment_undressed", disk); err != nil {
				return false, err
			}
			continue
		}
		equipment := avatar.field("equipment")
		if equipment == nil || equipment.kind != zonStruct {
			return false, errors.New("Kafka avatar has invalid equipment slots")
		}
		key := strconv.FormatUint(uint64(slots[index]), 10)
		old := equipment.field(key)
		if old != nil && old.kind != zonNull {
			if err := appendNode(root, "equipment_undressed", old.clone()); err != nil {
				return false, err
			}
		}
		if err := equipment.setField(key, disk); err != nil {
			return false, err
		}
	}
	return true, nil
}
