package main

import (
	"embed"
	_ "embed"

	appService "SilverWolf999-launcher/internal/app-service"
	fsService "SilverWolf999-launcher/internal/fs-service"
	gitService "SilverWolf999-launcher/internal/git-service"
	hkrpgService "SilverWolf999-launcher/internal/hkrpg-service"

	"log"
	"os"
	"path/filepath"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed all:assets
var embeddedAssets embed.FS

func main() {
	hkrpg := &hkrpgService.HkrpgService{}
	defer hkrpg.Stop()

	// Remove old executable
	exePath, err := os.Executable()
	if err == nil {
		dir := filepath.Dir(exePath)
		base := filepath.Base(exePath)
		oldPath := filepath.Join(dir, "."+base+".old")

		log.Println("Old executable path:", oldPath)
		os.Remove(oldPath)
	}
	// Create application
	app := application.New(application.Options{
		Name:        "SilverWolf999-launcher",
		Description: "SilverWolf999 Launcher - Horoyoi-san",
		Services: []application.Service{
			application.NewService(&fsService.FSService{}),
			application.NewService(&gitService.GitService{}),
			application.NewService(&appService.AppService{}),
			application.NewService(hkrpg),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
	})

	// Create window
	window := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title: "SilverWolf999 Launcher - Horoyoi-san",
		Mac: application.MacWindow{
			InvisibleTitleBarHeight: 50,
			Backdrop:                application.MacBackdropTranslucent,
			TitleBar:                application.MacTitleBarHiddenInset,
		},
		BackgroundColour: application.NewRGB(0, 0, 0),
		Width:            1280,
		Height:           720,
		URL:              "/",
		DevToolsEnabled:  true,
		Frameless:        true,
		DisableResize:    true,
	})

	iconBytes, _ := embeddedAssets.ReadFile("assets/appicon.png")
	systemTray := app.SystemTray.New()
	systemTray.SetIcon(iconBytes)
	systemTray.SetTooltip("SilverWolf999 Launcher")

	// Attach the window to the system tray
	menu := application.NewMenu()
	menu.Add("Open").OnClick(func(ctx *application.Context) {
		window.Show()
	})
	menu.Add("Quit").OnClick(func(ctx *application.Context) {
		app.Quit()
	})

	systemTray.SetMenu(menu)

	window.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		app.Event.Emit("window:close")
		e.Cancel()
	})

	err = app.Run()
	if err != nil {
		hkrpg.Stop()
		log.Fatal(err)
	}
}
