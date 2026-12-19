"use client"

import ShowCaseInfo from "@hsr/components/showcaseCard"
import { NeedAvatarDetail, NeedLightconeAndRelic } from "@hsr/components/requireData"

export default function ShowcaseCard() {
    return (
        <div>
            <NeedLightconeAndRelic variant="page">
                <NeedAvatarDetail variant="page">
                    <ShowCaseInfo />
                </NeedAvatarDetail>
            </NeedLightconeAndRelic>
        </div>
    )
}
