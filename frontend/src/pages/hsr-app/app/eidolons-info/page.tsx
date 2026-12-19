"use client"
import EidolonsInfo from "@hsr/components/eidolonsInfo";
import { NeedAvatarDetail } from "@hsr/components/requireData";
export default function EidolonsInfoPage() {
  return (
    <div className="w-full">
      <NeedAvatarDetail variant="page">
        <EidolonsInfo/>
      </NeedAvatarDetail>
    </div>
  );
}
