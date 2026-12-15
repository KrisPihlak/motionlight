# Lumen — ESP32 Smart LED Controller (frontend)

A responsive Vue 3 + TypeScript + Vite control panel for the ESP32 smart LED firmware.
It talks to the device directly over your local network using the firmware's HTTP API.
No backend, accounts or cloud needed.

## Requirements

- Node.js 22.18+ (or 24.12+)
- The ESP32 running the LED firmware, on the same Wi-Fi network as your browser

## Getting started

```sh
npm install
npm run dev
```

Vite prints a local URL and a **Network** URL (for example `http://192.168.1.20:5173`).
Open the Network URL on your phone to use the panel on mobile.
Then use **Add to Home Screen** in the browser menu. The app installs with its own icon and name
("Lights") and opens full-screen. The icons are in `public/icons/` (the master file is `icon.svg`),
and the app details are in `public/manifest.webmanifest`.

During Vite development the app connects to **`http://192.168.0.19`** by default. Production
uses the page's origin, so a dashboard served by the ESP32 automatically calls that ESP32's API.
If the device's IP changes, enter the new address in the **Device**
card. The new address is saved in `localStorage` and overrides the default.

You can also set the address with a URL parameter, for example `/?device=192.168.0.25`.
This works well for bookmarks or a QR code.

### Production build

```sh
npm run build     # type-check + build to dist/
npm run preview   # serve dist/ on the LAN; set the Device address to the ESP32
npm run build:esp32 # build and prepare ../firmware/Motionlight/data/
npm test          # filesystem packaging checks
```

For self-contained hosting, follow the [Arduino IDE deployment guide](../docs/esp32-dashboard.md).
JavaScript and CSS are compressed on the computer; the ESP32 serves the `.gz` files directly.
The font, icons, and all runtime dependencies are local. Only the English dashboard's Latin
font subset is bundled; other characters use the configured system fallbacks.

`dist/` is also a plain static site you can host on another machine. In that case select the
ESP32's address in Device settings or open `/?device=192.168.0.19`, since the production default
points to the static host. `npm run dev` keeps the original development address.
**Serve it over `http://`, not `https://`.** Browsers block requests from an HTTPS page to the
ESP32's plain-HTTP API (mixed content). The app shows a warning if this happens.

After deploying to the board, run this read-only smoke check from `web/`:

```sh
npm run check:esp32 -- http://192.168.0.19
```

It checks the API, compressed assets, cache headers, dependency downloads, missing-asset handling,
and diagnostics during three cold downloads. It does not change LED settings or write flash.
Watch the physical LEDs and PIR while it runs; HTTP success alone does not establish smooth animation.

## Features

- **Light:** one Off / On / Auto selector, with a lamp preview in the current colour and brightness.
  - *Off* / *On* send `power=0/1`. The firmware also switches to manual mode, so the light stays that way.
  - *Auto* sends `mode=auto`. The motion sensor then controls the light. The motion status and the
    "turn off after" delay (5–3600 s) are shown only in this mode.
- **Effects:** Solid, Breathe, Rainbow, Colour fade, Chase, Theater, Fire and Sparkle. Each one has
  an animated preview, and there are Speed and Intensity sliders (1–100) for the animated effects.
  The lamp preview copies the running effect. Effects like Rainbow or Fire make their own colours,
  and the Colour card says so. If the firmware doesn't report `effect` (older firmware), the card
  explains that a firmware update is needed and the rest of the app works as before.
- **Colour & brightness:** preset colours, a custom colour picker, a hex field and a 1–70% brightness
  slider (the firmware's power limit). If the light is off, a note explains that changes apply when
  it turns on.
- **Device settings** (gear icon): the ESP32 address, IP, Wi-Fi status and time of last update.
- **Connection handling:** an online/offline badge, an offline banner with a shortcut to change the
  address, and error toasts.
- Polls `/api/status` every 2 s. Polling pauses while the tab is hidden.

## How it talks to the device

All HTTP calls live in [`src/services/esp32Api.ts`](src/services/esp32Api.ts).
The types are in [`src/types/device.ts`](src/types/device.ts).

| Call | Request |
| --- | --- |
| `getStatus(baseUrl)` | `GET /api/status` (4 s timeout, response shape validated) |
| `sendControl(baseUrl, params)` | `POST /api/control`, form-urlencoded body containing **only the changed fields** |

State management is in [`src/composables/useDevice.ts`](src/composables/useDevice.ts):

- **Optimistic UI:** a change shows immediately. After the request, the app re-reads
  `/api/status` and the device's answer replaces the local value. If the request fails, the local
  value is rolled back and an error toast appears.
- **Coalesced sends:** while you drag the slider or colour picker, at most one request per field
  is in flight, and only the latest value is sent next. This avoids flooding the ESP32.
- **Stale-poll protection:** a status poll that started before a control change is ignored, so
  controls don't flicker back to old values.
- **Validation before sending:** values are checked and clamped before any request goes out,
  because the firmware applies parameters one after another and can partly apply a request that
  contains a bad value.
- Sending `power` switches the firmware to Manual mode. The UI shows this right away and says so
  in Auto mode.

## Project structure

```
src/
├── assets/main.css            # Tailwind v4 theme tokens + component classes
├── components/
│   ├── AppHeader.vue          # title, connection badge, settings toggle
│   ├── ConnectionBadge.vue
│   ├── LightCard.vue          # Off / On / Auto, motion status, auto-off delay
│   ├── EffectsCard.vue        # effect picker + speed / intensity
│   ├── EffectPreview.vue      # tiny animated LED strip per effect
│   ├── ColorCard.vue          # colour + brightness
│   ├── DeviceSettingsCard.vue # base URL, connect, device info
│   └── ToastStack.vue
├── composables/
│   ├── useDevice.ts           # polling, optimistic state, control queue
│   └── useToasts.ts
├── services/
│   └── esp32Api.ts            # HTTP API client
├── constants/effects.ts       # effect names, descriptions, preview timing
├── types/device.ts
├── utils/format.ts
├── views/ControlPanel.vue
└── App.vue
```

## Notes and cautions

- The API has no authentication. Keep the ESP32 on a trusted LAN and never expose it to the internet.
- The ESP32's IP can change (DHCP). Reserve a fixed IP for it in your router.
- To raise the brightness cap, update `LIMITS` in `src/types/device.ts`. Do this only after the
  firmware limit has been raised and the power supply checked.
