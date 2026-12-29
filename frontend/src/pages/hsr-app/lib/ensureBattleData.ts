import useDetailDataStore from "@hsr/stores/detailDataStore"
import { getASEventListApi, getMOCEventListApi, getNanokaCollection, getPeakEventListApi, getPFEventListApi } from "@hsr/lib/api"
import { getQueryClient } from "@hsr/lib/queryClient"
import useUserDataStore from "@hsr/stores/userDataStore"
import { deriveOdysseyConfig } from "@hsr/helper/odysseyConfig"
import type { OdysseyDetail } from "@hsr/types"

// Export and sync await this so a config saved before the event data arrived is reconciled first.
// It shares the cache of the useFetch* hooks.
const STALE_MS = 1000 * 60 * 5

export async function ensureBattleData(mode: string): Promise<void> {
  const client = getQueryClient()
  const store = useDetailDataStore.getState()
  switch (mode.toUpperCase()) {
    case "MOC":
      store.setMapMoc(await client.fetchQuery({ queryKey: ["MOCGroupData"], queryFn: getMOCEventListApi, staleTime: STALE_MS }))
      break
    case "PF":
      store.setMapPF(await client.fetchQuery({ queryKey: ["PFGroupData"], queryFn: getPFEventListApi, staleTime: STALE_MS }))
      break
    case "AS":
      store.setMapAS(await client.fetchQuery({ queryKey: ["ASGroupData"], queryFn: getASEventListApi, staleTime: STALE_MS }))
      break
    case "PEAK":
      store.setMapPeak(await client.fetchQuery({ queryKey: ["PeakGroupData"], queryFn: getPeakEventListApi, staleTime: STALE_MS }))
      break
    case "ODYSSEY": {
      const collection = await client.fetchQuery({ queryKey: ["nanoka-collection", "odyssey"],
        queryFn: () => getNanokaCollection<OdysseyDetail>("odyssey"), staleTime: STALE_MS })
      const user = useUserDataStore.getState()
      const detail = collection.details[String(user.odyssey_config.event_id)]?.en
      if (!detail) throw new Error("No Odyssey event selected")
      const next = deriveOdysseyConfig(user.odyssey_config, detail)
      if (!next.stage_id) throw new Error("No Odyssey stage selected")
      if (next !== user.odyssey_config) user.setOdysseyConfig(next)
      break
    }
  }
}
