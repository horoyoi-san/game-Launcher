"use client";

import RelicPickerPage from "@hsr/components/relicPicker";
import { NeedRelic } from "@hsr/components/requireData";

export default function RelicPickerRoute() {
    return (
        <NeedRelic variant="page">
            <RelicPickerPage />
        </NeedRelic>
    );
}
