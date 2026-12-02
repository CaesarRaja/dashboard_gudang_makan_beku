
#include <DHT.h>
#include <WiFi.h>
#include <PubSubClient.h>

// Definisi Pin & Tipe Sensor
#define DHT_PIN 4
#define DHT_TYPE DHT22
#define COOLER_PIN 26

// Parameter ambang batas suhu gudang
const float TEMP_LIMIT_HIGH = -18.0;
const float TEMP_LIMIT_LOW  = -22.0;
const float TEMP_ALARM_HIGH = -15.0;
const float HUMID_ALARM_HIGH = 85.0;

// Konfigurasi Wi-Fi
const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASSWORD = "";

// Konfigurasi MQTT HiveMQ
const char* MQTT_SERVER = "broker.hivemq.com";
const int MQTT_PORT = 1883;
const char* MQTT_TOPIC = "gudang_beku/kelompok_3/data";

// Objek koneksi
WiFiClient espClient;
PubSubClient mqttClient(espClient);

DHT dht(DHT_PIN, DHT_TYPE);

bool coolerOn = false;
bool alarmState = false;
unsigned long sampleId = 0;
unsigned long lastSampleTime = 0;
const unsigned long SAMPLE_INTERVAL = 5000;

// Mengatur kondisi cooler
void setCooler(bool status) {
  coolerOn = status;
  digitalWrite(COOLER_PIN, status ? HIGH : LOW);
}

// Menghubungkan ke Wi-Fi
void connectWiFi() {
  Serial.print("Menghubungkan ke Wi-Fi");

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.println("Wi-Fi Terhubung!");
  Serial.print("IP Address: ");
  Serial.println(WiFi.localIP());
}

// Menghubungkan ke MQTT HiveMQ
void reconnectMQTT() {
  while (!mqttClient.connected()) {
    Serial.print("Menghubungkan ke MQTT...");

    String clientId = "ESP32-Gudang-Beku-" +
                      String(random(0xffff), HEX);

    if (mqttClient.connect(clientId.c_str())) {
      Serial.println("Terhubung ke HiveMQ!");
    } else {
      Serial.print("Gagal, status: ");
      Serial.println(mqttClient.state());
      delay(2000);
    }
  }
}

// Mengirim data sensor dalam format JSON
void publishMQTT(float temp, float humidity) {
  if (!mqttClient.connected()) {
    reconnectMQTT();
  }

  String statusCooler = coolerOn ? "ON" : "OFF";

  String payload = "{";
  payload += "\"temp\":";
  payload += String(temp, 1);
  payload += ",\"humidity\":";
  payload += String(humidity, 1);
  payload += ",\"status_cooler\":\"";
  payload += statusCooler;
  payload += "\"}";

  if (mqttClient.publish(MQTT_TOPIC, payload.c_str())) {
    Serial.print("MQTT Terkirim: ");
    Serial.println(payload);
  } else {
    Serial.println("Gagal mengirim data MQTT!");
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(COOLER_PIN, OUTPUT);
  setCooler(false);

  dht.begin();

  // Koneksi Wi-Fi
  connectWiFi();

  // Konfigurasi MQTT
  mqttClient.setServer(MQTT_SERVER, MQTT_PORT);
  reconnectMQTT();

  Serial.println("=== Sistem Monitoring Gudang Beku Siap ===");
}

void loop() {
  // Memeriksa koneksi Wi-Fi
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  // Memeriksa koneksi MQTT
  if (!mqttClient.connected()) {
    reconnectMQTT();
  }

  mqttClient.loop();

  unsigned long currentTime = millis();

  if (currentTime - lastSampleTime >= SAMPLE_INTERVAL) {
    lastSampleTime = currentTime;
    sampleId++;

    float temp_c = dht.readTemperature();
    float humidity_pct = dht.readHumidity();

    bool valid = !isnan(temp_c) && !isnan(humidity_pct);

    if (!valid) {
      // Fail-Safe Mode
      // Jika sensor gagal dibaca, cooler dinyalakan paksa
      setCooler(true);
      alarmState = true;

      Serial.println("[ERR] Sensor Gagal Dibaca! Fail-Safe Active (Cooler ON)");

    } else {
      // Logika Hysteresis Gudang Beku
      if (temp_c >= TEMP_LIMIT_HIGH) {
        setCooler(true);
      } else if (temp_c <= TEMP_LIMIT_LOW) {
        setCooler(false);
      }
      // Di antara -22°C dan -18°C,
      // status cooler tidak berubah

      // Evaluasi Kondisi Alarm
      alarmState = (temp_c >= TEMP_ALARM_HIGH ||
                    humidity_pct >= HUMID_ALARM_HIGH);

      // Cetak Log Serial Monitor
      Serial.print("Sample #");
      Serial.print(sampleId);

      Serial.print(" | Suhu: ");
      Serial.print(temp_c, 1);
      Serial.print(" °C");

      Serial.print(" | RH: ");
      Serial.print(humidity_pct, 1);
      Serial.print(" %");

      Serial.print(" | Cooler: ");
      Serial.print(coolerOn ? "ON" : "OFF");

      Serial.print(" | Alarm: ");
      Serial.println(alarmState ? "AKTIF" : "NORMAL");

      // Mengirim data ke MQTT
      publishMQTT(temp_c, humidity_pct);
    }
  }
}
