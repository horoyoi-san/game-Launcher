package fsService

import "testing"

func TestArchivedBackgroundFilename(t *testing.T) {
	tests := []struct {
		region string
		source string
		want   string
	}{
		{"OS", "game", "hyp_os_games.json"},
		{"CN", "game", "hyp_cn_games.json"},
		{"OS", "launcher", "hyp_os_game_basic_info.json"},
		{"CN", "launcher", "hyp_cn_game_basic_info.json"},
	}
	for _, test := range tests {
		got, err := archivedBackgroundFilename(test.region, test.source)
		if err != nil || got != test.want {
			t.Errorf("archivedBackgroundFilename(%q, %q) = (%q, %v), want %q", test.region, test.source, got, err, test.want)
		}
	}
	if _, err := archivedBackgroundFilename("EU", "game"); err == nil {
		t.Fatal("unsupported region should return an error")
	}
	if _, err := archivedBackgroundFilename("CN", "theme"); err == nil {
		t.Fatal("unsupported source should return an error")
	}
}
