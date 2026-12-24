package constant

const ProxyGitUrl = "https://gist.githubusercontent.com/horoyoi-san/87f26bc84cf32eab93d6f6d08f0d0f43/raw/9bf50c60edf2b527af4ac2bda31e7e0793fb73ff/ps.json"
const ServerGitUrl = "https://git.kain.io.vn/api/v1/repos/Firefly-Shelter/FireflyGo_Local_Archive/releases"
const LauncherManifestURL = "https://github.com/horoyoi-san/Hoyo/releases/download/Sophon.Downloader/latest.json"
const DiffUpdaterGitUrl = "https://github.com/horoyoi-san/Hoyo/releases/download/Sophon.Downloader/diff.zip"
const ServerStorageUrl = "./server"
const ServerZipFile = "prebuild_win_x86.zip"
const RemielleRepositoryURL = "https://git.xeondev.com/remielle/remielle.git"
const RemielleBranch = "0.1.x"
const RemielleServerVersion = "remielle-0.1.x"
const RemielleStorageDir = "./server/remielle"
const ZigDownloadURL = "https://ziglang.org/download/0.16.0/zig-x86_64-windows-0.16.0.zip"
const ZigArchiveFile = "zig-x86_64-windows-0.16.0.zip"
const ZigStorageDir = "./server/zig"
const ZigExecutable = "./server/zig/zig-x86_64-windows-0.16.0/zig.exe"
const KafkaRepositoryURL = "https://git.xeondev.com/CovenantOfDayat/storyteller.git"
const KafkaBranch = "kiddo"
const KafkaStorageDir = "./server/kafka"
const KafkaZigDownloadURL = "https://ziglang.org/download/0.17.1/zig-x86_64-windows-0.17.1.zip"
const KafkaZigArchiveFile = "zig-x86_64-windows-0.17.1.zip"
const KafkaZigStorageDir = "./server/zig/zig-x86_64-windows-0.17.1"
const KafkaZigExecutable = "./server/zig/zig-x86_64-windows-0.17.1/zig.exe"
const NAPPatchSunbringerURL = "https://github.com/horoyoi-san/Hoyo/releases/download/nap/Sunbringer.exe"
const NAPPatchCovenantDLLURL = "https://github.com/horoyoi-san/Hoyo/releases/download/nap/Roscaelifer.dll"
const NAPPatchKafkaURL = "https://github.com/horoyoi-san/Hoyo/releases/download/nap/Kafka.exe"
const NAPPatchUnknownRealmDLLURL = "https://github.com/horoyoi-san/Hoyo/releases/download/nap/Unknown_Realm.dll"
const NAPPatchSunbringerManifestURL = "https://github.com/horoyoi-san/Hoyo/releases/download/nap/Sunbringer-patch-latest.json"
const NAPPatchKafkaManifestURL = "https://github.com/horoyoi-san/Hoyo/releases/download/nap/Kafka-patch-latest.json"
const NAPPatchReleaseAPIURL = "https://api.github.com/repos/horoyoi-san/Hoyo/releases/tags/nap"
const NAPPatchStorageUrl = "./patch"
const NAPServerExecutable = "gameserver.exe"
const NAPSDKServerExecutable = "sdkserver.exe"
const HKRPGServerDownloadURL = "https://github.com/horoyoi-san/Hoyo/releases/download/hkrpg/prebuilt-win64.zip"
const HKRPGServerManifestURL = "https://github.com/horoyoi-san/Hoyo/releases/download/hkrpg/server-latest.json"
const HKRPGServerArchiveFile = "prebuilt-win64.zip"
const HKRPGProxyDownloadURL = "https://github.com/horoyoi-san/Hoyo/releases/download/hkrpg/proxy.7z"
const HKRPGProxyArchiveFile = "proxy.7z"
const HKRPGPatchLauncherURL = "https://github.com/horoyoi-san/Hoyo/releases/download/hkrpg/launcher.exe"
const HKRPGPatchDLLURL = "https://github.com/horoyoi-san/Hoyo/releases/download/hkrpg/hkrpg.dll"
const HKRPGPatchStorageUrl = "./patch"
const ProxyStorageUrl = "./proxy"
const HKRPGServerExecutable = "gameserver.exe"
const HKRPGSDKServerExecutable = "sdkserver.exe"
const LauncherDownloadURL = "https://github.com/horoyoi-san/Hoyo/releases/download/Sophon.Downloader/SilverWolf999-launcher.exe"
const TempUrl = "./temp"

var CurrentLauncherVersion = "1.0.0"

type ToolFile string

const (
	Tool7zaExe     ToolFile = "bin/7za.exe"
	Tool7zaDLL     ToolFile = "bin/7za.dll"
	Tool7zxaDLL    ToolFile = "bin/7zxa.dll"
	ToolHPatchzExe ToolFile = "bin/hpatchz.exe"
	ToolZiftExe    ToolFile = "bin/zift.exe"
)

var RequiredFiles = map[ToolFile]string{
	Tool7zaExe:     "assets/7za.exe",
	Tool7zaDLL:     "assets/7za.dll",
	Tool7zxaDLL:    "assets/7zxa.dll",
	ToolHPatchzExe: "assets/hpatchz.exe",
	ToolZiftExe:    "assets/zift.exe",
}

func (t ToolFile) GetEmbedPath() string {
	return RequiredFiles[t]
}

func (t ToolFile) String() string {
	return string(t)
}
