package fsService

import (
	"net/url"
	"testing"
)

func TestGameBackgroundURL(t *testing.T) {
	tests := []struct {
		name       string
		region     string
		launcherID string
		language   string
		wantHost   string
		wantLang   string
	}{
		{
			name:       "global release",
			region:     "OSREL",
			launcherID: "VYTpXlbWo8",
			language:   "ja-jp",
			wantHost:   "sg-hyp-api.hoyoverse.com",
			wantLang:   "ja-jp",
		},
		{
			name:       "China release",
			region:     "CNREL",
			launcherID: "jGHBHlcOq1",
			language:   "zh-cn",
			wantHost:   "hyp-api.mihoyo.com",
			wantLang:   "zh-cn",
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			requestURL, err := gameBackgroundURL(test.region, test.launcherID, test.language)
			if err != nil {
				t.Fatalf("gameBackgroundURL() error = %v", err)
			}
			parsedURL, err := url.Parse(requestURL)
			if err != nil {
				t.Fatalf("url.Parse() error = %v", err)
			}
			if parsedURL.Host != test.wantHost {
				t.Errorf("host = %q, want %q", parsedURL.Host, test.wantHost)
			}
			if parsedURL.Path != "/hyp/hyp-connect/api/getAllGameBasicInfo" {
				t.Errorf("path = %q, want getAllGameBasicInfo API path", parsedURL.Path)
			}
			if got := parsedURL.Query().Get("game_id"); got != "" {
				t.Errorf("game_id = %q, want blank to request all games", got)
			}
			if _, ok := parsedURL.Query()["game_id"]; !ok {
				t.Error("game_id query parameter is missing")
			}
			if got := parsedURL.Query().Get("launcher_id"); got != test.launcherID {
				t.Errorf("launcher_id = %q, want %q", got, test.launcherID)
			}
			if got := parsedURL.Query().Get("language"); got != test.wantLang {
				t.Errorf("language = %q, want %q", got, test.wantLang)
			}
		})
	}
}

func TestParseGameBackgroundMediaCollectsAllSlots(t *testing.T) {
	response := []byte(`{
		"retcode": 0,
		"data": {"game_info_list": [{
			"game": {"id": "gopR6Cufr3", "biz": "hk4e_global"},
			"backgrounds": [
				{"video": {"url": "https://cdn.example/intro.webm"}, "background": {"url": "https://cdn.example/intro.webp"}, "theme": {"url": "https://cdn.example/theme.webp"}},
				{"video": {"url": "https://cdn.example/second.webm"}, "background": {"url": "https://cdn.example/second.webp"}},
				{"video": {"url": "https://cdn.example/intro.webm"}}
			]
		}]}
	}`)

	media, err := parseGameBackgroundMedia(response)
	if err != nil {
		t.Fatalf("parseGameBackgroundMedia() error = %v", err)
	}
	if len(media) != 1 {
		t.Fatalf("len(media) = %d, want 1", len(media))
	}
	if media[0].GameID != "gopR6Cufr3" || media[0].Biz != "hk4e_global" {
		t.Errorf("game identity = (%q, %q), want (%q, %q)", media[0].GameID, media[0].Biz, "gopR6Cufr3", "hk4e_global")
	}
	if len(media[0].VideoURLs) != 2 {
		t.Errorf("len(videoUrls) = %d, want 2", len(media[0].VideoURLs))
	}
	if len(media[0].ImageURLs) != 2 {
		t.Errorf("len(imageUrls) = %d, want 2 (background slots only; exclude theme)", len(media[0].ImageURLs))
	}
	if len(media[0].ThemeURLs) != 1 || media[0].ThemeURLs[0] != "https://cdn.example/theme.webp" {
		t.Errorf("themeUrls = %v, want the theme asset separately", media[0].ThemeURLs)
	}
}
