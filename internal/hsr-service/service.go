package hsrservice

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	enkanetworkURL        = "https://enka.network/api/hsr/uid/"
	enkanetworkUserAgent  = "SilverWolf999-launcher/1.0"
	maxEnkaResponseBytes  = 4 << 20
	maxProxyRequestBytes  = 1 << 20
	maxProxyResponseBytes = 8 << 20
)

type HSRService struct{}

type EnkaProfileResult struct {
	OK      bool           `json:"ok"`
	TTL     int64          `json:"ttl,omitempty"`
	Data    map[string]any `json:"data,omitempty"`
	Code    string         `json:"code,omitempty"`
	Message string         `json:"message,omitempty"`
}

func enkaFailure(code, message string) EnkaProfileResult {
	return EnkaProfileResult{OK: false, Code: code, Message: message}
}

func (s *HSRService) FetchEnkaProfile(uid string) EnkaProfileResult {
	uid = strings.TrimSpace(uid)
	if len(uid) < 8 || len(uid) > 10 {
		return enkaFailure("INVALID_UID", "Invalid UID")
	}
	for _, digit := range uid {
		if digit < '0' || digit > '9' {
			return enkaFailure("INVALID_UID", "Invalid UID")
		}
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, enkanetworkURL+uid, nil)
	if err != nil {
		return enkaFailure("NETWORK", "Could not create Enka request")
	}
	request.Header.Set("User-Agent", enkanetworkUserAgent)
	request.Header.Set("Accept", "application/json")

	client := &http.Client{
		Timeout: 15 * time.Second,
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	response, err := client.Do(request)
	if err != nil {
		return enkaFailure("NETWORK", "Could not reach Enka")
	}
	defer response.Body.Close()

	body, err := io.ReadAll(io.LimitReader(response.Body, maxEnkaResponseBytes+1))
	if err != nil || len(body) > maxEnkaResponseBytes {
		return enkaFailure("UPSTREAM", "Enka returned an invalid response")
	}

	var upstream map[string]any
	if err := json.Unmarshal(body, &upstream); err != nil {
		upstream = nil
	}
	message, _ := upstream["error"].(string)

	switch response.StatusCode {
	case http.StatusOK:
		if upstream == nil {
			return enkaFailure("UPSTREAM", "Enka returned an unexpected payload")
		}
		if _, ok := upstream["detailInfo"].(map[string]any); !ok {
			return enkaFailure("UPSTREAM", "Enka returned an unexpected payload")
		}
		ttl, _ := upstream["ttl"].(float64)
		return EnkaProfileResult{OK: true, TTL: int64(ttl), Data: upstream}
	case http.StatusBadRequest:
		return enkaFailure("INVALID_UID", fallbackMessage(message, "Invalid UID"))
	case http.StatusNotFound:
		return enkaFailure("NOT_FOUND", fallbackMessage(message, "Player not found"))
	case http.StatusFailedDependency:
		return enkaFailure("NOT_READY", fallbackMessage(message, "Game maintenance or data not ready"))
	case http.StatusTooManyRequests:
		return enkaFailure("RATE_LIMIT", fallbackMessage(message, "Rate limited by Enka"))
	default:
		return enkaFailure("UPSTREAM", fallbackMessage(message, fmt.Sprintf("Enka responded with %d", response.StatusCode)))
	}
}

func fallbackMessage(message, fallback string) string {
	if strings.TrimSpace(message) != "" {
		return message
	}
	return fallback
}

func (s *HSRService) SendDataThroughProxy(encodedPayload string) (string, error) {
	if len(encodedPayload) == 0 || len(encodedPayload) > maxProxyRequestBytes {
		return "", errors.New("request body is empty or too large")
	}

	var payload map[string]json.RawMessage
	if err := json.Unmarshal([]byte(encodedPayload), &payload); err != nil || payload == nil {
		return "", errors.New("request body must be a JSON object")
	}
	var targetValue, methodValue string
	if err := json.Unmarshal(payload["serverUrl"], &targetValue); err != nil || strings.TrimSpace(targetValue) == "" {
		return "", errors.New("missing serverUrl")
	}
	if err := json.Unmarshal(payload["method"], &methodValue); err != nil || strings.ToUpper(methodValue) != http.MethodPost {
		return "", errors.New("only POST requests are allowed")
	}
	target, err := validatePublicTarget(targetValue)
	if err != nil {
		return "", err
	}

	delete(payload, "serverUrl")
	delete(payload, "method")
	requestBody, err := json.Marshal(payload)
	if err != nil {
		return "", fmt.Errorf("could not encode request: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, target.String(), bytes.NewReader(requestBody))
	if err != nil {
		return "", fmt.Errorf("invalid target URL: %w", err)
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Accept", "application/json")

	client := &http.Client{
		Timeout: 15 * time.Second,
		Transport: &http.Transport{
			Proxy:       nil,
			DialContext: guardedDialContext,
		},
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	response, err := client.Do(request)
	if err != nil {
		return "", fmt.Errorf("proxy request failed: %w", err)
	}
	defer response.Body.Close()

	body, err := io.ReadAll(io.LimitReader(response.Body, maxProxyResponseBytes+1))
	if err != nil {
		return "", fmt.Errorf("could not read upstream response: %w", err)
	}
	if len(body) > maxProxyResponseBytes {
		return "", errors.New("upstream response is too large")
	}
	if response.StatusCode >= 300 && response.StatusCode < 400 {
		return "", errors.New("upstream attempted a redirect that was not followed")
	}
	if response.StatusCode >= 400 {
		return "", fmt.Errorf("upstream returned HTTP %d: %s", response.StatusCode, strings.TrimSpace(string(body)))
	}
	if len(body) == 0 {
		return `{"message":""}`, nil
	}
	return string(body), nil
}

func validatePublicTarget(rawURL string) (*url.URL, error) {
	target, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || target.Host == "" || target.User != nil || target.Fragment != "" {
		return nil, errors.New("invalid target URL")
	}
	if target.Scheme != "http" && target.Scheme != "https" {
		return nil, fmt.Errorf("protocol %q is not allowed", target.Scheme)
	}

	hostname := strings.TrimSuffix(strings.ToLower(target.Hostname()), ".")
	if hostname == "" || hostname == "localhost" ||
		strings.HasSuffix(hostname, ".localhost") ||
		strings.HasSuffix(hostname, ".local") ||
		strings.HasSuffix(hostname, ".internal") {
		return nil, errors.New("connection to private or internal addresses is not allowed")
	}
	if ip := net.ParseIP(hostname); ip != nil {
		if isBlockedAddress(ip) {
			return nil, errors.New("connection to private or internal addresses is not allowed")
		}
		return target, nil
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	addresses, err := net.DefaultResolver.LookupIPAddr(ctx, hostname)
	if err != nil || len(addresses) == 0 {
		return nil, errors.New("could not resolve target host")
	}
	for _, address := range addresses {
		if isBlockedAddress(address.IP) {
			return nil, errors.New("connection to private or internal addresses is not allowed")
		}
	}
	return target, nil
}

func guardedDialContext(ctx context.Context, network, address string) (net.Conn, error) {
	hostname, port, err := net.SplitHostPort(address)
	if err != nil {
		return nil, err
	}
	if ip := net.ParseIP(strings.Trim(hostname, "[]")); ip != nil {
		if isBlockedAddress(ip) {
			return nil, errors.New("connection to private or internal addresses is not allowed")
		}
		return (&net.Dialer{Timeout: 10 * time.Second}).DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
	}

	addresses, err := net.DefaultResolver.LookupIPAddr(ctx, hostname)
	if err != nil || len(addresses) == 0 {
		return nil, errors.New("could not resolve target host")
	}
	for _, candidate := range addresses {
		if isBlockedAddress(candidate.IP) {
			return nil, errors.New("connection to private or internal addresses is not allowed")
		}
	}
	dialer := &net.Dialer{Timeout: 10 * time.Second}
	var lastError error
	for _, candidate := range addresses {
		connection, dialError := dialer.DialContext(ctx, network, net.JoinHostPort(candidate.IP.String(), port))
		if dialError == nil {
			return connection, nil
		}
		lastError = dialError
	}
	return nil, lastError
}

func isBlockedAddress(ip net.IP) bool {
	if ip == nil {
		return true
	}
	if ipv4 := ip.To4(); ipv4 != nil {
		blockedNetworks := []string{
			"0.0.0.0/8",
			"10.0.0.0/8",
			"100.64.0.0/10",
			"127.0.0.0/8",
			"169.254.0.0/16",
			"172.16.0.0/12",
			"192.0.0.0/24",
			"192.0.2.0/24",
			"192.168.0.0/16",
			"198.18.0.0/15",
			"198.51.100.0/24",
			"203.0.113.0/24",
			"224.0.0.0/4",
			"240.0.0.0/4",
		}
		for _, network := range blockedNetworks {
			_, subnet, _ := net.ParseCIDR(network)
			if subnet.Contains(ipv4) {
				return true
			}
		}
		return false
	}

	if !ip.IsGlobalUnicast() || ip.IsPrivate() || ip.IsLoopback() || ip.IsLinkLocalUnicast() || ip.IsMulticast() {
		return true
	}
	if !ip.IsGlobalUnicast() || ip[0]&0xe0 != 0x20 {
		return true
	}
	_, documentationRange, _ := net.ParseCIDR("2001:db8::/32")
	return documentationRange.Contains(ip)
}
