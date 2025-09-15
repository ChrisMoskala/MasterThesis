#include <WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>

// Piny
#define MQ2_PIN 36 // VP corresponds to GPIO36
#define BUZZER_PIN 4 // D4
#define DHT_PIN 13 // D13
#define DHT_TYPE DHT22 // Model
#define BUTTON 15   // D15
#define LED_PIN 2    // ESP32 diode
#define BLINK_DURATION 5 // 5 seconds of led diode blinking

// Wifi
#define SSID "Kremowka" // Wifi name
#define PASSWORD "21372137"

// MQTT broker
#define MQTT_SERVER "test.mosquitto.org"
#define MQTT_PORT 1883
#define MQTT_TOPIC_SEND "uganda"
#define MQTT_TOPIC_RECEIVE "tunaktunaktun"
#define INTERVAL 1000 // 1 second

#define CUSTOM_MESSAGE 0
#define NO_SMOKE_LEVEL 1
#define LOW_SMOKE_LEVEL 2
#define MEDIUM_SMOKE_LEVEL 3
#define HIGH_SMOKE_LEVEL 4
#define CRITICAL_SMOKE_LEVEL 5
#define NO_FIRE_HEAT_LEVEL 40.00
#define NO_FIRE_HUMIDITY_LEVEL 60.00
#define POTENTIAL_FIRE_HEAT_LEVEL 60.00
#define POTENTIAL_FIRE_HUMIDITY_LEVEL 65.00
#define INITIAL_FIRE_HEAT_LEVEL 80
#define INITIAL_FIRE_HUMIDITY_LEVEL 70
#define FIRE_HEAT_LEVEL 100
#define FIRE_HUMIDITY_LEVEL 75
#define LOCATION "room"
#define MANUAL_MESSAGE_DURATION 10

#define NO_SMOKE_LEVEL_VALUE 200
#define LOW_SMOKE_LEVEL_VALUE 400
#define MEDIUM_SMOKE_LEVEL_VALUE 1200
#define HIGH_SMOKE_LEVEL_VALUE 2000

int mq2Value;
int buttonState;
int smokeLevel;
float humidity;
float temperature;
bool buzzerState = HIGH;
bool ledBlinking = false;
unsigned long ledStartTime = 0;
unsigned long ledPrevMillis = 0;
bool manualMessageActive = false;
unsigned long lastPublishTime = 0;
unsigned long manualMessageStart = 0;
unsigned long now;
String payload;

WiFiClient espClient;
PubSubClient client(espClient);
DHT dht(DHT_PIN, DHT_TYPE);

void setup_wifi() {
  Serial.println();
  Serial.print("Connecting to ");
  Serial.println(SSID);

  WiFi.begin(SSID, PASSWORD);

  while (WiFi.status() != WL_CONNECTED) {
    delay(INTERVAL);
    Serial.println("waiting for WiFi");
  }

  Serial.println();
  Serial.println("WiFi connected");
  Serial.print("IP address: ");
  Serial.println(WiFi.localIP());
}

void callback(char* topic, byte* payload, unsigned int length) {
  String msg;
  for (unsigned int i = 0; i < length; i++) {
    msg += (char)payload[i];
  }

  if (String(topic) == MQTT_TOPIC_RECEIVE) {
    if (msg == "1") {
      ledBlinking = true;
      manualMessageActive = false;
    } else if (msg == "0") {

      manualMessageActive = false;
      // pojedynczy błysk
      digitalWrite(LED_PIN, HIGH);
      delay(INTERVAL);
      digitalWrite(LED_PIN, LOW);
    }
  }
}


void reconnect_mqtt() {
  while (!client.connected()) {
    Serial.print("Connecting to MQTT...");
    if (client.connect("ESP32Client21372137")) {
      Serial.println("connected");
      client.subscribe(MQTT_TOPIC_RECEIVE);
    } else {
      Serial.print("failed, rc=");
      Serial.print(client.state());
      Serial.println(" try again in 5 seconds");
      delay(5000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  delay(INTERVAL);

  // Set analog attenuation for full 3.3V range
  analogSetAttenuation(ADC_11db);

  pinMode(BUTTON, INPUT_PULLUP); // D15 as input

  pinMode(BUZZER_PIN, OUTPUT); // D4 as output
  digitalWrite(BUZZER_PIN, buzzerState);

  // Initialize DHT sensor
  dht.begin();

  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  setup_wifi();
  client.setServer(MQTT_SERVER, MQTT_PORT);
  client.setCallback(callback);
  reconnect_mqtt();
}

void loop() {

  if (!client.connected()) {
    reconnect_mqtt();
  }

  client.loop(); // maintain MQTT connection

  if (ledBlinking) {
    for (int seconds = 0; seconds < BLINK_DURATION; seconds++){
      digitalWrite(LED_PIN, !digitalRead(LED_PIN));
      delay(INTERVAL/2);
      digitalWrite(LED_PIN, !digitalRead(LED_PIN));
      delay(INTERVAL/2);
    }
      ledBlinking = false;
      digitalWrite(LED_PIN, LOW);
    }
  // Read MQ-2 sensor
  mq2Value = analogRead(MQ2_PIN);
  Serial.print("MQ-2 analog value: ");
  Serial.println(mq2Value);

  // Read DHT22
  humidity = dht.readHumidity();
  temperature = dht.readTemperature();

  // Check if any reads failed
  if (isnan(humidity) || isnan(temperature)) {
    Serial.println("Failed to read from DHT sensor!");
  } else {
    Serial.print("Temperature: ");
    Serial.print(temperature);
    Serial.print(" °C, Humidity: ");
    Serial.print(humidity);
    Serial.println(" %");
  }

  if ((mq2Value < NO_SMOKE_LEVEL_VALUE) && (temperature < NO_FIRE_HEAT_LEVEL) && (humidity < NO_FIRE_HUMIDITY_LEVEL)){
    smokeLevel = NO_SMOKE_LEVEL;
    buzzerState = HIGH;
    digitalWrite(BUZZER_PIN, buzzerState);
  }
  else if (mq2Value > NO_SMOKE_LEVEL_VALUE || (temperature > NO_FIRE_HEAT_LEVEL) || (humidity > NO_FIRE_HUMIDITY_LEVEL)) {
    smokeLevel = LOW_SMOKE_LEVEL;
    buzzerState = HIGH;
    digitalWrite(BUZZER_PIN, buzzerState);
  }
   else if (mq2Value > LOW_SMOKE_LEVEL_VALUE || (temperature > POTENTIAL_FIRE_HEAT_LEVEL) || (humidity > POTENTIAL_FIRE_HUMIDITY_LEVEL)) {
    smokeLevel = MEDIUM_SMOKE_LEVEL;
    buzzerState = HIGH;
    digitalWrite(BUZZER_PIN, buzzerState);
  }
   else if (mq2Value > MEDIUM_SMOKE_LEVEL_VALUE || (temperature > INITIAL_FIRE_HEAT_LEVEL) || (humidity > INITIAL_FIRE_HUMIDITY_LEVEL)) {
    smokeLevel = HIGH_SMOKE_LEVEL;
    buzzerState = LOW;
    digitalWrite(BUZZER_PIN, buzzerState);
  }
   else if (mq2Value > HIGH_SMOKE_LEVEL_VALUE || (temperature > FIRE_HEAT_LEVEL) || (humidity > FIRE_HUMIDITY_LEVEL)){
    smokeLevel = CRITICAL_SMOKE_LEVEL;
    buzzerState = LOW;
    digitalWrite(BUZZER_PIN, buzzerState);
  }
  else {
    smokeLevel = NO_SMOKE_LEVEL;
    buzzerState = HIGH;
    digitalWrite(BUZZER_PIN, buzzerState);
  }
  // Read button state (LOW when pressed, HIGH when released)
  buttonState = digitalRead(BUTTON);

  now = millis();

  // Sprawdzamy, czy włączamy manual message
  if (buttonState == LOW && smokeLevel == NO_SMOKE_LEVEL && !manualMessageActive) {
    manualMessageActive = true;
    manualMessageStart = now;
    lastPublishTime = 0; // od razu wyślemy pierwszą wiadomość
  }

 // Jeśli manual message aktywny, wysyłamy co INTERVAL
  if (manualMessageActive) {
    if (now - lastPublishTime >= INTERVAL) {
      payload = String(CUSTOM_MESSAGE) + "/" + LOCATION;
      client.publish(MQTT_TOPIC_SEND, payload.c_str());
      lastPublishTime = now;
    }
    // Sprawdzamy, czy minął czas trwania manual message
    if (now - manualMessageStart >= MANUAL_MESSAGE_DURATION * 1000UL) {
      manualMessageActive = false;
    }
  } else {
    // Normalny tryb – wysyłamy poziom dymu
    if (now - lastPublishTime >= INTERVAL) {
      payload = String(smokeLevel) + "/" + LOCATION;
      client.publish(MQTT_TOPIC_SEND, payload.c_str());
      lastPublishTime = now;
    }
  }

  delay(INTERVAL/2); // wait 0.5 seconds
}
