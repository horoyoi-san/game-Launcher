"use client";

import RelicMakerPage from "@hsr/components/relicMakerPage";
import { NeedRelic } from "@hsr/components/requireData";

export default function RelicMakerRoute() {
    return (
        <NeedRelic variant="page">
            <RelicMakerPage />
        </NeedRelic>
    );
}
