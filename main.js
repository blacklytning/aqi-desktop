const { app, BrowserWindow } = require('electron');

if (require('electron-squirrel-startup')) app.quit();

const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1000,
    height: 700
  });

  win.loadFile(path.join(__dirname, 'dist/index.html'));
}

app.whenReady().then(createWindow);
