import { create } from "zustand";

interface GameSelectionState {
    selectedGameId: string;
    setSelectedGameId: (gameId: string) => void;
}

const useGameSelectionStore = create<GameSelectionState>((set) => ({
    selectedGameId: "StarRail",
    setSelectedGameId: (selectedGameId) => set({ selectedGameId }),
}));

export default useGameSelectionStore;
