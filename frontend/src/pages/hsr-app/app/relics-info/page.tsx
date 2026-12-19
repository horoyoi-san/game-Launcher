"use client";

import RelicsInfo from "@hsr/components/relicsInfo";
import { NeedLightconeAndRelic } from "@hsr/components/requireData";

export default function RelicsInfoPage() {
  return (
    <div className="w-full">
      <NeedLightconeAndRelic variant="page">
        <RelicsInfo></RelicsInfo>
      </NeedLightconeAndRelic>
    </div>
  );
}
