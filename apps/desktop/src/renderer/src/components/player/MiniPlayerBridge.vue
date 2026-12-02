<script setup lang="ts">
/**
 * 主窗口侧小屏桥：同步独立小屏窗口状态，处理还原导航。
 * 真正的播放只在小屏 BrowserWindow 内进行，避免双声道。
 */
import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useMiniPlayerStore, type MiniPlayerSession } from '@/stores/miniPlayer'

const router = useRouter()
const mini = useMiniPlayerStore()

let unsubClosed: (() => void) | null = null
let unsubExpand: (() => void) | null = null
let unsubUpdated: (() => void) | null = null

function syncFromPayload(payload: MiniPlayerSession) {
  mini.open({
    ...payload,
    positionSec: Math.max(0, Math.floor(payload.positionSec || 0)),
  })
}

onMounted(() => {
  const api = window.myMovie?.miniPlayer
  if (!api) return

  unsubClosed = api.onClosed(() => {
    mini.close()
  })

  unsubUpdated = api.onSessionUpdated?.((session) => {
    if (!session?.url) return
    syncFromPayload(session as MiniPlayerSession)
  })

  unsubExpand = api.onExpand((session) => {
    const s = session as MiniPlayerSession
    const t = Math.max(0, Math.floor(s.positionSec || 0))
    mini.close()
    void router.push({
      path: `/play/${s.sourceKey}/${s.vodId}`,
      query: {
        ep: String(s.episodeIndex),
        line: String(s.lineIndex),
        t: String(t),
      },
    })
  })
})

onBeforeUnmount(() => {
  unsubClosed?.()
  unsubExpand?.()
  unsubUpdated?.()
})
</script>

<template>
  <!-- 无 UI：仅桥接 IPC -->
  <span class="mini-bridge" aria-hidden="true" />
</template>

<style scoped>
.mini-bridge {
  display: none;
}
</style>
