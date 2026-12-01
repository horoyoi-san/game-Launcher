package fsService

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type GameBackgroundMedia struct {
	GameID    string   `json:"gameId"`
	Biz       string   `json:"biz"`
	VideoURLs []string `json:"videoUrls"`
	ImageURLs []string `json:"imageUrls"`
	ThemeURLs []string `json:"themeUrls"`
}

type gameBackgroundResponse struct {
	RetCode int    `json:"retcode"`
	Message string `json:"message"`
	Data    struct {
		GameInfoList []struct {
			Game struct {
				ID  string `json:"id"`
				Biz string `json:"biz"`
			} `json:"game"`
			Backgrounds []struct {
				Video *struct {
					URL string `json:"url"`
				} `json:"video"`
				Background *struct {
					URL string `json:"url"`
				} `json:"background"`
				Theme *struct {
					URL string `json:"url"`
				} `json:"theme"`
			} `json:"backgrounds"`
		} `json:"game_info_list"`
	} `json:"data"`
}

func gameBackgroundURL(region, launcherID, language string) (string, error) {
	requestURL, err := gameArtworkURL([]string{"all"}, region, launcherID)
	if err != nil {
		return "", err
	}
	apiURL, err := url.Parse(requestURL)
	if err != nil {
		return "", fmt.Errorf("invalid game background endpoint: %w", err)
	}
	apiURL.Path = strings.TrimSuffix(apiURL.Path, "getGames") + "getAllGameBasicInfo"
	query := apiURL.Query()
	query.Set("game_id", "")
	if language != "" {
		query.Set("language", language)
	}
	apiURL.RawQuery = query.Encode()
	return apiURL.String(), nil
}

func parseGameBackgroundMedia(data []byte) ([]GameBackgroundMedia, error) {
	var payload gameBackgroundResponse
	if err := json.Unmarshal(data, &payload); err != nil {
		return nil, fmt.Errorf("could not decode game background response: %w", err)
	}
	if payload.RetCode != 0 {
		return nil, fmt.Errorf("game background API error %d: %s", payload.RetCode, payload.Message)
	}

	mediaByGame := make(map[string]int, len(payload.Data.GameInfoList))
	media := make([]GameBackgroundMedia, 0, len(payload.Data.GameInfoList))
	for _, gameInfo := range payload.Data.GameInfoList {
		key := gameInfo.Game.ID
		if key == "" {
			key = gameInfo.Game.Biz
		}
		index, found := mediaByGame[key]
		if !found {
			index = len(media)
			mediaByGame[key] = index
			media = append(media, GameBackgroundMedia{
				GameID:    gameInfo.Game.ID,
				Biz:       gameInfo.Game.Biz,
				VideoURLs: make([]string, 0),
				ImageURLs: make([]string, 0),
				ThemeURLs: make([]string, 0),
			})
		}
		for _, background := range gameInfo.Backgrounds {
			if background.Video != nil {
				media[index].VideoURLs = appendUniqueURL(media[index].VideoURLs, background.Video.URL)
			}
			if background.Background != nil {
				media[index].ImageURLs = appendUniqueURL(media[index].ImageURLs, background.Background.URL)
			}
			if background.Theme != nil {
				media[index].ThemeURLs = appendUniqueURL(media[index].ThemeURLs, background.Theme.URL)
			}
		}
	}
	return media, nil
}

func (f *FSService) GetAllGameBackgroundMedia(region, launcherID, language string) ([]GameBackgroundMedia, error) {
	requestURL, err := gameBackgroundURL(region, launcherID, language)
	if err != nil {
		return nil, err
	}

	client := &http.Client{Timeout: 20 * time.Second}
	response, err := client.Get(requestURL)
	if err != nil {
		return nil, fmt.Errorf("could not load game backgrounds: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return nil, fmt.Errorf("game background API returned %s", response.Status)
	}

	body, err := io.ReadAll(response.Body)
	if err != nil {
		return nil, fmt.Errorf("could not read game background response: %w", err)
	}
	return parseGameBackgroundMedia(body)
}

func appendUniqueURL(urls []string, candidate string) []string {
	if candidate == "" {
		return urls
	}
	for _, existing := range urls {
		if existing == candidate {
			return urls
		}
	}
	return append(urls, candidate)
}
