# Motionlight

A motion-controlled ESP32 LED controller with C++ firmware and an HTTP API for a Vue 3 web interface. The project brings together embedded software, electronics, and a physical enclosure.

The firmware is included here. The existing web interface will be added from its original development machine; schematics, PCB files, and enclosure models can be versioned alongside it when available.

## Features

- PIR motion detection with an automatic switch-off timer and manual control.
- Configurable color, brightness, animation speed, and effect intensity.
- Eight effects: solid, pulse, rainbow, color fade, chase, theater, fire, and sparkle.
- SSD1306 OLED status display with WiFi state, IP address, mode, effect, and brightness.
- Local HTTP API for reading state and changing settings.
- WiFi reconnection attempts while the main loop continues running.

Settings live in memory and return to their defaults after a restart. The controller starts in automatic mode with the LEDs off and a 30-second motion-sensor startup delay.

## Repository layout

```text
firmware/Motionlight/    Arduino sketch and local WiFi configuration
web/                    Vue 3 interface (source to be imported)
hardware/               Pin assignments; schematics and PCB files when available
enclosure/              3D models and printable parts when available
docs/                   HTTP API reference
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

## Adding the web interface

On the home computer, clone this repository and copy the existing Vue project's source and configuration into `web/`. Keep its `package.json` and lockfile; leave out `node_modules/`, `dist/`, local environment files, and any nested `.git` directory. Commit the imported source from this repository.

The UI and firmware should share the API described in [`docs/api.md`](docs/api.md). Control requests use form-encoded fields, not a JSON body. Check the existing UI's requests against that contract when importing it.

The root `.gitattributes` excludes `web/` from GitHub language statistics and classifies the firmware's Arduino sketch and headers as C++, keeping the language summary focused on the embedded controller. All web source remains versioned and browsable.

## Validation

A successful build establishes compiler compatibility, not physical operation. Motion timing, wiring, OLED output, and LED behavior still need to be checked on the actual device.
