// Fake vest for testing the app: sends random readings over BLE in the agreed format.
// BOOT button (GPIO0) = SOS, GPIO14 to GND = false alarm, Serial 'f' = fall, 'h' = heat.
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLE2902.h>

#define SERVICE_UUID  "7a1e0001-3c4d-4b5e-9f60-a1b2c3d4e5f6"
#define READINGS_UUID "7a1e0002-3c4d-4b5e-9f60-a1b2c3d4e5f6"
#define ALERTS_UUID   "7a1e0003-3c4d-4b5e-9f60-a1b2c3d4e5f6"
#define SOS_PIN 0
#define CANCEL_PIN 14
#define SEND_MS 5000

BLECharacteristic *readingsChar, *alertsChar;
bool connected = false;
int alertId = 0, lastAlertId = -1;
unsigned long lastSend = 0, lastPress = 0;

class ServerCB : public BLEServerCallbacks {
  void onConnect(BLEServer *s) { connected = true; Serial.println("Phone connected"); }
  void onDisconnect(BLEServer *s) { connected = false; Serial.println("Phone disconnected"); BLEDevice::startAdvertising(); }
};

float heatIndex(float c, float rh) {
  float t = c * 1.8 + 32;
  float hi = 0.5 * (t + 61 + (t - 68) * 1.2 + rh * 0.094);
  if (hi >= 80)
    hi = -42.379 + 2.04901523 * t + 10.14333127 * rh - 0.22475541 * t * rh - 0.00683783 * t * t
         - 0.05481717 * rh * rh + 0.00122874 * t * t * rh + 0.00085282 * t * rh * rh - 0.00000199 * t * t * rh * rh;
  return (hi - 32) / 1.8;
}

void sendAlert(const char *type) {
  char buf[96];
  if (!strcmp(type, "CANCEL")) {
    if (lastAlertId < 0) return;
    snprintf(buf, sizeof buf, "{\"id\":%d,\"type\":\"CANCEL\",\"ref\":%d}", ++alertId, lastAlertId);
    lastAlertId = -1;
  } else {
    snprintf(buf, sizeof buf, "{\"id\":%d,\"type\":\"%s\"}", ++alertId, type);
    lastAlertId = alertId;
  }
  alertsChar->setValue(buf);
  if (connected) alertsChar->indicate();
  Serial.println(buf);
}

void sendReading() {
  float air = random(370, 420) / 10.0, hum = random(300, 400) / 10.0;
  char buf[200];
  snprintf(buf, sizeof buf,
           "{\"hr\":%ld,\"spo2\":%ld,\"skin\":%.1f,\"air\":%.1f,\"hum\":%.1f,\"hi\":%.1f,\"gas\":%ld,\"bat\":%d,\"teg\":%.2f,\"sol\":%.2f}",
           random(80, 100), random(95, 99), random(348, 362) / 10.0, air, hum, heatIndex(air, hum),
           random(48000, 56000), 80, random(8, 12) / 100.0, random(180, 300) / 100.0);
  readingsChar->setValue(buf);
  readingsChar->notify();
  Serial.println(buf);
}

void setup() {
  Serial.begin(115200);
  pinMode(SOS_PIN, INPUT_PULLUP);
  pinMode(CANCEL_PIN, INPUT_PULLUP);

  BLEDevice::init("VitaGuard-01");
  BLEDevice::setMTU(247);
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ServerCB());
  BLEService *svc = server->createService(SERVICE_UUID);

  readingsChar = svc->createCharacteristic(READINGS_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  readingsChar->addDescriptor(new BLE2902());
  alertsChar = svc->createCharacteristic(ALERTS_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_INDICATE);
  alertsChar->addDescriptor(new BLE2902());
  svc->start();

  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SERVICE_UUID);
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("Advertising as VitaGuard-01");
}

void loop() {
  if (connected && millis() - lastSend > SEND_MS) {
    lastSend = millis();
    sendReading();
  }
  if (millis() - lastPress > 400) {
    if (!digitalRead(SOS_PIN)) { lastPress = millis(); sendAlert("SOS"); }
    if (!digitalRead(CANCEL_PIN)) { lastPress = millis(); sendAlert("CANCEL"); }
  }
  if (Serial.available()) {
    char c = Serial.read();
    if (c == 'f') sendAlert("FALL");
    if (c == 'h') sendAlert("HEAT");
  }
}
