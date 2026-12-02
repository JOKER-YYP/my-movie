import { app, BrowserWindow, Menu, ipcMain, screen, shell } from 'electron'
import { join } from 'path'

let mainWindow: BrowserWindow | null = null
let miniWindow: BrowserWindow | null = null
let miniSession: Record<string, unknown> | null = null

const MINI_MIN_WIDTH = 320
const MINI_MIN_HEIGHT = 200
const MINI_DEFAULT_WIDTH = 420
const MINI_DEFAULT_HEIGHT = 280

function rendererUrl(hashPath = '/') {
  const normalized = hashPath.startsWith('/') ? hashPath : `/${hashPath}`
  if (process.env.ELECTRON_RENDERER_URL) {
    return `${process.env.ELECTRON_RENDERER_URL}#${normalized}`
  }
  return null
}

function loadRenderer(win: BrowserWindow, hashPath: string) {
  const url = rendererUrl(hashPath)
  if (url) {
    void win.loadURL(url)
  } else {
    const normalized = hashPath.startsWith('/') ? hashPath : `/${hashPath}`
    void win.loadFile(join(__dirname, '../renderer/index.html'), {
      hash: normalized,
    })
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    frame: false,
    autoHideMenuBar: true,
    backgroundColor: '#121212',
    title: 'my-movie',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  const win = mainWindow

  win.on('ready-to-show', () => win.show())
  win.on('maximize', () => win.webContents.send('window:maximized', true))
  win.on('unmaximize', () => win.webContents.send('window:maximized', false))
  win.on('closed', () => {
    mainWindow = null
    // 主窗口关闭时一并关掉小屏，避免孤立进程
    closeMiniWindow()
  })

  win.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  loadRenderer(win, '/')
}

function defaultMiniBounds() {
  const display = screen.getPrimaryDisplay()
  const work = display.workArea
  const width = MINI_DEFAULT_WIDTH
  const height = MINI_DEFAULT_HEIGHT
  return {
    width,
    height,
    x: Math.round(work.x + work.width - width - 24),
    y: Math.round(work.y + work.height - height - 24),
  }
}

function createMiniWindow() {
  if (miniWindow && !miniWindow.isDestroyed()) return miniWindow

  const bounds = defaultMiniBounds()
  miniWindow = new BrowserWindow({
    ...bounds,
    minWidth: MINI_MIN_WIDTH,
    minHeight: MINI_MIN_HEIGHT,
    show: false,
    frame: false,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    backgroundColor: '#121212',
    title: 'my-movie 小屏',
    hasShadow: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  const win = miniWindow
  win.setAlwaysOnTop(true, 'floating')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })

  win.on('ready-to-show', () => {
    if (!win.isDestroyed()) win.showInactive()
  })
  win.on('closed', () => {
    miniWindow = null
    miniSession = null
    mainWindow?.webContents.send('mini:closed')
  })

  loadRenderer(win, '/mini-player')
  return win
}

function closeMiniWindow() {
  if (miniWindow && !miniWindow.isDestroyed()) {
    miniWindow.close()
  }
  miniWindow = null
  miniSession = null
}

function registerWindowIpc(): void {
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize()
  })
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return false
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize()
      return false
    }
    mainWindow.maximize()
    return true
  })
  ipcMain.handle('window:close', () => {
    mainWindow?.close()
  })
  ipcMain.handle('window:isMaximized', () => Boolean(mainWindow?.isMaximized()))

  ipcMain.handle('mini:open', (_event, session: Record<string, unknown>) => {
    miniSession = session
    const win = createMiniWindow()
    if (win.webContents.isLoading()) {
      win.webContents.once('did-finish-load', () => {
        if (!win.isDestroyed()) win.webContents.send('mini:session', miniSession)
      })
    } else {
      win.webContents.send('mini:session', miniSession)
    }
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
    // 主窗口退到后台，避免双播放器抢声
    mainWindow?.minimize()
    return true
  })

  ipcMain.handle('mini:close', () => {
    closeMiniWindow()
    return true
  })

  ipcMain.handle('mini:getSession', () => miniSession)

  ipcMain.handle('mini:updateSession', (_event, patch: Record<string, unknown>) => {
    if (!miniSession) return null
    miniSession = { ...miniSession, ...patch }
    mainWindow?.webContents.send('mini:session-updated', miniSession)
    if (miniWindow && !miniWindow.isDestroyed()) {
      miniWindow.webContents.send('mini:session', miniSession)
    }
    return miniSession
  })

  ipcMain.handle('mini:expand', () => {
    const snapshot = miniSession ? { ...miniSession } : null
    closeMiniWindow()
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
      if (snapshot) mainWindow.webContents.send('mini:expand', snapshot)
    }
    return snapshot
  })

  ipcMain.handle('mini:isOpen', () => Boolean(miniWindow && !miniWindow.isDestroyed()))
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  registerWindowIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
