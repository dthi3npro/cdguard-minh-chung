// CDGuard: bam nhanh = 1 mau; giu nut = nhieu mau, tha ra lay trung binh.
// OLED hien so do; moi lan do chi POST 1 ban ghi Firebase qua A7680C.
// Khong relay, khong rung, khong cho pH on dinh, khong sua/gia lap gia tri pH.
// Dau do cap nguon LIEN TUC dung dai dien ap cua no; khong cap qua GPIO ESP32.
// RS485 tu dao chieu: RO->GPIO16, DI->GPIO17, A/B->A/B dau do; GND chung.
// OLED: SDA->GPIO18, SCL->GPIO19. Nut module: OUT->GPIO32, VCC->3V3.
// Modem A7680C: TXD->GPIO25, RXD->GPIO33, nguon rieng dung theo module.
// Thu vien: Adafruit GFX, Adafruit SSD1306. Serial Monitor: 115200.

#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

const uint8_t BUTTON_PIN = 32;
const uint8_t SOIL_ADDR = 1;
const unsigned long SAMPLE_MS = 1000;
const unsigned long MAX_HOLD_MS = 60000;
const char DEVICE_ID[] = "esp32-01";
const char APN[] = "internet"; // Vietnamobile
const char FIREBASE_URL[] =
  "https://cdguard-7700a-default-rtdb.asia-southeast1.firebasedatabase.app/data.json";

HardwareSerial soil(1);
HardwareSerial modem(2);
Adafruit_SSD1306 oled(128, 64, &Wire, -1);
bool oledReady = false;
bool modemReady = false;
int buttonIdle, buttonRaw, buttonStable;
unsigned long buttonChangedAt = 0;

struct Reading {
  float ph, ec, moisture, temp;
};

bool measuring = false;
unsigned long measureStartedAt = 0, lastSampleAt = 0;
unsigned int sampleCount = 0;
Reading sums = {0, 0, 0, 0};
float phFirst = 0, phLast = 0, phMin = 15, phMax = -1;

uint16_t modbusCRC(const uint8_t *data, uint8_t length) {
  uint16_t crc = 0xFFFF;
  for (uint8_t i = 0; i < length; i++) {
    crc ^= data[i];
    for (uint8_t bit = 0; bit < 8; bit++)
      crc = (crc & 1) ? (crc >> 1) ^ 0xA001 : crc >> 1;
  }
  return crc;
}

// Map dang dung tren dau do cua nhom: R00=am*0.1, R01=nhiet*0.1,
// R02=EC uS/cm, R03=pH*0.1. Neu map thuc te khac, khong dung so nay.
bool readSoil(Reading &r) {
  uint8_t request[8] = {SOIL_ADDR, 0x03, 0, 0, 0, 4, 0, 0};
  uint16_t crc = modbusCRC(request, 6);
  request[6] = crc & 0xFF;
  request[7] = crc >> 8;
  while (soil.available()) soil.read();
  soil.write(request, sizeof(request));
  soil.flush();

  uint8_t reply[13];
  uint8_t got = 0;
  unsigned long started = millis();
  while (got < sizeof(reply) && millis() - started < 1200) {
    if (soil.available()) reply[got++] = soil.read();
    else delay(1);
  }
  if (got != sizeof(reply)) {
    Serial.printf("# RS485 timeout: %u/13 byte\n", got);
    return false;
  }
  if (reply[0] != SOIL_ADDR || reply[1] != 0x03 || reply[2] != 8 ||
      (((uint16_t)reply[11] | ((uint16_t)reply[12] << 8)) != modbusCRC(reply, 11))) {
    Serial.println("# RS485 sai dia chi/lenh/CRC");
    return false;
  }

  uint16_t rawMoisture = ((uint16_t)reply[3] << 8) | reply[4];
  int16_t rawTemp = (int16_t)(((uint16_t)reply[5] << 8) | reply[6]);
  uint16_t rawEc = ((uint16_t)reply[7] << 8) | reply[8];
  uint16_t rawPh = ((uint16_t)reply[9] << 8) | reply[10];
  Serial.printf("# Raw R00=%u R01=%d R02=%u R03=%u\n",
                rawMoisture, rawTemp, rawEc, rawPh);
  r.moisture = rawMoisture * 0.1f;
  r.temp = rawTemp * 0.1f;
  r.ec = rawEc;
  r.ph = rawPh * 0.1f;
  return r.ph >= 0 && r.ph <= 14 && r.ec >= 0 && r.ec <= 10000 &&
         r.moisture >= 0 && r.moisture <= 100 && r.temp >= -50 && r.temp <= 100;
}

void show(const char *status, const Reading *r = nullptr) {
  if (!oledReady) return;
  oled.clearDisplay();
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextSize(1);
  oled.setCursor(0, 0);
  oled.println("CDGuard | DO 1 MAU");
  if (r) {
    oled.printf("pH: %.1f  EC: %.0f\n", r->ph, r->ec);
    oled.printf("Am: %.1f%%\n", r->moisture);
    oled.printf("Nhiet: %.1f C\n", r->temp);
  } else {
    oled.println("pH: --  EC: --");
    oled.println("Am: --");
    oled.println("Nhiet: --");
  }
  oled.println(status);
  oled.display();
}

// Doc phan hoi AT; giu gioi han bo nho neu modem tra nhieu du lieu.
bool waitFor(const char *wanted, unsigned long timeoutMs) {
  String response;
  unsigned long started = millis();
  while (millis() - started < timeoutMs) {
    while (modem.available()) {
      response += (char)modem.read();
      if (response.length() > 512) response.remove(0, response.length() - 512);
    }
    if (response.indexOf(wanted) >= 0) {
      Serial.println("<< " + response);
      return true;
    }
    if (response.indexOf("ERROR") >= 0) break;
    delay(10);
  }
  Serial.println("<< " + (response.length() ? response : String("TIMEOUT")));
  return false;
}

bool sendAT(const String &command, const char *wanted, unsigned long timeoutMs) {
  while (modem.available()) modem.read();
  Serial.println(">> " + command);
  modem.println(command);
  return waitFor(wanted, timeoutMs);
}

bool checkRegistration(const char *command, const char *prefix) {
  while (modem.available()) modem.read();
  Serial.print(">> "); Serial.println(command);
  modem.println(command);
  String response;
  unsigned long started = millis();
  while (millis() - started < 2500) {
    while (modem.available()) {
      response += (char)modem.read();
      if (response.length() > 512) response.remove(0, response.length() - 512);
    }
    if (response.indexOf("OK") >= 0 || response.indexOf("ERROR") >= 0) break;
    delay(10);
  }
  Serial.println("<< " + response);
  return response.indexOf(prefix) >= 0 &&
         (response.indexOf(",1") >= 0 || response.indexOf(",5") >= 0);
}

bool registered() {
  for (uint8_t i = 0; i < 15; i++) {
    if (checkRegistration("AT+CEREG?", "+CEREG:") ||
        checkRegistration("AT+CGREG?", "+CGREG:")) return true;
    delay(1000);
  }
  return false;
}

bool connectModem() {
  bool awake = false;
  for (uint8_t i = 0; i < 5 && !awake; i++) awake = sendAT("AT", "OK", 2000);
  if (!awake) return false;
  sendAT("ATE0", "OK", 2000);
  if (!registered()) return false;
  if (!sendAT(String("AT+CGDCONT=1,\"IP\",\"") + APN + "\"", "OK", 5000))
    return false;
  sendAT("AT+CGACT=0,1", "OK", 10000);
  return sendAT("AT+CGACT=1,1", "OK", 20000);
}

bool postFirebase(const Reading &r) {
  char payload[220];
  snprintf(payload, sizeof(payload),
           "{\"device_id\":\"%s\",\"ts\":{\".sv\":\"timestamp\"},"
           "\"values\":{\"ph\":%.2f,\"ec\":%.0f,\"moisture\":%.1f,\"temp\":%.1f}}",
           DEVICE_ID, r.ph, r.ec, r.moisture, r.temp);
  Serial.printf("# POST body: %s\n", payload);

  sendAT("AT+HTTPTERM", "OK", 3000); // bo phien HTTP cu neu co
  if (!sendAT("AT+HTTPINIT", "OK", 10000)) return false;
  bool ok = sendAT(String("AT+HTTPPARA=\"URL\",\"") + FIREBASE_URL + "\"", "OK", 5000) &&
            sendAT("AT+HTTPPARA=\"CONTENT\",\"application/json\"", "OK", 5000) &&
            sendAT(String("AT+HTTPDATA=") + strlen(payload) + ",10000", "DOWNLOAD", 8000);
  if (ok) {
    modem.print(payload);
    ok = waitFor("OK", 10000) &&
         sendAT("AT+HTTPACTION=1", "+HTTPACTION: 1,200,", 45000);
  }
  sendAT("AT+HTTPTERM", "OK", 5000);
  return ok;
}

void takeSample() {
  Reading r;
  lastSampleAt = millis();
  if (!readSoil(r)) {
    show("LOI RS485 - THU LAI");
    return;
  }
  if (sampleCount == 0) phFirst = r.ph;
  phLast = r.ph;
  if (r.ph < phMin) phMin = r.ph;
  if (r.ph > phMax) phMax = r.ph;
  sums.ph += r.ph;
  sums.ec += r.ec;
  sums.moisture += r.moisture;
  sums.temp += r.temp;
  sampleCount++;
  Serial.printf("# MAU %u: pH=%.2f EC=%.0f am=%.1f%% nhiet=%.1f C\n",
                sampleCount, r.ph, r.ec, r.moisture, r.temp);
  char status[32];
  snprintf(status, sizeof(status), "DANG DO: %u MAU", sampleCount);
  show(status, &r);
}

void startMeasure() {
  measuring = true;
  measureStartedAt = millis();
  lastSampleAt = 0;
  sampleCount = 0;
  sums = {0, 0, 0, 0};
  phMin = 15;
  phMax = -1;
  show("DANG DOC RS485...");
  takeSample();
}

void finishMeasure() {
  measuring = false;
  if (sampleCount == 0) {
    show("KHONG CO MAU - KHONG GUI");
    Serial.println("# Khong co mau RS485 hop le; khong gui Firebase");
    return;
  }
  Reading result = {sums.ph / sampleCount, sums.ec / sampleCount,
                    sums.moisture / sampleCount, sums.temp / sampleCount};
  Serial.printf("# KET QUA %u mau/%lu ms: pH tb=%.2f dau=%.2f cuoi=%.2f min=%.2f max=%.2f\n",
                sampleCount, millis() - measureStartedAt, result.ph,
                phFirst, phLast, phMin, phMax);
  show("DA DO - DANG GUI...", &result);
  if (!modemReady) modemReady = connectModem();
  bool sent = modemReady && postFirebase(result);
  if (!sent) modemReady = false;
  show(sent ? "FIREBASE: DA GUI" : "FIREBASE: LOI GUI", &result);
  Serial.println(sent ? "# FIREBASE: OK" : "# FIREBASE: LOI; khong luu offline");
}

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT); // module nut co OUT, cap 3V3; khong phai nut tran
  soil.begin(4800, SERIAL_8N1, 16, 17);
  modem.begin(115200, SERIAL_8N1, 25, 33);
  Wire.begin(18, 19);
  oledReady = oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  if (!oledReady) Serial.println("# Khong tim thay OLED 0x3C");
  delay(200);
  buttonIdle = buttonRaw = buttonStable = digitalRead(BUTTON_PIN);
  show("BAM 1 LAN / GIU DE DO");
  Serial.println("# Cam bien cap nguon lien tuc. Bam nhanh=1 mau; giu=nhieu mau, tha de gui.");
}

void loop() {
  int current = digitalRead(BUTTON_PIN);
  if (current != buttonRaw) {
    buttonRaw = current;
    buttonChangedAt = millis();
  }
  if (current != buttonStable && millis() - buttonChangedAt >= 40) {
    buttonStable = current;
    if (buttonStable != buttonIdle && !measuring) startMeasure();
    else if (buttonStable == buttonIdle && measuring) finishMeasure();
  }
  if (measuring && digitalRead(BUTTON_PIN) != buttonIdle &&
      millis() - lastSampleAt >= SAMPLE_MS) takeSample();
  if (measuring && millis() - measureStartedAt >= MAX_HOLD_MS) finishMeasure();
  delay(2);
}
