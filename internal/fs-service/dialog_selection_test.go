package fsService

import (
	"errors"
	"testing"
)

func TestDialogSelection(t *testing.T) {
	path, err := dialogSelection("game.exe", nil)
	if path != "game.exe" || err != nil {
		t.Fatalf("selection = %q, %v", path, err)
	}
	path, err = dialogSelection("", errors.New("cancelled by user"))
	if path != "" || err != nil {
		t.Fatalf("cancel = %q, %v", path, err)
	}
	failure := errors.New("dialog unavailable")
	_, err = dialogSelection("", failure)
	if !errors.Is(err, failure) {
		t.Fatalf("expected dialog error, got %v", err)
	}
}
