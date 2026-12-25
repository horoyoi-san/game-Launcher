import { AppService } from "@bindings/SilverWolf999-launcher/internal/app-service";
import { GitService } from "@bindings/SilverWolf999-launcher/internal/git-service";

export async function CheckUpdateLauncher(): Promise<{ isUpdate: boolean; isExists: boolean; version: string }> {
    const [currentOk, currentVersion] = await AppService.GetCurrentLauncherVersion()
    if (!currentOk) {
        throw new Error("Unable to read the current launcher version")
    }
    if (currentVersion === "Development") {
        return { isUpdate: false, isExists: false, version: currentVersion }
    }

    const [latestOk, latestVersion, latestError] = await GitService.GetLatestLauncherVersion()
    if (!latestOk) {
        throw new Error(latestError || "Unable to check for launcher updates")
    }

    const isUpdate = latestVersion !== currentVersion
    return { isUpdate, isExists: true, version: latestVersion }
}
