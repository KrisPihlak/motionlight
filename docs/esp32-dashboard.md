# ESP32 dashboard deployment

The board stores and serves the production Vue files. Your phone or computer runs Vue in its browser.
After installation, only the ESP32, its power supply, and the local Wi-Fi network need to stay on.
There are no runtime CDN or Google Fonts requests.

## 1. Board and partition settings

This implementation targets the classic **ESP32 Dev Module**, consistent with the reported `ESP-32D`
shield marking and previous successful build. The pasted ESP32-C6 shop descriptions conflict with that
marking and are not a verified identification of the physical board. Do not select a C6 target based
only on those descriptions. Confirm the actual chip from upload-tool output and the startup/diagnostics
information before treating the hardware configuration as established.

The locally validated target is Arduino **esp32 by Espressif Systems 3.3.12**, with:

| Arduino IDE setting | Value |
| --- | --- |
| Board | ESP32 Dev Module |
| Flash Size | 4MB (32Mb), requiring at least 4 MB physical flash |
| Partition Scheme | Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS) |
| PSRAM | Disabled |
| Erase All Flash Before Sketch Upload | Disabled |
| Port | The board's actual USB serial port; COM3 was shown earlier but may change |

The scheme's SPIFFS label is a partition name/type, not a requirement to use the SPIFFS filesystem.
LittleFS mounts the default `spiffs` partition. In core 3.3.12, this layout has two 1,310,720-byte app
slots and a 1,441,792-byte (`0x160000`) filesystem partition. Do not choose Huge APP / No OTA merely
to host this dashboard. Both existing app slots remain available; the supplied sketch has no OTA
update implementation, and this change does not add one.

Keep the same partition scheme for sketch and filesystem uploads. Changing the scheme or erasing all
flash can destroy existing filesystem data. The filesystem upload replaces the contents of that
partition; this project uses it only for generated dashboard assets.

Arduino library dependencies remain Adafruit NeoPixel, Adafruit GFX Library, Adafruit SSD1306 and
Adafruit BusIO. `WebServer`, `LittleFS` and `ESPmDNS` come with the ESP32 board package. No
ESPAsyncWebServer or separate filesystem library is needed.

## 2. Build the dashboard

Install a Node.js version matching `web/package.json` (22.18+ within Node 22, or 24.12+).
In PowerShell, from the repository root:

```powershell
Set-Location web
npm ci
npm run build:esp32
```

Dependency installation initially needs internet, or an already populated npm cache. Building after
dependencies are installed and using the dashboard on the LAN do not need internet.

The command type-checks and builds Vite's `dist/`, then recreates **`firmware/Motionlight/data/`**.
It keeps HTML, icons, the manifest and font files, and replaces JS/CSS with level-9 `.gz` versions.
It rejects unexpected output, source maps, external HTML/CSS dependencies, and payloads above a
conservative 1 MiB budget. LittleFS metadata is additional; image creation must also succeed for the
selected partition. The report is saved to `build/esp32-assets.json`.

The generated `data/`, `dist/` and build files are Git-ignored. Do not edit `data/`: rebuilding replaces
it. Do not copy the Vue source, `node_modules`, or `secrets.h` into that folder.

## 3. Install the Arduino IDE 2 LittleFS uploader (once)

Use the [Arduino LittleFS uploader by Earle Philhower](https://github.com/earlephilhower/arduino-littlefs-upload).
Its documented requirement is Arduino IDE 2.2.1 or later; the reported IDE 2.3.11 meets it.

1. Download the `.vsix` file from its [releases page](https://github.com/earlephilhower/arduino-littlefs-upload/releases).
2. Create `%USERPROFILE%\.arduinoIDE\plugins\` if absent. For this Windows account that is
   `C:\Users\krisp\.arduinoIDE\plugins\`.
3. Copy the `.vsix` into that folder, then restart Arduino IDE.
4. Press **Ctrl+Shift+P** and confirm **Upload LittleFS to Pico/ESP8266/ESP32** appears.

This extension uses the Command Palette, not an old Arduino IDE 1.x Tools-menu uploader.

## 4. Upload the firmware, then upload the files

1. Open **`firmware/Motionlight/Motionlight.ino`** in Arduino IDE.
2. Keep your existing `secrets.h` if you have one. Otherwise copy `secrets.example.h` to `secrets.h`
   beside the sketch and enter your Wi-Fi SSID/password. The local validation build uses placeholder
   credentials; do not flash its generated binary as your configured device firmware.
3. Select the board, port, flash size and partition scheme from step 1. Keep the other settings that
   worked for this board. Click **Verify** and check that the sketch fits the app slot.
4. Click the normal **Upload** arrow. This installs the firmware. It does **not** upload the dashboard.
5. Close Serial Monitor / Serial Plotter so they release the port.
6. Confirm `firmware/Motionlight/data/index.html` exists from step 2.
7. Press **Ctrl+Shift+P**, choose **Upload LittleFS to Pico/ESP8266/ESP32**, and wait for success.
   This uploads that sketch's entire `data/` folder as a LittleFS image.
8. Press the board's **EN/RESET** button after the upload, then open Serial Monitor at **115200 baud**.

Startup prints the chip, physical flash size, firmware size, filesystem use, and (once Wi-Fi and mDNS
start) dashboard URLs. Until the filesystem is installed, `/` intentionally displays a 503 recovery
message while LED/motion operation and the API continue. A mount failure never automatically formats
flash. If LittleFS remains unavailable, recheck the selected partition scheme and repeat its upload,
then reset. Do not add `LittleFS.begin(true)` as a workaround.

If compilation or upload fails, preserve the error text. A chip-target mismatch needs correcting the
board selection, not forcing an upload. If the uploader cannot open the port, close Serial Monitor,
check Tools > Port and retry. Its upstream README also documents stale IDE board-state workarounds.

## 5. Open the dashboard

Use a phone/computer on the same LAN:

- **`http://192.168.0.19/`**, if the device still has that IP. Otherwise use the IP shown on the OLED.
- **`http://smartled.local/`**, if your client/network supports mDNS. IP access works independently
  of mDNS. The firmware retries mDNS startup and restarts it after an observed Wi-Fi disconnect.

Use HTTP. There is no HTTPS server. The API remains at `/api/status` and `/api/control`, with the
same response/control contract and form-urlencoded POST requests.

Production uses the browser's origin by default. An explicit Device-settings or `?device=` override
still wins and is stored in the browser. If a browser previously saved another device address, set
Device settings to this board's IP/origin. IP and `.local` addresses have separate browser storage.

The local web manifest and home-screen icons remain, but installation/full-screen behavior depends
on the browser; this change adds neither a service worker nor offline operation when the ESP32 itself
is unavailable. Browser caching reduces repeat transfers. HTML and non-versioned icons revalidate;
hashed Vite assets are immutable for a year. After a frontend update, reload the page; an old open
tab can reference removed chunks until reloaded.

## 6. Check runtime resources and responsiveness

From PowerShell in `web/`, replace the IP if necessary:

```powershell
npm run check:esp32 -- http://192.168.0.19
```

This read-only script checks status and diagnostics, downloads the dashboard and its dependencies
three times without a browser cache (up to three concurrent assets), checks compression/cache headers,
and checks a missing asset returns 404. It reports before/after free heap, minimum free heap,
largest free block, uptime, maximum loop gap, and maximum HTTP-handling time. It does not send controls.

You can inspect a snapshot directly:

```powershell
Invoke-RestMethod http://192.168.0.19/api/diagnostics | Format-List
```

Confirm `flashBytes` is at least 4,194,304, `filesystemMounted` is true, the app fits, and filesystem
use is comfortably below capacity. Do not interpret the compiler's unused static RAM as runtime free
heap: Wi-Fi, display and HTTP allocate memory after startup.

For the actual reliability decision:

1. Let Wi-Fi settle and the PIR's existing 30-second warm-up finish. Record a diagnostics baseline.
2. Run a fast animated effect, then run the check above and reload from a phone. Watch for stutters.
3. Test automatic mode with motion, the configured switch-off delay, controls and slider dragging.
4. Repeat with two browser clients and weaker Wi-Fi. Test disconnection/reconnection and IP/mDNS access.
5. Leave it running for several hours. Sample diagnostics periodically and look for reboots, repeated
   request failures, and sustained drops in free heap/largest free block under comparable idle conditions.

The timing maxima are cumulative since boot and include OLED/Wi-Fi work, not only file serving.
Compare before/after values and restart for a fresh run when needed. The fastest animation requests
a 10 ms frame interval; a larger loop gap can delay frames. There is no universal safe heap or timing
threshold that substitutes for checking the physical behavior.

The existing synchronous `WebServer` remains in the main loop, preserving the existing single-threaded
state/LED ownership. It streams files rather than loading the full bundle into RAM, but network writes
can still block, particularly with slow clients. Compression and caching reduce traffic; they do not
guarantee non-blocking timing. **Board performance is not established by a successful build.** If the
tests show unacceptable delays, revisit asynchronous serving with coordinated state updates, or use
external frontend hosting. External hosting avoids the large asset transfers but keeps API traffic.

## Local validation of this change

Validated on 2026-12-15 using ESP32 Arduino core 3.3.12 and
`esp32:esp32:esp32:PartitionScheme=default,FlashSize=4M`:

- Final firmware compile: **1,078,900 / 1,310,720 bytes** (82%); static RAM **52,188 bytes**.
- Frontend type-check and production build passed. Prepared payload: **227,316 bytes**, 11 files,
  including the local font and license. These counts exclude filesystem metadata.
- The installed `mklittlefs` successfully built and listed a **1,441,792-byte** image using 256-byte
  pages and 4096-byte blocks. All packaged files, gzip round trips and HTML/CSS/manifest references
  were checked against the production output.
- **8 automated tests passed**, covering production/development API defaults, form serialization,
  packaging, failure handling and the device-check script against local HTTP fixtures.

No firmware or filesystem was uploaded during local validation. Physical flash identification,
runtime heap, animation smoothness, motion timing, Wi-Fi/mDNS recovery and a stability soak still
need the real board. The local build has placeholder Wi-Fi credentials; compile your configured
sketch in Arduino IDE as described above.

## Subsequent updates and local development

- Frontend only: run `npm run build:esp32`, upload LittleFS, reset and reload. No sketch upload needed.
- Firmware only: upload the sketch with the same partition scheme and erase-all disabled. Existing
  dashboard files remain. Keep firmware and frontend API contracts compatible.
- Development: `npm run dev` in `web/`; the default API stays `http://192.168.0.19` and CORS is preserved.
- External hosting / `npm run preview`: use `/?device=192.168.0.19` or Device settings to select the ESP32,
  because production otherwise uses the host serving the page.

The API remains unauthenticated and is intended for a trusted local network. No new upload endpoint,
automatic setting persistence, OTA mechanism, or runtime filesystem writes are introduced.
