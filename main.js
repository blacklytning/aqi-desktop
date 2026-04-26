const { app, BrowserWindow } = require("electron");
const startServer = require("./server");
const path = require("path");

if (require("electron-squirrel-startup")) app.quit();

let backend;

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
    });
    win.loadFile(path.join(__dirname, "dist/index.html"));
}

app.whenReady().then(async () => {
    // Start backend
    backend = startServer();

    // Wait for backend
    await new Promise((res) => setTimeout(res, 1000));

    createWindow();
});

app.on("will-quit", () => {
    if (backend) backend.close();
});
