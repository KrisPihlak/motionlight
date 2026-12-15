#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <LittleFS.h>
#include <ESPmDNS.h>
#include <esp_ota_ops.h>
#include <Adafruit_NeoPixel.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <math.h>

// ============================================================
// WIFI
// ============================================================

#if __has_include("secrets.h")
#include "secrets.h"
#else
#include "secrets.example.h"
#endif

// ============================================================
// HARDWARE
// ============================================================

constexpr uint8_t LED_PIN = 18;
constexpr uint16_t LED_COUNT = 60;

constexpr uint8_t PIR_PIN = 19;

constexpr uint8_t OLED_SDA = 21;
constexpr uint8_t OLED_SCL = 22;
constexpr uint8_t OLED_ADDRESS = 0x3C;

constexpr uint8_t OLED_WIDTH = 128;
constexpr uint8_t OLED_HEIGHT = 64;

// ============================================================
// SETTINGS / LIMITS
// ============================================================

constexpr uint8_t MIN_BRIGHTNESS = 1;
constexpr uint8_t MAX_BRIGHTNESS = 70;

constexpr uint8_t MIN_SPEED = 1;
constexpr uint8_t MAX_SPEED = 100;

constexpr uint8_t MIN_INTENSITY = 1;
constexpr uint8_t MAX_INTENSITY = 100;

constexpr uint32_t DEFAULT_TIMEOUT_SECONDS = 30;
constexpr uint32_t MIN_TIMEOUT_SECONDS = 5;
constexpr uint32_t MAX_TIMEOUT_SECONDS = 3600;

constexpr uint32_t PIR_STARTUP_DELAY_MS = 30000;
constexpr uint32_t OLED_UPDATE_INTERVAL_MS = 500;
constexpr uint32_t WIFI_RETRY_INTERVAL_MS = 10000;
constexpr char MDNS_HOSTNAME[] = "smartled";

// ============================================================
// OBJECTS
// ============================================================

WebServer server(80);

Adafruit_NeoPixel strip(
    LED_COUNT,
    LED_PIN,
    NEO_GRB + NEO_KHZ800
);

Adafruit_SSD1306 display(
    OLED_WIDTH,
    OLED_HEIGHT,
    &Wire,
    -1
);

// ============================================================
// STATE
// ============================================================

struct LedSettings {
    bool power = false;

    uint8_t red = 255;
    uint8_t green = 0;
    uint8_t blue = 0;

    uint8_t brightness = 30;

    String effect = "solid";

    uint8_t speed = 50;
    uint8_t intensity = 50;
};

struct AppState {
    bool automaticMode = true;
    bool motionDetected = false;

    uint32_t timeoutSeconds = DEFAULT_TIMEOUT_SECONDS;
    uint32_t lastMotionTime = 0;
};

LedSettings led;
AppState app;

bool oledAvailable = false;
bool filesystemAvailable = false;
bool mdnsStarted = false;
uint32_t lastMdnsAttempt = 0;
uint32_t maxLoopGapUs = 0;
uint32_t maxHttpHandleUs = 0;

uint32_t lastDisplayUpdate = 0;
uint32_t lastWifiAttempt = 0;
uint32_t lastAnimationUpdate = 0;
uint32_t animationFrame = 0;

uint16_t rainbowOffset = 0;
uint16_t fadeOffset = 0;
uint16_t chasePosition = 0;
uint16_t theaterOffset = 0;

// ============================================================
// HELPERS
// ============================================================

uint32_t currentColor() {
    return strip.Color(led.red, led.green, led.blue);
}

uint32_t scaleColor(uint32_t color, float scale) {
    uint8_t r = (uint8_t)(((color >> 16) & 0xFF) * scale);
    uint8_t g = (uint8_t)(((color >> 8) & 0xFF) * scale);
    uint8_t b = (uint8_t)((color & 0xFF) * scale);

    return strip.Color(r, g, b);
}

void fillStrip(uint32_t color) {
    for (uint16_t i = 0; i < LED_COUNT; i++) {
        strip.setPixelColor(i, color);
    }
}

bool parseColor(String value) {
    value.trim();

    if (value.startsWith("#")) {
        value.remove(0, 1);
    }

    if (value.length() != 6) {
        return false;
    }

    char* endPtr;

    long parsed = strtol(value.c_str(), &endPtr, 16);

    if (*endPtr != '\0') {
        return false;
    }

    led.red = (parsed >> 16) & 0xFF;
    led.green = (parsed >> 8) & 0xFF;
    led.blue = parsed & 0xFF;

    return true;
}

String colorToHex() {
    char buffer[8];

    snprintf(
        buffer,
        sizeof(buffer),
        "#%02X%02X%02X",
        led.red,
        led.green,
        led.blue
    );

    return String(buffer);
}

bool isValidEffect(String effect) {
    return
        effect == "solid" ||
        effect == "pulse" ||
        effect == "rainbow" ||
        effect == "color_fade" ||
        effect == "chase" ||
        effect == "theater" ||
        effect == "fire" ||
        effect == "sparkle";
}

void resetAnimation() {
    animationFrame = 0;
    rainbowOffset = 0;
    fadeOffset = 0;
    chasePosition = 0;
    theaterOffset = 0;

    lastAnimationUpdate = millis();

    strip.clear();
    strip.show();
}

uint32_t getAnimationInterval() {
    // Speed 1 = slow, speed 100 = fast
    return map(led.speed, 1, 100, 100, 10);
}

// ============================================================
// LED EFFECTS
// ============================================================

void effectSolid() {
    fillStrip(currentColor());
}

void effectPulse() {
    float phase = (animationFrame % 200) / 200.0f;

    float wave = (sin(phase * TWO_PI) + 1.0f) / 2.0f;

    // Intensity controls how deeply the light fades.
    float minimum = 1.0f - (led.intensity / 100.0f);

    float brightnessScale = minimum + (wave * (1.0f - minimum));

    fillStrip(scaleColor(currentColor(), brightnessScale));
}

void effectRainbow() {
    for (uint16_t i = 0; i < LED_COUNT; i++) {
        uint16_t hue = rainbowOffset + (i * 65536UL / LED_COUNT);

        strip.setPixelColor(i, strip.ColorHSV(hue));
    }

    rainbowOffset += map(led.speed, 1, 100, 32, 1500);
}

void effectColorFade() {
    uint16_t hue = fadeOffset;

    uint32_t color = strip.ColorHSV(hue, 255, 255);

    fillStrip(color);

    fadeOffset += map(led.speed, 1, 100, 8, 500);
}

void effectChase() {
    strip.clear();

    uint8_t tailLength = map(led.intensity, 1, 100, 2, 20);

    for (uint8_t i = 0; i < tailLength; i++) {
        int pixel = chasePosition - i;

        while (pixel < 0) {
            pixel += LED_COUNT;
        }

        float brightnessScale = 1.0f - ((float)i / tailLength);

        strip.setPixelColor(
            pixel,
            scaleColor(currentColor(), brightnessScale)
        );
    }

    chasePosition++;

    if (chasePosition >= LED_COUNT) {
        chasePosition = 0;
    }
}

void effectTheater() {
    strip.clear();

    for (uint16_t i = 0; i < LED_COUNT; i++) {
        if ((i + theaterOffset) % 3 == 0) {
            strip.setPixelColor(i, currentColor());
        }
    }

    theaterOffset++;

    if (theaterOffset >= 3) {
        theaterOffset = 0;
    }
}

void effectFire() {
    for (uint16_t i = 0; i < LED_COUNT; i++) {
        uint8_t heat = random(100, 256);

        // Intensity controls the fire's variation.
        heat = map(
            heat,
            0,
            255,
            255 - led.intensity,
            255
        );

        uint8_t red = heat;
        uint8_t green = random(0, heat / 2 + 1);
        uint8_t blue = random(0, 10);

        strip.setPixelColor(i, strip.Color(red, green, blue));
    }
}

void effectSparkle() {
    // Keep the underlying color.
    fillStrip(currentColor());

    // Intensity controls how many sparkles can appear.
    uint8_t sparkleCount = map(led.intensity, 1, 100, 1, 15);

    for (uint8_t i = 0; i < sparkleCount; i++) {
        uint16_t pixel = random(LED_COUNT);

        strip.setPixelColor(pixel, strip.Color(255, 255, 255));
    }
}

// ============================================================
// ANIMATION ENGINE
// ============================================================

void updateAnimation() {
    if (!led.power) {
        strip.clear();
        strip.show();
        return;
    }

    uint32_t now = millis();
    uint32_t interval = getAnimationInterval();

    if (now - lastAnimationUpdate < interval) {
        return;
    }

    lastAnimationUpdate = now;
    animationFrame++;

    switch (led.effect.c_str()[0]) {
        case 's':
            if (led.effect == "solid") {
                effectSolid();
            } else if (led.effect == "sparkle") {
                effectSparkle();
            } else {
                effectSolid();
            }
            break;

        case 'p':
            effectPulse();
            break;

        case 'r':
            effectRainbow();
            break;

        case 'c':
            if (led.effect == "color_fade") {
                effectColorFade();
            } else {
                effectChase();
            }
            break;

        case 't':
            effectTheater();
            break;

        case 'f':
            effectFire();
            break;

        default:
            effectSolid();
            break;
    }

    strip.show();
}

// ============================================================
// WIFI
// ============================================================

void connectWiFi() {
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    lastWifiAttempt = millis();
}

void updateWiFi() {
    if (WiFi.status() == WL_CONNECTED) {
        return;
    }

    uint32_t now = millis();

    if (now - lastWifiAttempt >= WIFI_RETRY_INTERVAL_MS) {
        lastWifiAttempt = now;
        WiFi.disconnect();
        WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    }
}

// ============================================================
// CORS
// ============================================================

void addCorsHeaders() {
    server.sendHeader("Access-Control-Allow-Origin", "*");
    server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    server.sendHeader(
        "Access-Control-Allow-Headers",
        "Content-Type"
    );
}

void handleOptions() {
    addCorsHeaders();
    server.send(204);
}

// ============================================================
// API: STATUS
// ============================================================

void handleStatus() {
    addCorsHeaders();
    server.sendHeader("Cache-Control", "no-store");

    String json = "{";

    json += "\"power\":";
    json += led.power ? "true" : "false";

    json += ",\"mode\":\"";
    json += app.automaticMode ? "auto" : "manual";
    json += "\"";

    json += ",\"brightness\":";
    json += String(led.brightness);

    json += ",\"color\":\"";
    json += colorToHex();
    json += "\"";

    json += ",\"effect\":\"";
    json += led.effect;
    json += "\"";

    json += ",\"speed\":";
    json += String(led.speed);

    json += ",\"intensity\":";
    json += String(led.intensity);

    json += ",\"timeoutSeconds\":";
    json += String(app.timeoutSeconds);

    json += ",\"motionDetected\":";
    json += app.motionDetected ? "true" : "false";

    json += ",\"wifiConnected\":";
    json += WiFi.status() == WL_CONNECTED ? "true" : "false";

    json += ",\"ip\":\"";
    json += WiFi.status() == WL_CONNECTED
        ? WiFi.localIP().toString()
        : "";
    json += "\"";

    json += "}";

    server.send(200, "application/json", json);
}

// ============================================================
// API: CONTROL
// ============================================================

void handleControl() {
    addCorsHeaders();
    server.sendHeader("Cache-Control", "no-store");

    bool changed = false;

    // POWER
    if (server.hasArg("power")) {
        bool newPower = server.arg("power") == "1";

        led.power = newPower;

        // A manual power command switches out of automatic mode.
        app.automaticMode = false;

        changed = true;
    }

    // MODE
    if (server.hasArg("mode")) {
        String mode = server.arg("mode");

        if (mode == "auto") {
            app.automaticMode = true;
            app.lastMotionTime = millis();
        } else if (mode == "manual") {
            app.automaticMode = false;
        }

        changed = true;
    }

    // BRIGHTNESS
    if (server.hasArg("brightness")) {
        int value = server.arg("brightness").toInt();

        value = constrain(
            value,
            MIN_BRIGHTNESS,
            MAX_BRIGHTNESS
        );

        led.brightness = value;
        strip.setBrightness(map(led.brightness, 0, 100, 0, 255));
        changed = true;
    }

    // COLOR
    if (server.hasArg("color")) {
        if (parseColor(server.arg("color"))) {
            changed = true;
        }
    }

    // EFFECT
    if (server.hasArg("effect")) {
        String effect = server.arg("effect");

        if (isValidEffect(effect)) {
            led.effect = effect;
            resetAnimation();
            changed = true;
        }
    }

    // SPEED
    if (server.hasArg("speed")) {
        int value = server.arg("speed").toInt();

        led.speed = constrain(
            value,
            MIN_SPEED,
            MAX_SPEED
        );

        changed = true;
    }

    // INTENSITY
    if (server.hasArg("intensity")) {
        int value = server.arg("intensity").toInt();

        led.intensity = constrain(
            value,
            MIN_INTENSITY,
            MAX_INTENSITY
        );

        changed = true;
    }

    // TIMEOUT
    if (server.hasArg("timeoutSeconds")) {
        uint32_t value = server.arg("timeoutSeconds").toInt();

        app.timeoutSeconds = constrain(
            value,
            MIN_TIMEOUT_SECONDS,
            MAX_TIMEOUT_SECONDS
        );

        changed = true;
    }

    if (changed) {
        lastAnimationUpdate = 0;
    }

    server.send(200, "application/json", "{\"success\":true}");
}

// ============================================================
// DASHBOARD / DIAGNOSTICS
// ============================================================

void handleDashboard() {
    server.sendHeader("Cache-Control", "no-cache");
    File index;
    if (filesystemAvailable) {
        index = LittleFS.open("/index.html", "r");
    }
    if (!index || index.isDirectory()) {
        server.send(503, "text/plain",
            "Dashboard not installed. Build the web project with npm run build:esp32, "
            "then upload the sketch data folder using the Arduino IDE LittleFS uploader. "
            "The API is still available at /api/status.");
        return;
    }
    server.streamFile(index, "text/html; charset=utf-8");
}

void handleManifest() {
    server.sendHeader("Cache-Control", "no-cache");
    File manifest = LittleFS.open("/manifest.webmanifest", "r");
    if (!manifest || manifest.isDirectory()) {
        server.send(404, "application/json", "{\"error\":\"Not found\"}");
        return;
    }
    // Arduino WebServer's built-in MIME table does not include .webmanifest.
    server.streamFile(manifest, "application/manifest+json");
}

void handleDiagnostics() {
    addCorsHeaders();
    server.sendHeader("Cache-Control", "no-store");
    const esp_partition_t* running = esp_ota_get_running_partition();
    String json;
    json.reserve(640);
    json = "{\"chipModel\":\"";
    json += ESP.getChipModel();
    json += "\",\"flashBytes\":";
    json += String(ESP.getFlashChipSize());
    json += ",\"firmwareBytes\":";
    json += String(ESP.getSketchSize());
    json += ",\"appPartitionBytes\":";
    json += String(running ? running->size : 0);
    json += ",\"freeHeapBytes\":";
    json += String(ESP.getFreeHeap());
    json += ",\"minFreeHeapBytes\":";
    json += String(ESP.getMinFreeHeap());
    json += ",\"largestFreeBlockBytes\":";
    json += String(ESP.getMaxAllocHeap());
    json += ",\"filesystemMounted\":";
    json += filesystemAvailable ? "true" : "false";
    json += ",\"filesystemTotalBytes\":";
    json += String(filesystemAvailable ? LittleFS.totalBytes() : 0);
    json += ",\"filesystemUsedBytes\":";
    json += String(filesystemAvailable ? LittleFS.usedBytes() : 0);
    json += ",\"maxLoopGapUs\":";
    json += String(maxLoopGapUs);
    json += ",\"maxHttpHandleUs\":";
    json += String(maxHttpHandleUs);
    json += ",\"uptimeMs\":";
    json += String(millis());
    json += "}";
    server.send(200, "application/json", json);
}

void updateMDNS() {
    if (WiFi.status() != WL_CONNECTED) {
        if (mdnsStarted) MDNS.end();
        mdnsStarted = false;
        lastMdnsAttempt = 0;
        return;
    }
    if (mdnsStarted) return;
    const uint32_t now = millis();
    if (lastMdnsAttempt != 0 && now - lastMdnsAttempt < WIFI_RETRY_INTERVAL_MS) return;
    lastMdnsAttempt = now;
    mdnsStarted = MDNS.begin(MDNS_HOSTNAME);
    if (mdnsStarted) {
        MDNS.addService("http", "tcp", 80);
        Serial.print("Dashboard: http://");
        Serial.print(WiFi.localIP());
        Serial.println("/ or http://smartled.local/");
    }
}

// ============================================================
// API / STATIC FILE SETUP
// ============================================================

void setupApi() {
    server.on("/api/status", HTTP_GET, handleStatus);

    server.on("/api/control", HTTP_POST, handleControl);

    server.on("/api/status", HTTP_OPTIONS, handleOptions);
    server.on("/api/control", HTTP_OPTIONS, handleOptions);
    server.on("/api/diagnostics", HTTP_GET, handleDiagnostics);
    server.on("/api/diagnostics", HTTP_OPTIONS, handleOptions);

    server.on("/", HTTP_GET, handleDashboard);
    server.on("/index.html", HTTP_GET, handleDashboard);
    if (filesystemAvailable) {
        // Vite fingerprints these files. WebServer streams from flash and sends
        // .gz siblings with the original MIME type and Content-Encoding: gzip.
        server.serveStatic("/assets/", LittleFS, "/assets/", "public, max-age=31536000, immutable");
        server.serveStatic("/icons/", LittleFS, "/icons/", "no-cache");
        server.serveStatic("/favicon.svg", LittleFS, "/favicon.svg", "no-cache");
        server.on("/manifest.webmanifest", HTTP_GET, handleManifest);
    }

    server.onNotFound([]() {
        addCorsHeaders();
        server.sendHeader("Cache-Control", "no-store");

        server.send(
            404,
            "application/json",
            "{\"error\":\"Not found\"}"
        );
    });

    server.begin();
}

// ============================================================
// PIR
// ============================================================

void updatePir() {
    if (!app.automaticMode) {
        return;
    }

    // Allow the PIR sensor to stabilize after startup.
    if (millis() < PIR_STARTUP_DELAY_MS) {
        return;
    }

    bool motion = digitalRead(PIR_PIN) == HIGH;

    app.motionDetected = motion;

    if (motion) {
        app.lastMotionTime = millis();

        if (!led.power) {
            led.power = true;
        }
    }

    if (
        led.power &&
        !motion &&
        millis() - app.lastMotionTime >=
            app.timeoutSeconds * 1000UL
    ) {
        led.power = false;
    }
}

// ============================================================
// OLED
// ============================================================

void updateOLED() {
    if (!oledAvailable) {
        return;
    }

    uint32_t now = millis();

    if (now - lastDisplayUpdate < OLED_UPDATE_INTERVAL_MS) {
        return;
    }

    lastDisplayUpdate = now;

    display.clearDisplay();
    display.setTextColor(SSD1306_WHITE);
    display.setTextSize(1);

    display.setCursor(0, 0);
    display.println("ESP32 SMART LIGHT");

    display.drawLine(0, 10, 127, 10, SSD1306_WHITE);

    display.setCursor(0, 14);
    display.print("WiFi: ");

    if (WiFi.status() == WL_CONNECTED) {
        display.println("Connected");
    } else {
        display.println("Connecting");
    }

    display.setCursor(0, 24);
    display.print("IP: ");

    if (WiFi.status() == WL_CONNECTED) {
        display.println(WiFi.localIP());
    } else {
        display.println("---");
    }

    display.setCursor(0, 34);
    display.print("Mode: ");
    display.println(app.automaticMode ? "AUTO" : "MANUAL");

    display.setCursor(0, 44);
    display.print("Effect: ");
    display.println(led.effect);

    display.setCursor(0, 54);
    display.print("LED: ");
    display.print(led.power ? "ON" : "OFF");

    display.print("  ");
    display.print(led.brightness);
    display.print("%");

    display.display();
}

// ============================================================
// SETUP
// ============================================================

void setup() {
    Serial.begin(115200);

    pinMode(PIR_PIN, INPUT);

    // LEDs
    strip.begin();
    strip.clear();
    strip.show();

    // Brightness is global, so all effects respect this setting.
    strip.setBrightness(
        map(led.brightness, 0, 100, 0, 255)
    );

    // OLED
    Wire.begin(OLED_SDA, OLED_SCL);

    oledAvailable = display.begin(
        SSD1306_SWITCHCAPVCC,
        OLED_ADDRESS
    );

    if (oledAvailable) {
        display.clearDisplay();
        display.setTextColor(SSD1306_WHITE);
        display.setTextSize(1);
        display.setCursor(0, 0);
        display.println("Starting...");
        display.display();
    }

    // PIR initial state
    app.lastMotionTime = millis();

    // WiFi
    connectWiFi();

    // HTTP API
    // Never auto-format: an absent/corrupt filesystem must not erase flash or
    // prevent the light controller and API from starting.
    filesystemAvailable = LittleFS.begin(false);
    Serial.printf("Chip: %s, flash: %u bytes, firmware: %u bytes\n",
        ESP.getChipModel(), ESP.getFlashChipSize(), ESP.getSketchSize());
    if (filesystemAvailable) {
        Serial.printf("LittleFS: %u / %u bytes used\n",
            (unsigned)LittleFS.usedBytes(), (unsigned)LittleFS.totalBytes());
    } else {
        Serial.println("LittleFS unavailable; upload the dashboard filesystem. API remains active.");
    }
    setupApi();

    // Random seed
    randomSeed(analogRead(0));

    Serial.println("ESP32 Smart Light started");
}

// ============================================================
// LOOP
// ============================================================

void loop() {
    static uint32_t previousLoopUs = micros();
    const uint32_t nowUs = micros();
    const uint32_t gapUs = nowUs - previousLoopUs;
    previousLoopUs = nowUs;
    if (gapUs > maxLoopGapUs) maxLoopGapUs = gapUs;

    const uint32_t httpStartUs = micros();
    server.handleClient();
    const uint32_t httpUs = micros() - httpStartUs;
    if (httpUs > maxHttpHandleUs) maxHttpHandleUs = httpUs;

    updateWiFi();
    updateMDNS();
    updatePir();
    updateAnimation();
    updateOLED();
}
