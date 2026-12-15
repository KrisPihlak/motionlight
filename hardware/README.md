# Hardware

The firmware currently defines the following connections for a classic ESP32 DevKit:

| Component | Signal | GPIO / configuration |
| --- | --- | --- |
| Addressable LED strip | Data | GPIO 18 |
| LED strip | Pixel configuration | 60 LEDs, GRB order, 800 kHz |
| PIR motion sensor | Output | GPIO 19; HIGH means motion |
| SSD1306 OLED | SDA | GPIO 21 |
| SSD1306 OLED | SCL | GPIO 22 |
| SSD1306 OLED | Display | 128 × 64 pixels; I²C address `0x3C` |

These are source-code assignments, not a complete electrical schematic or a record of hardware validation. Power connections, supply sizing, and any required signal conditioning belong in the actual circuit documentation.

Add the circuit schematic, PCB source, bill of materials, and assembly photos here when available. Change the constants near the top of `firmware/Motionlight/Motionlight.ino` if the physical setup differs.
