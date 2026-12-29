import { FSService } from "@bindings/SilverWolf999-launcher/internal/fs-service";

const alternateExecutables: Record<string, string[]> = {
  Genshin: ["YuanShen.exe"],
  Zenless: ["ZenlessZoneZeroBeta.exe"],
};

export async function findGameExecutable(gameId: string, folder: string, preferred: string): Promise<string> {
  if (!folder || !preferred) return "";
  const absolute = /^[a-zA-Z]:[\\/]/.test(folder) || folder.startsWith("\\\\") || folder.startsWith("/");
  const root = absolute ? folder : await FSService.Join(await FSService.GetLauncherDir(), folder);
  const names = [...new Set([preferred, ...(alternateExecutables[gameId] ?? [])])];
  for (const name of names) {
    const path = await FSService.Join(root, name);
    if (await FSService.FileExists(path)) return path;
  }
  return "";
}
