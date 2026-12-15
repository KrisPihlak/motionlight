# HTTP API

Base URL: `http://<device-ip>`. The server listens on port 80. Responses include permissive CORS headers; both routes handle `OPTIONS` preflights.

## GET /api/status

Returns the current in-memory state as JSON. For example:

```json
{
  "power": false,
  "mode": "auto",
  "brightness": 30,
  "color": "#FF0000",
  "effect": "solid",
  "speed": 50,
  "intensity": 50,
  "timeoutSeconds": 30,
  "motionDetected": false,
  "wifiConnected": true,
  "ip": "192.168.1.50"
}
```

`motionDetected` is updated only in automatic mode after the 30-second startup delay. It may retain an earlier reading while in manual mode.

## POST /api/control

Send `application/x-www-form-urlencoded` fields. Fields are optional; omitted settings retain their values. JSON request bodies are not parsed as control fields.

| Field | Accepted values |
| --- | --- |
| `power` | `1` enables the LEDs; other values disable them. A power command switches to manual mode. |
| `mode` | `auto` or `manual`. If sent together with `power`, this mode is applied after the power command. |
| `brightness` | 1–70, expressed as a percentage and mapped to the LED library's 0–255 brightness range. |
| `color` | Six hexadecimal digits, optionally prefixed with `#`, such as `#FF8800`. |
| `effect` | `solid`, `pulse`, `rainbow`, `color_fade`, `chase`, `theater`, `fire`, or `sparkle`. |
| `speed` | 1–100. Higher values shorten the animation interval. |
| `intensity` | 1–100. The visual effect depends on the selected animation. |
| `timeoutSeconds` | 5–3600. Automatic switch-off delay after motion stops. |

Positive numeric values outside the configured ranges are clamped. Send numeric strings for numeric fields. This initial API does not provide strict validation errors: invalid modes, colors, and effects are ignored, and malformed numeric input follows Arduino's string conversion behavior. Read status after a command to obtain the applied state.

Example using PowerShell:

```powershell
Invoke-RestMethod -Method Post `
  -Uri 'http://192.168.1.50/api/control' `
  -ContentType 'application/x-www-form-urlencoded' `
  -Body @{ power = '1'; color = '#FF8800'; brightness = '40'; effect = 'solid' }
```

Response:

```json
{ "success": true }
```

Enable automatic mode:

```powershell
Invoke-RestMethod -Method Post `
  -Uri 'http://192.168.1.50/api/control' `
  -ContentType 'application/x-www-form-urlencoded' `
  -Body @{ mode = 'auto'; timeoutSeconds = '60' }
```

## GET /api/diagnostics

Returns a read-only JSON snapshot for deployment and performance checks. It is not polled by the dashboard.
Responses from all three API endpoints use `Cache-Control: no-store`.

| Field | Meaning |
| --- | --- |
| `chipModel` | Chip model reported by the running Arduino core |
| `flashBytes` | Detected physical flash capacity |
| `firmwareBytes` | Current sketch image size |
| `appPartitionBytes` | Size of the running application partition |
| `freeHeapBytes` | Free heap at sampling time |
| `minFreeHeapBytes` | Minimum free heap since boot |
| `largestFreeBlockBytes` | Largest allocatable heap block |
| `filesystemMounted` | Whether LittleFS mounted successfully at boot |
| `filesystemTotalBytes`, `filesystemUsedBytes` | Mounted filesystem capacity and use; zero when unavailable |
| `maxLoopGapUs` | Largest interval between main-loop starts, in microseconds, since loop sampling began |
| `maxHttpHandleUs` | Largest `server.handleClient()` duration, in microseconds, since boot |
| `uptimeMs` | Arduino uptime in milliseconds; wraps after about 49.7 days |

Timing maxima include normal animation, OLED, Wi-Fi and mDNS work as well as requests. They are cumulative,
not percentile measurements, and exclude initial setup. Reboot for a fresh comparison. A diagnostics
request's own HTTP duration appears only in subsequent samples.

## Dashboard routes

`GET /` and `/index.html` serve the dashboard. Hashed assets under `/assets/` use a one-year immutable
cache policy; HTML, icons, the favicon and web manifest require revalidation. The frontend build stores
JS and CSS as gzip-only files; supported browsers request their ordinary `.js`/`.css` URLs and receive
the correct content type with `Content-Encoding: gzip`. No runtime decompression occurs on the ESP32.

A missing dashboard or failed LittleFS mount returns HTTP 503 at the entry point with installation
instructions. The API continues running. Unknown paths, including missing assets, return HTTP 404 with
`{"error":"Not found"}`. There is no catch-all SPA fallback. Settings are not persisted across restarts.
