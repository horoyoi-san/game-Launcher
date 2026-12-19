package kafka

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

type SaveInventory struct {
	Characters []uint32            `json:"characters"`
	Weapons    []SaveInventoryItem `json:"weapons"`
	Disks      []SaveInventoryItem `json:"disks"`
}

type SaveInventoryItem struct {
	UID                uint32   `json:"uid"`
	ID                 uint32   `json:"id"`
	Level              uint32   `json:"level"`
	Rank               uint32   `json:"rank"`
	Refinement         uint32   `json:"refinement,omitempty"`
	Slot               uint32   `json:"slot,omitempty"`
	SetID              uint32   `json:"setId,omitempty"`
	EquippedToAgentIDs []uint32 `json:"equippedToAgentIds,omitempty"`
}
