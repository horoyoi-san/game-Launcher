import { HoyoService } from "@bindings/SilverWolf999-launcher/internal/hoyo-service/remielle";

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
) => HoyoService.ModifyCharacter(playerUID, avatarID, level, skillLevels, mindscape, potentialLevel, skinID);

export const unlockCharacter = (playerUID: number, avatarID: number) =>
    HoyoService.UnlockCharacter(playerUID, avatarID);
