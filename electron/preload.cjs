const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sardi", {
  openPdf: () => ipcRenderer.invoke("dialog:openPdf"),
  printPdf: (filePath, options) =>
    ipcRenderer.invoke("print:pdf", filePath ?? null, options ?? {}),
  getPrinters: () => ipcRenderer.invoke("print:get-printers"),
  setLocale: (locale) => ipcRenderer.invoke("app:set-locale", locale),
  notifyReady: () => ipcRenderer.send("renderer:ready"),
  onOpenPath: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("pdf:open-path", handler);
    return () => ipcRenderer.removeListener("pdf:open-path", handler);
  },
  onMenuOpen: (callback) => {
    const handler = () => callback();
    ipcRenderer.on("menu:open", handler);
    return () => ipcRenderer.removeListener("menu:open", handler);
  },
  onMenuPrint: (callback) => {
    const handler = () => callback();
    ipcRenderer.on("menu:print", handler);
    return () => ipcRenderer.removeListener("menu:print", handler);
  },
  onZoomIn: (callback) => {
    const handler = () => callback();
    ipcRenderer.on("menu:zoom-in", handler);
    return () => ipcRenderer.removeListener("menu:zoom-in", handler);
  },
  onZoomOut: (callback) => {
    const handler = () => callback();
    ipcRenderer.on("menu:zoom-out", handler);
    return () => ipcRenderer.removeListener("menu:zoom-out", handler);
  },
  onZoomReset: (callback) => {
    const handler = () => callback();
    ipcRenderer.on("menu:zoom-reset", handler);
    return () => ipcRenderer.removeListener("menu:zoom-reset", handler);
  },
});
