# SHOWOFF touchscreen

## Open it

- **`SHOWOFF (touchscreen).bat`**: for the exhibition. Opens straight into locked fullscreen. Close with Alt+F4.
- **`SHOWOFF (browser).bat`**: opens in your normal browser. The icon in the top right corner turns on fullscreen.
  Leave it with Esc, or hold the top right corner for 3 seconds.

Copy the whole `showoff-app` folder to the touchscreen computer. It needs Windows and Chrome (or Edge), nothing else to install.
Start it with the .bat files, not by opening `index.html`: YouTube and remembered camera permission need it.

## Add the works

Edit `works.js` (right click > Open with > Notepad), save, reload the page. The instructions are at the top of that file.

## Before the opening, on the touchscreen computer

1. Open every card once and try the work.
2. If a work uses the camera or microphone, choose "Allow while visiting the site" when Chrome asks. It is remembered.
3. Set Windows to never sleep or turn off the display.

## If a card shows "refused to connect"

That website forbids being shown inside another page. Either its author allows it (remove the `X-Frame-Options` header, or add
`http://localhost:8140` to `frame-ancestors`), or copy the built web app into `radovi/` and link to it as `radovi/name/index.html`.
