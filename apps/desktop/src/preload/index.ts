import { contextBridge, ipcRenderer } from 'electron'

export type MiniPlayerSessionPayload = {
  sourceKey: string
  vodId: string
  sourceName: string
  title: string
  cover?: string
  lineIndex: number
  episodeIndex: number
  episodes: Array<{ name: string; url: string; index: number }>
  url: string
  positionSec: number
  useProxy: boolean
}

/** IPC 只能传结构化克隆数据；剥掉 Vue Proxy / 函数等不可克隆字段 */
function cloneForIpc<T>(value: T): T {
  return JSON.parse(JSON.stringify(value ?? null)) as T
}

const api = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize') as Promise<void>,
    maximize: () => ipcRenderer.invoke('window:maximize') as Promise<boolean>,
    close: () => ipcRenderer.invoke('window:close') as Promise<void>,
    isMaximized: () => ipcRenderer.invoke('window:isMaximized') as Promise<boolean>,
    onMaximizedChange: (cb: (maximized: boolean) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, maximized: boolean) => cb(maximized)
      ipcRenderer.on('window:maximized', listener)
      return () => ipcRenderer.removeListener('window:maximized', listener)
    },
  },
  miniPlayer: {
    open: (session: MiniPlayerSessionPayload) =>
      ipcRenderer.invoke('mini:open', cloneForIpc(session)) as Promise<boolean>,
    close: () => ipcRenderer.invoke('mini:close') as Promise<boolean>,
    getSession: () =>
      ipcRenderer.invoke('mini:getSession') as Promise<MiniPlayerSessionPayload | null>,
    updateSession: (patch: Partial<MiniPlayerSessionPayload>) =>
      ipcRenderer.invoke(
        'mini:updateSession',
        cloneForIpc(patch),
      ) as Promise<MiniPlayerSessionPayload | null>,
    expand: () =>
      ipcRenderer.invoke('mini:expand') as Promise<MiniPlayerSessionPayload | null>,
    isOpen: () => ipcRenderer.invoke('mini:isOpen') as Promise<boolean>,
    onSession: (cb: (session: MiniPlayerSessionPayload | null) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, session: MiniPlayerSessionPayload | null) =>
        cb(session)
      ipcRenderer.on('mini:session', listener)
      return () => ipcRenderer.removeListener('mini:session', listener)
    },
    onClosed: (cb: () => void) => {
      const listener = () => cb()
      ipcRenderer.on('mini:closed', listener)
      return () => ipcRenderer.removeListener('mini:closed', listener)
    },
    onExpand: (cb: (session: MiniPlayerSessionPayload) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, session: MiniPlayerSessionPayload) =>
        cb(session)
      ipcRenderer.on('mini:expand', listener)
      return () => ipcRenderer.removeListener('mini:expand', listener)
    },
    onSessionUpdated: (cb: (session: MiniPlayerSessionPayload) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, session: MiniPlayerSessionPayload) =>
        cb(session)
      ipcRenderer.on('mini:session-updated', listener)
      return () => ipcRenderer.removeListener('mini:session-updated', listener)
    },
  },
}

contextBridge.exposeInMainWorld('myMovie', api)

export type MyMovieAPI = typeof api
