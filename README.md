# Motionlight

A motion-controlled ESP32 LED controller with C++ firmware and an HTTP API for a Vue 3 web interface. The project brings together embedded software, electronics, and a physical enclosure.

The firmware and Vue dashboard are included here. The production dashboard can be served directly from the ESP32's LittleFS partition, alongside the HTTP API, without a separate computer or internet connection.

## Features

- PIR motion detection with an automatic switch-off timer and manual control.
- Configurable color, brightness, animation speed, and effect intensity.
- Eight effects: solid, pulse, rainbow, color fade, chase, theater, fire, and sparkle.
- SSD1306 OLED status display with WiFi state, IP address, mode, effect, and brightness.
- Local HTTP API for reading state and changing settings.
- Self-hosted dashboard with compressed JS/CSS, local fonts and icons, and cached versioned assets.
- Optional `http://smartled.local/` discovery and a read-only resource diagnostics endpoint.
- WiFi reconnection attempts while the main loop continues running.

Settings live in memory and return to their defaults after a restart. The controller starts in automatic mode with the LEDs off and a 30-second motion-sensor startup delay.

## Repository layout

```text
firmware/Motionlight/    Arduino sketch and local WiFi configuration
web/                    Vue 3 dashboard and LittleFS preparation scripts
hardware/               Pin assignments; schematics and PCB files when available
enclosure/              3D models and printable parts when available
docs/                   HTTP API reference and dashboard deployment guide
```

## Build with Arduino IDE

Open [`firmware/Motionlight/Motionlight.ino`](firmware/Motionlight/Motionlight.ino) in Arduino IDE. This is a regular Arduino sketch for a classic ESP32 DevKit.

Use the ESP32 Arduino board package and these libraries:

- Adafruit NeoPixel
- Adafruit GFX Library
- Adafruit SSD1306
- Adafruit BusIO

If they are already installed, use the existing installation.

1. Copy `firmware/Motionlight/secrets.example.h` to `firmware/Motionlight/secrets.h`. From the repository root in PowerShell:

   ```powershell
   Copy-Item firmware/Motionlight/secrets.example.h firmware/Motionlight/secrets.h
   ```

2. Enter your SSID and password in `secrets.h`. This file is ignored by Git. Without it, the firmware still builds using placeholder credentials, but will not connect to your WiFi network.
3. Select **ESP32 Dev Module**, or your exact DevKit board, and click **Verify**.
4. When ready to run it on hardware, select the device's serial port and click **Upload**. Serial output uses 115200 baud.
5. Read the device's IP address from the OLED and request `http://<device-ip>/api/status` from the same network.

See the [hardware pin assignments](hardware/README.md) before connecting your hardware and the [API reference](docs/api.md) when integrating the web interface.

The API currently has no authentication and allows cross-origin requests. It is intended for a prototype on a trusted local network; do not expose its port directly to the internet. An HTTPS-hosted web interface may also encounter browser restrictions when calling a local HTTP device.

## Hosting the dashboard on the ESP32

Follow the [dashboard deployment guide](docs/esp32-dashboard.md) for the full Arduino IDE procedure, partition selection, LittleFS uploader installation, and hardware checks.

From `web/`, run:

```powershell
npm ci
npm run build:esp32
```

This builds the frontend and generates `firmware/Motionlight/data/`. Upload the **sketch** using Arduino IDE's normal Upload button, then upload the **data folder** using the LittleFS extension. They are separate uploads. Keep the same board and partition scheme for both.

Open `http://<device-ip>/` or, where mDNS works, `http://smartled.local/`. The dashboard uses that same origin for its API. Vite development still defaults to `http://192.168.0.19`, and the Device settings card and `?device=` override remain available.

The default 4 MB partition scheme retains both application slots. The supplied sketch does not implement OTA updates. Dashboard requests do not write files or persist settings, and a filesystem mount failure never triggers automatic formatting.

The root `.gitattributes` excludes `web/` from GitHub language statistics and classifies the firmware's Arduino sketch and headers as C++, keeping the language summary focused on the embedded controller. All web source remains versioned and browsable.

## Validation

A successful build establishes compiler compatibility, not physical operation. Motion timing, wiring, OLED output, and LED behavior still need to be checked on the actual device.
