package kafka

import (
	"os"
	"path/filepath"
	"testing"
)

func useKafkaRepoRoot(t *testing.T) {
	t.Helper()
	workingDirectory, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	root := filepath.Clean(filepath.Join(workingDirectory, "..", "..", ".."))
	if err := os.Chdir(root); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := os.Chdir(workingDirectory); err != nil {
			t.Errorf("restore working directory: %v", err)
		}
	})
}

func requireKafkaTextMap(t *testing.T) {
	t.Helper()
	if _, err := os.Stat(filepath.Join("server", "kafka", "assets", "textmap.bin")); os.IsNotExist(err) {
		t.Skip("requires the Kafka server textmap at server/kafka/assets/textmap.bin")
	} else if err != nil {
		t.Fatal(err)
	}
}

func TestEquipmentNodeAcceptsPENSubstat(t *testing.T) {
	useKafkaRepoRoot(t)
	requireKafkaTextMap(t)
	disk, err := equipmentNode(
		CatalogItem{ID: 32800, Name: "Branch & Blade Song"},
		4,
		1,
		11103,
		[]uint32{12103, 13103, 20103, 23203},
		[]uint32{1, 1, 1, 1},
	)
	if err != nil {
		t.Fatalf("equipmentNode() rejected PEN substat: %v", err)
	}
	if got := nodeString(disk.field("id").field("name")); got != "Branch & Blade Song [1]" {
		t.Fatalf("equipment name = %q, want Cecilia's canonical slot name", got)
	}
	property := disk.field("sub_properties").field("4")
	if got := nodeString(property.field("key")); got != "PEN" {
		t.Fatalf("PEN substat name = %q, want PEN", got)
	}
}

func TestKafkaEquipmentNameUsesCeciliaTextMap(t *testing.T) {
	name, err := kafkaEquipmentNameFromTextMap("Wuthering Salon", 5, []byte("Item_Equipment_33945_name\x00Wuthering Salon [5]\x00"))
	if err != nil || name != "Wuthering Salon [5]" {
		t.Fatalf("Kafka equipment name = %q, want Wuthering Salon [5]", name)
	}
	useKafkaRepoRoot(t)
	requireKafkaTextMap(t)
	name, err = kafkaEquipmentName("Wuthering Salon", 5)
	if err != nil || name != "Wuthering Salon [5]" {
		t.Fatalf("real Kafka text map name = %q, want Wuthering Salon [5] (err %v)", name, err)
	}
}

func TestKafkaMainStatSlotsMatchCatalog(t *testing.T) {
	for _, slot := range []uint32{4, 5, 6} {
		if !diskMainStatAllowedInSlot(11102, slot) {
			t.Errorf("HP%% main stat 11102 should be allowed in slot %d", slot)
		}
	}
	if diskMainStatAllowedInSlot(11102, 3) {
		t.Error("HP%% main stat 11102 should not be allowed in slot 3")
	}
	if !diskMainStatAllowedInSlot(11103, 1) || diskMainStatAllowedInSlot(11103, 4) {
		t.Error("flat HP main stat 11103 should only be allowed in slot 1")
	}
}

func TestAddOrEquipDisksAcceptsPENSubstat(t *testing.T) {
	useKafkaRepoRoot(t)
	requireKafkaTextMap(t)
	root := zonObject()
	catalog := HoyoCatalog{Disks: []CatalogItem{{ID: 32800, Name: "Branch & Blade Song"}}}
	changed, err := addOrEquipDisks(
		root,
		catalog,
		0,
		[]uint32{32800},
		[]uint32{4},
		[]uint32{1},
		[]uint32{11103},
		[][]uint32{{12103, 13103, 20103, 23203}},
		[][]uint32{{1, 1, 1, 1}},
	)
	if err != nil {
		t.Fatalf("addOrEquipDisks() rejected PEN substat: %v", err)
	}
	if !changed || len(nodeItems(root.field("equipment_undressed"))) != 1 {
		t.Fatal("expected one Drive Disc to be added to the Kafka inventory")
	}
}
