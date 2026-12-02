<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import {
  NConfigProvider,
  NMessageProvider,
  NDialogProvider,
  darkTheme,
  lightTheme,
  zhCN,
  dateZhCN,
} from 'naive-ui'
import AppLayout from './components/layout/AppLayout.vue'
import MiniPlayerBridge from '@/components/player/MiniPlayerBridge.vue'
import { useSettingsStore } from '@/stores/settings'
import { getThemePreset } from '@/themes/presets'

const route = useRoute()
const settings = useSettingsStore()
const isMiniWindow = computed(() => route.name === 'mini-player' || route.meta.miniWindow === true)

const naiveTheme = computed(() =>
  getThemePreset(settings.themeId).mode === 'light' ? lightTheme : darkTheme,
)

const themeOverrides = computed(() => getThemePreset(settings.themeId).naive)
</script>

<template>
  <NConfigProvider
    :theme="naiveTheme"
    :locale="zhCN"
    :date-locale="dateZhCN"
    :theme-overrides="themeOverrides"
  >
    <NMessageProvider>
      <NDialogProvider>
        <RouterView v-if="isMiniWindow" />
        <template v-else>
          <AppLayout />
          <MiniPlayerBridge />
        </template>
      </NDialogProvider>
    </NMessageProvider>
  </NConfigProvider>
</template>
