<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import XgPlayer from '@/components/player/XgPlayer.vue'
import type { MiniPlayerSession } from '@/stores/miniPlayer'

const session = ref<MiniPlayerSession | null>(null)
const playerEpoch = ref(0)
const startAt = ref(0)
let lastReport = 0
let unsubSession: (() => void) | null = null

const autoPlayNext = computed(() => localStorage.getItem('autoPlayNext') !== '0')

const episodeName = computed(() => {
  const s = session.value
  if (!s) return ''
  return s.episodes[s.episodeIndex]?.name || `第 ${s.episodeIndex + 1} 集`
})
const hasNext = computed(() => {
  const s = session.value
  if (!s) return false
  return s.episodeIndex + 1 < s.episodes.length
})

function applySession(next: MiniPlayerSession | null) {
  if (!next?.url) {
    session.value = null
    return
  }
  const prevUrl = session.value?.url
  const prevEp = session.value?.episodeIndex
  const shouldRemount = !session.value || prevUrl !== next.url || prevEp !== next.episodeIndex
  session.value = {
    ...next,
    positionSec: Math.max(0, Math.floor(next.positionSec || 0)),
    episodes: (next.episodes || []).map((ep, index) => ({
      name: ep.name,
      url: ep.url,
      index: ep.index ?? index,
    })),
  }
  if (shouldRemount) {
    startAt.value = session.value.positionSec
    playerEpoch.value += 1
  }
}

async function boot() {
  const api = window.myMovie?.miniPlayer
  if (!api) return
  applySession((await api.getSession()) as MiniPlayerSession | null)
  unsubSession = api.onSession((s) => applySession(s as MiniPlayerSession | null))
}

function onTimeupdate(payload: { currentTime: number; duration: number }) {
  const s = session.value
  if (!s) return
  s.positionSec = Math.max(0, payload.currentTime || 0)
  const now = Date.now()
  if (now - lastReport < 2500) return
  lastReport = now
  void window.myMovie?.miniPlayer?.updateSession?.({
    positionSec: Math.floor(s.positionSec),
    episodeIndex: s.episodeIndex,
    lineIndex: s.lineIndex,
    url: s.url,
    useProxy: s.useProxy,
  })
}

function playNextLocal() {
  const s = session.value
  if (!s || !hasNext.value) return false
  const next = s.episodeIndex + 1
  const ep = s.episodes[next]
  if (!ep?.url) return false
  session.value = {
    ...s,
    episodeIndex: next,
    url: ep.url,
    positionSec: 0,
  }
  startAt.value = 0
  playerEpoch.value += 1
  void window.myMovie?.miniPlayer?.updateSession?.({
    episodeIndex: next,
    url: ep.url,
    positionSec: 0,
  })
  return true
}

function onEnded() {
  if (autoPlayNext.value && playNextLocal()) return
  void window.myMovie?.miniPlayer?.close?.()
}

function onProxyFallback(via: boolean) {
  if (!session.value) return
  session.value = { ...session.value, useProxy: via }
  void window.myMovie?.miniPlayer?.updateSession?.({ useProxy: via })
}

function expand() {
  void window.myMovie?.miniPlayer?.expand?.()
}

function close() {
  void window.myMovie?.miniPlayer?.close?.()
}

onMounted(() => {
  void boot()
})

onBeforeUnmount(() => {
  unsubSession?.()
})
</script>

<template>
  <div class="mini-win">
    <header class="bar">
      <div class="meta">
        <strong class="title">{{ session?.title || '小屏播放' }}</strong>
        <span class="sub">{{ episodeName }}</span>
      </div>
      <div class="actions">
        <button type="button" class="btn" title="还原到主窗口" @click="expand">还原</button>
        <button type="button" class="btn danger" title="关闭小屏" @click="close">关闭</button>
      </div>
    </header>

    <div class="stage">
      <XgPlayer
        v-if="session?.url"
        :key="`${playerEpoch}-${session.url}`"
        :url="session.url"
        :title="session.title"
        :use-proxy="session.useProxy"
        :start-time="startAt"
        :compact="true"
        :autoplay="true"
        @timeupdate="onTimeupdate"
        @ended="onEnded"
        @proxy-fallback="onProxyFallback"
      />
      <div v-else class="empty">正在打开小屏…</div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.mini-win {
  position: relative;
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg, #121212);
  color: var(--text, #fff);
  overflow: hidden;
  user-select: none;
}

.bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: var(--bg-elevated, #181818);
  border-bottom: 1px solid color-mix(in srgb, var(--line, #4d4d4d) 40%, transparent);
  -webkit-app-region: drag;
  cursor: grab;
}

.meta {
  flex: 1;
  min-width: 0;
}

.title {
  display: block;
  font-size: 13px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  color: var(--text-muted, #b3b3b3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.actions {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
  -webkit-app-region: no-drag;
}

.btn {
  border: 0;
  border-radius: 9999px;
  background: var(--bg-soft, #1f1f1f);
  color: inherit;
  padding: 5px 10px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
}

.btn:hover {
  background: var(--bg-hover, #252525);
}

.btn.danger:hover {
  color: #f3727f;
}

.stage {
  flex: 1 1 auto;
  min-height: 0;
  background: #000;
  -webkit-app-region: no-drag;
}

.stage :deep(.player-wrap),
.stage :deep(.player) {
  width: 100%;
  height: 100%;
  min-height: 0;
}

.empty {
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--text-muted, #b3b3b3);
  font-size: 13px;
}
</style>
