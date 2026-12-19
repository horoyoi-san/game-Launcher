package hsrservice

import (
	"net"
	"testing"
)

func TestIsBlockedAddress(t *testing.T) {
	tests := []struct {
		address string
		blocked bool
	}{
		{address: "8.8.8.8", blocked: false},
		{address: "127.0.0.1", blocked: true},
		{address: "10.0.0.1", blocked: true},
		{address: "169.254.169.254", blocked: true},
		{address: "::ffff:127.0.0.1", blocked: true},
		{address: "2001:4860:4860::8888", blocked: false},
		{address: "fc00::1", blocked: true},
		{address: "2001:db8::1", blocked: true},
	}

	for _, test := range tests {
		t.Run(test.address, func(t *testing.T) {
			if got := isBlockedAddress(net.ParseIP(test.address)); got != test.blocked {
				t.Fatalf("isBlockedAddress(%q) = %t, want %t", test.address, got, test.blocked)
			}
		})
	}
}

func TestValidatePublicTargetRejectsLocalAddresses(t *testing.T) {
	for _, rawURL := range []string{
		"http://127.0.0.1",
		"http://[::1]",
		"http://localhost",
		"file:///etc/passwd",
	} {
		t.Run(rawURL, func(t *testing.T) {
			if _, err := validatePublicTarget(rawURL); err == nil {
				t.Fatalf("validatePublicTarget(%q) unexpectedly succeeded", rawURL)
			}
		})
	}
}

func TestFetchEnkaProfileValidatesUID(t *testing.T) {
	result := (&HSRService{}).FetchEnkaProfile("123abc")
	if result.OK || result.Code != "INVALID_UID" {
		t.Fatalf("unexpected result for invalid UID: %+v", result)
	}
}

func TestProxyRejectsNonPostBeforeConnecting(t *testing.T) {
	_, err := (&HSRService{}).SendDataThroughProxy(`{"serverUrl":"https://example.com","method":"GET"}`)
	if err == nil || err.Error() != "only POST requests are allowed" {
		t.Fatalf("expected POST-only validation error, got %v", err)
	}
}
