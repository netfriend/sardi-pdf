const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const isDev = !app.isPackaged;
let mainWindow = null;
let pendingPdfPath = null;
let rendererReady = false;
let currentPdfPath = null;
let currentLocale = "en";

const menuLabels = {
  en: {
    file: "File",
    open: "Open PDF…",
    print: "Print…",
    quit: "Quit",
    view: "View",
    zoomIn: "Zoom In",
    zoomOut: "Zoom Out",
    zoomReset: "Reset Zoom",
    fullscreen: "Fullscreen",
    help: "Help",
    about: "About Sardi PDF",
    aboutDetail: "Desktop PDF viewer\nVersion 1.0.8",
    openTitle: "Open PDF",
    printErrorTitle: "Print",
  },
  id: {
    file: "File",
    open: "Buka PDF…",
    print: "Cetak…",
    quit: "Keluar",
    view: "Tampilan",
    zoomIn: "Perbesar",
    zoomOut: "Perkecil",
    zoomReset: "Reset Zoom",
    fullscreen: "Fullscreen",
    help: "Bantuan",
    about: "Tentang Sardi PDF",
    aboutDetail: "Desktop PDF viewer\nVersi 1.0.8",
    openTitle: "Buka PDF",
    printErrorTitle: "Cetak",
  },
};

// Windows taskbar / Open with identity
app.setName("Sardi PDF");
if (process.platform === "win32") {
  app.setAppUserModelId("com.sardi.pdf");
}

function isPdfPath(filePath) {
  return typeof filePath === "string" && /\.pdf$/i.test(filePath);
}

function extractPdfFromArgv(argv) {
  const candidates = argv.slice(1).filter((arg) => {
    if (!arg || arg.startsWith("-")) return false;
    // Skip electron/app entry points
    if (arg === "." || arg.endsWith("main.cjs") || arg.endsWith("electron.exe")) {
      return false;
    }
    return isPdfPath(arg);
  });
  return candidates[0] ?? null;
}

function readPdfFile(filePath) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File tidak ditemukan: ${resolved}`);
  }
  const buffer = fs.readFileSync(resolved);
  // Copy to plain Uint8Array so IPC + PDF.js receive stable binary data
  const data = Uint8Array.from(buffer);
  currentPdfPath = resolved;
  return {
    path: resolved,
    name: path.basename(resolved),
    data,
  };
}

async function printPdfFile(filePath, options = {}) {
  const target = filePath || currentPdfPath;
  if (!target || !fs.existsSync(target)) {
    return {
      ok: false,
      error:
        currentLocale === "id"
          ? "Tidak ada PDF untuk dicetak. Buka file PDF terlebih dahulu."
          : "No PDF to print. Open a PDF file first.",
    };
  }

  const printWin = new BrowserWindow({
    width: 900,
    height: 700,
    show: false,
    parent: mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
    },
  });

  try {
    await printWin.loadURL(pathToFileURL(path.resolve(target)).href);

    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      printWin.webContents.once("did-finish-load", done);
      setTimeout(done, 2000);
    });
    await new Promise((r) => setTimeout(r, 500));

    const printOptions = {
      silent: Boolean(options.silent && options.deviceName),
      printBackground: options.printBackground !== false,
      deviceName: options.deviceName || "",
      landscape: Boolean(options.landscape),
      copies: Math.max(1, Number(options.copies) || 1),
      collate: options.collate !== false,
      color: options.color !== false,
      scaleFactor: Number(options.scaleFactor) || 100,
      margins: options.margins || { marginType: "default" },
      pageSize: options.pageSize || "A4",
      duplexMode: options.duplexMode || "simplex",
    };

    if (Array.isArray(options.pageRanges) && options.pageRanges.length > 0) {
      printOptions.pageRanges = options.pageRanges;
    }

    return await new Promise((resolve) => {
      printWin.webContents.print(printOptions, (success, failureReason) => {
        resolve({
          ok: Boolean(success),
          error: success
            ? null
            : failureReason ||
              (currentLocale === "id" ? "Cetak dibatalkan." : "Print cancelled."),
        });
      });
    });
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  } finally {
    if (!printWin.isDestroyed()) {
      printWin.close();
    }
  }
}

function sendPdfToRenderer(filePath) {
  if (!filePath || !mainWindow || mainWindow.isDestroyed()) {
    pendingPdfPath = filePath;
    return;
  }

  try {
    const opened = readPdfFile(filePath);
    if (rendererReady) {
      mainWindow.webContents.send("pdf:open-path", opened);
      pendingPdfPath = null;
    } else {
      pendingPdfPath = filePath;
    }
  } catch (err) {
    console.error(err);
    dialog.showErrorBox("Sardi PDF", `Gagal membuka file:\n${filePath}`);
    pendingPdfPath = null;
  }
}

function flushPendingPdf() {
  if (pendingPdfPath && rendererReady) {
    sendPdfToRenderer(pendingPdfPath);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: "Sardi PDF",
    icon: path.join(__dirname, "icon.ico"),
    backgroundColor: "#1a2332",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.webContents.on("did-finish-load", () => {
    // Renderer may remount; wait for explicit ready ping
  });

  if (isDev) {
    mainWindow.loadURL("http://127.0.0.1:5173");
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    rendererReady = false;
  });
}

function buildMenu() {
  const L = menuLabels[currentLocale] || menuLabels.en;
  const template = [
    {
      label: L.file,
      submenu: [
        {
          label: L.open,
          accelerator: "CmdOrCtrl+O",
          click: () => {
            mainWindow?.webContents.send("menu:open");
          },
        },
        {
          label: L.print,
          accelerator: "CmdOrCtrl+P",
          click: () => {
            mainWindow?.webContents.send("menu:print");
          },
        },
        { type: "separator" },
        { role: "quit", label: L.quit },
      ],
    },
    {
      label: L.view,
      submenu: [
        {
          label: L.zoomIn,
          accelerator: "CmdOrCtrl+=",
          click: () => mainWindow?.webContents.send("menu:zoom-in"),
        },
        {
          label: L.zoomOut,
          accelerator: "CmdOrCtrl+-",
          click: () => mainWindow?.webContents.send("menu:zoom-out"),
        },
        {
          label: L.zoomReset,
          accelerator: "CmdOrCtrl+0",
          click: () => mainWindow?.webContents.send("menu:zoom-reset"),
        },
        { type: "separator" },
        { role: "togglefullscreen", label: L.fullscreen },
      ],
    },
    {
      label: L.help,
      submenu: [
        {
          label: L.about,
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: "info",
              title: L.about,
              message: "Sardi PDF",
              detail: L.aboutDetail,
            });
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

ipcMain.handle("dialog:openPdf", async () => {
  const L = menuLabels[currentLocale] || menuLabels.en;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: L.openTitle,
    filters: [{ name: "PDF", extensions: ["pdf"] }],
    properties: ["openFile"],
  });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  return readPdfFile(result.filePaths[0]);
});

ipcMain.handle("print:pdf", async (_event, filePath, options) => {
  return printPdfFile(filePath || currentPdfPath, options || {});
});

ipcMain.handle("print:get-printers", async () => {
  if (!mainWindow || mainWindow.isDestroyed()) return [];
  try {
    const list = await mainWindow.webContents.getPrintersAsync();
    return list.map((p) => ({
      name: p.name,
      displayName: p.displayName || p.name,
      description: p.description || "",
      isDefault: Boolean(p.isDefault),
      status: p.status ?? 0,
    }));
  } catch (err) {
    console.error(err);
    return [];
  }
});

ipcMain.handle("app:set-locale", (_event, locale) => {
  currentLocale = locale === "id" ? "id" : "en";
  buildMenu();
  return currentLocale;
});

ipcMain.on("renderer:ready", () => {
  rendererReady = true;
  flushPendingPdf();
});

// Single instance: second open (double-click another PDF) goes to first instance
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    const pdfPath = extractPdfFromArgv(argv);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    if (pdfPath) {
      sendPdfToRenderer(pdfPath);
    }
  });

  pendingPdfPath = extractPdfFromArgv(process.argv);

  app.whenReady().then(() => {
    buildMenu();
    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
