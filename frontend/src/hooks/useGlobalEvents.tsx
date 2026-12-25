// useGlobalEvents.ts
import { useEffect } from "react";
import { Events } from "@wailsio/runtime";
import { toast } from "react-toastify";
import useSettingStore from "@/stores/settingStore";
import { AppService } from "@bindings/SilverWolf999-launcher/internal/app-service";
import useModalStore from "@/stores/modalStore";

export function useGlobalEvents() {
    const { setIsOpenCloseModal } = useModalStore()

    useEffect(() => {
        Events.On("window:close", async () => {
            const option = useSettingStore.getState().closingOption
            if (option.isAsk) {
                setIsOpenCloseModal(true);
                return
            } 
            if (option.isMinimize) {
                const [success, message] = await AppService.MinimizeApp()
                if (!success) toast.error(message)
            } else {
                const [success, message] = await AppService.CloseApp()
                if (!success) toast.error(message)
            }
        });

        return () => {
            Events.Off("window:close");
        };
    }, []);
}
