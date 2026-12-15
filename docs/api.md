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

Unknown paths return HTTP 404 with `{"error":"Not found"}`. Settings are not persisted across restarts.
