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

These are source-code assignments. The circuit is documented in the KiCad schematic [ESP32_LED_Controller.kicad_sch](ESP32_LED_Controller.kicad_sch) and the exported drawing [ESP32_LED_Controller.pdf](ESP32_LED_Controller.pdf).

PCB source, bill of materials, and assembly photos belong here when available. Change the constants near the top of `firmware/Motionlight/Motionlight.ino` if the physical setup differs.
