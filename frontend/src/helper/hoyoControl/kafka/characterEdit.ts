import { HoyoService } from "@bindings/SilverWolf999-launcher/internal/hoyo-service/kafka";

export const deleteCharacterSave = (playerUID: number, avatarID: number) =>
    HoyoService.DeleteCharacterSave(playerUID, avatarID);

export const deleteAllCharactersSave = (playerUID: number, keepAvatarID: number) =>
    HoyoService.DeleteAllCharactersSave(playerUID, keepAvatarID);

export const modifyCharacter = (
    playerUID: number,
    avatarID: number,
    level: number,
    skillLevels: number[],
    mindscape: number,
    potentialLevel: number,
    skinID: number,
) => {
    // Cecilia doesn't store skill levels in the UID file. Send an empty update
    // for them so unsupported values don't cancel the level/M/P/skin edit.
    void skillLevels;
    return HoyoService.ModifyCharacter(playerUID, avatarID, level, [0, 0, 0, 0, 0, 0, 0], mindscape, potentialLevel, skinID);
};

export const unlockCharacter = (playerUID: number, avatarID: number) =>
    HoyoService.UnlockCharacter(playerUID, avatarID);
