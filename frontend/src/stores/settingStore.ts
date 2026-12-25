import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface SettingState {
    closingOption: {
        isMinimize: boolean;
        isAsk: boolean;
    };
    setClosingOption: (newClosingOption: { isMinimize: boolean; isAsk: boolean }) => void;
}

const useSettingStore = create<SettingState>()(
    persist(
        (set) => ({
            closingOption: {
                isMinimize: false,
                isAsk: true,
            },
            setClosingOption: (newClosingOption: { isMinimize: boolean; isAsk: boolean }) => set({ closingOption: newClosingOption }),
        }),
        {
            name: "setting-storage",
            storage: createJSONStorage(() => localStorage),
            partialize: (state) => ({ closingOption: state.closingOption }),
        }
    )
);

export default useSettingStore;