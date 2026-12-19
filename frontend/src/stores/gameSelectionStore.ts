import { create } from "zustand";

interface GameSelectionState {
    selectedLibraryGameId: string;
    selectedToolsGameId: string;
    selectedSystemsGameId: string;
    setSelectedLibraryGameId: (gameId: string) => void;
    setSelectedToolsGameId: (gameId: string) => void;
    setSelectedSystemsGameId: (gameId: string) => void;
}

const useGameSelectionStore = create<GameSelectionState>((set) => ({
    selectedLibraryGameId: "StarRail",
    selectedToolsGameId: "Zenless",
    selectedSystemsGameId: "Zenless",
    setSelectedLibraryGameId: (selectedLibraryGameId) => set({ selectedLibraryGameId }),
    setSelectedToolsGameId: (selectedToolsGameId) => set({ selectedToolsGameId }),
    setSelectedSystemsGameId: (selectedSystemsGameId) => set({ selectedSystemsGameId }),
}));

export default useGameSelectionStore;
