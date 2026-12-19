package kafka

import "testing"

func TestCatalogItemByName(t *testing.T) {
	items := []CatalogItem{
		{ID: 1, Name: "Astra Yao"},
		{ID: 2, Name: "Anby Demara"},
		{ID: 3, Name: "Soldier 0 - Anby"},
		{ID: 4, Name: "Kafka"},
		{ID: 5, Name: "Robin"},
	}

	for _, test := range []struct {
		name      string
		wantID    uint32
		wantFound bool
	}{
		{name: "Astra Yao", wantID: 1, wantFound: true},
		{name: "Astra", wantID: 1, wantFound: true},
		{name: "Avatar_Female_Size03_Kafka_En", wantID: 4, wantFound: true},
		{name: "Avatar_Female_Size02_Robin_En", wantID: 5, wantFound: true},
		{name: "Avatar_Female_Size03_Secilia_En", wantFound: false},
		{name: "Anby", wantFound: false},
		{name: "Unknown Agent", wantFound: false},
	} {
		t.Run(test.name, func(t *testing.T) {
			item, found := catalogItemByName(items, test.name)
			if found != test.wantFound {
				t.Fatalf("catalogItemByName(%q) found = %t, want %t", test.name, found, test.wantFound)
			}
			if found && item.ID != test.wantID {
				t.Fatalf("catalogItemByName(%q) ID = %d, want %d", test.name, item.ID, test.wantID)
			}
		})
	}
}

func TestCatalogDiskItemByNameRemovesCeciliaSlotSuffix(t *testing.T) {
	items := []CatalogItem{{ID: 31800, Name: "Thunder Metal"}}
	for _, name := range []string{"Thunder Metal [6]", "Thunder Metal [1]"} {
		item, found := catalogDiskItemByName(items, name)
		if !found || item.ID != 31800 {
			t.Fatalf("catalogDiskItemByName(%q) = (%+v, %t), want ID 31800", name, item, found)
		}
	}
	if _, found := catalogDiskItemByName(items, "Thunder Metal [7]"); found {
		t.Fatal("invalid Cecilia equipment slot suffix should not be stripped")
	}
}

func TestInventoryFromZONResolvesKafkaInternalAvatarName(t *testing.T) {
	disk := zonObject(
		zonField{"id", zonObject(zonField{"name", zonText("Thunder Metal [6]")}, zonField{"rarity", zonEnumValue("s")})},
	)
	avatar := zonObject(
		zonField{"name", zonText("Avatar_Female_Size02_Robin_En")},
		zonField{"weapon", zonNullValue()},
		zonField{"equipment", zonObject(
			zonField{"1", zonNullValue()}, zonField{"2", zonNullValue()},
			zonField{"3", zonNullValue()}, zonField{"4", zonNullValue()},
			zonField{"5", zonNullValue()}, zonField{"6", disk},
		)},
	)
	root := zonObject(
		zonField{"avatars", zonArrayOf(avatar)},
		zonField{"weapons_undressed", zonArrayOf()},
		zonField{"equipment_undressed", zonArrayOf()},
	)
	catalog := HoyoCatalog{
		Characters: []CatalogItem{{ID: 1661, Name: "Robin"}},
		Disks:      []CatalogItem{{ID: 31800, Name: "Thunder Metal"}},
	}
	inventory, message := inventoryFromZON(root, catalog)
	if message != "" {
		t.Fatalf("inventoryFromZON() error = %s", message)
	}
	if len(inventory.Characters) != 1 || inventory.Characters[0] != 1661 {
		t.Fatalf("characters = %v, want [1661]", inventory.Characters)
	}
	if len(inventory.Disks) != 1 || inventory.Disks[0].ID != 31800 || inventory.Disks[0].Slot != 6 {
		t.Fatalf("disks = %+v, want one Thunder Metal item in slot 6", inventory.Disks)
	}
}

func TestModifyAvatarSettingsUpdatesLevelMindscapeAwakeAndSkin(t *testing.T) {
	avatar := newDefaultAvatar("Harumasa")
	root := zonObject(zonField{"avatars", zonArrayOf(avatar)})
	catalog := HoyoCatalog{Characters: []CatalogItem{{ID: 1281, Name: "Harumasa"}}}
	changed, err := modifyAvatarSettings(root, catalog, 1281, 60, []uint32{12, 12, 12}, 6, 6, 128101)
	if err != nil {
		t.Fatalf("modifyAvatarSettings() error = %v", err)
	}
	if !changed {
		t.Fatal("modifyAvatarSettings() reported no changes")
	}
	if got := nodeUint(avatar.field("level")); got != 60 {
		t.Errorf("level = %d, want 60", got)
	}
	if got := nodeUint(avatar.field("rank")); got != 6 {
		t.Errorf("rank = %d, want 6", got)
	}
	if got := nodeUint(avatar.field("unlocked_mindscape")); got != 6 {
		t.Errorf("mindscape = %d, want 6", got)
	}
	if got := nodeUint(avatar.field("awake").field("level")); got != 6 {
		t.Errorf("Potential/awake level = %d, want 6", got)
	}
	if got := nodeString(avatar.field("awake").field("enabled")); got != "true" {
		t.Error("Potential/awake should be enabled for P6")
	}
	if got := nodeUint(avatar.field("skin_id")); got != 128101 {
		t.Errorf("skin ID = %d, want 128101", got)
	}
}
