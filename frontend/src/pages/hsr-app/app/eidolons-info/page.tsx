"use client"
import EidolonsInfo from "@hsr/components/eidolonsInfo";
import { NeedAvatarDetail } from "@hsr/components/requireData";
export default function EidolonsInfoPage() {
  return (
    <div className="h-full min-h-0 w-full">
      <NeedAvatarDetail variant="page">
        <EidolonsInfo/>
      </NeedAvatarDetail>
    </div>
  );
}
