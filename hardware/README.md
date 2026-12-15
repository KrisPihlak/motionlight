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

## PIR connector: physical orientation

For the HC-SR501 used here, hold the module with the **component side facing you**, the
**three-pin connection header at the top**, the **two adjustment trimmers at the bottom**,
and the **yellow H/L jumper on the left**. The white lens faces away from you.
The schematic includes a rear-view drawing in this orientation.

| Physical position in this view | J4 schematic pin | Signal | Connect to |
| --- | --- | --- | --- |
| Left | 3 | GND | Common ground: ESP32 GND and the 5 V supply negative |
| Middle | 2 | OUT | ESP32 D19 / GPIO19 |
| Right | 1 | VCC | +5 V supply |

**Eesti keeles:** vaata andurit komponentide poolt, kolm ühenduspinni üleval,
reguleerimiskruvid all ja kollane jumper vasakul. Vasakult paremale:
**GND - OUT - VCC**. Valge kuppel jääb sinust eemale.

If the module is rotated 180 degrees in that same rear view (header at the bottom and
yellow jumper on the right, as in the measurement close-up), the order is instead
**VCC - OUT - GND** from left to right. The middle pin is still OUT.

The ground pin was checked for continuity to BISS0001 pin 7 (VSS/GND), and the corrected
wiring was tested on the assembled controller. Revision 1.1 corrects J4 pins 2 and 3:
**pin 2 is OUT to GPIO19; pin 3 is GND**. Pin 1 remains VCC. Do not ground the OUT pin.
Verify the pinout of a different replacement module before connecting it.

To regenerate the PDF with KiCad 10, run from the repository root:

```powershell
kicad-cli sch export pdf --no-background-color --output hardware/ESP32_LED_Controller.pdf hardware/ESP32_LED_Controller.kicad_sch
```

PCB source, bill of materials, and assembly photos belong here when available. Change the constants near the top of `firmware/Motionlight/Motionlight.ino` if the physical setup differs.
