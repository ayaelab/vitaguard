// What the public homepage assistant knows: a fixed description of the project (no site data)
export const ABOUT = `VitaGuard is a capstone engineering project: an intelligent safety vest for high-risk workplaces such as
construction sites, manufacturing facilities and power plants, powered by solar energy harvesting.

HARDWARE
- Microcontroller: ESP32-S3 in the vest.
- Vest sensors: an MPU-6050 accelerometer on the back for fall detection and motion, a BME688 sensor for air temperature,
  humidity and air quality (gas resistance), and an INA226 that measures battery voltage and charging current.
- Upper-arm band: a MAX30101 sensor for heart rate and blood oxygen (SpO2, measured when the worker is still), a MAX30205
  skin temperature sensor, and a second MPU-6050 to tell when the arm is moving.
- A buzzer and one pushbutton: hold for 1 second to send an SOS, short press to cancel the current alert.
- Power: rigid solar panels, a boost charger and a lithium battery. Power saving: the CPU runs at 80 MHz, sensors sleep
  between readings, and at a critical battery level the vest sends a final warning and goes into deep sleep.

HOW DETECTION WORKS
- Falls: a TinyML model trained with Edge Impulse runs on the ESP32-S3, reading the back accelerometer 50 times a second.
- Heat stress: the heat index (from air temperature and humidity), skin temperature and heart rate are checked together.
- Abnormal heart rate, low blood oxygen, poor air quality (gas resistance well below the clean-air baseline) and low battery
  are also detected.
- When a hazard is found the buzzer sounds first, giving the worker 3 seconds to cancel a false alarm with the button.
- The thresholds are being tuned during testing.

THE SYSTEM
- The vest sends readings every few seconds over Bluetooth Low Energy to the worker's phone, carried in a vest pocket.
- Worker phone app: green, yellow and red status cards in plain language, alerts with advice, SOS from the phone (which also
  sounds the vest buzzer), "I'm OK, false alarm", the phone's location attached to every alert, danger zone alerts,
  "OK to return to work" once readings are normal again, and automatic escalation if there is no movement after a fall.
- Data goes to the cloud (Firebase) and appears live on the supervisor website: a site map with danger zones, every
  worker's status, an alert feed (acknowledging an alert tells the worker help is coming), history graphs, reports with
  hours worked, and an AI assistant.

PROJECT STATUS
- The worker app and supervisor website are essentially complete, the hardware is fully assembled, and the team is now
  testing the complete system. The project will be presented as a poster at the World Congress on Undergraduate Research
  (WorldCUR 2027).`;

export function aboutPrompt(history: { role: 'user' | 'assistant'; text: string }[], question: string) {
  const convo = history.slice(-8).map((m) => `${m.role === 'user' ? 'Visitor' : 'Assistant'}: ${m.text}`).join('\n');
  return `You are "Ask VitaGuard", the assistant on the public website of the VitaGuard project.
Answer the visitor's question in 1 to 4 short sentences of friendly, plain English, using ONLY the information below.
If the answer is not there, say you don't know and suggest a related question you can answer. Supervisors can log in to
ask about their own site's data. Do not invent specifications or numbers. Do not use em dashes or markdown.

${ABOUT}

CONVERSATION SO FAR
${convo || '(none)'}

Visitor: ${question}`;
}

// Demo mode only: canned answers built from the same description
const A: [RegExp, string][] = [
  [/fall/, 'Falls are detected by a TinyML model trained with Edge Impulse that runs on the ESP32-S3 inside the vest. It reads the back accelerometer 50 times a second. If a fall is detected the buzzer sounds first, so the worker can cancel a false alarm within 3 seconds, and if they do not move afterwards the alert is escalated to the supervisor.'],
  [/power|solar|battery|charg|energy/, 'The vest is powered by rigid solar panels that charge a lithium battery through a boost charger. To make the battery last longer, the processor runs at a low speed and the sensors sleep between readings. If the battery becomes critical, the vest sends a final warning and goes to sleep.'],
  [/sensor|measure|hardware|component/, 'The vest has an ESP32-S3, an accelerometer for falls, a BME688 for air temperature, humidity and air quality, and a battery monitor. An upper-arm band measures heart rate, blood oxygen and skin temperature.'],
  [/heat|hot|temperature/, 'Heat stress is flagged by checking the heat index (from air temperature and humidity), skin temperature and heart rate together. The worker sees plain advice on their phone, such as resting in the shade, and the supervisor is alerted.'],
  [/air|gas/, 'A BME688 gas sensor in the vest watches the air around the worker. When its reading drops well below the clean-air baseline, it raises a poor air quality alert.'],
  [/sos|button|cancel|false alarm/, 'There is one button on the vest: hold it for 1 second to send an SOS, or press it briefly to cancel an alert. Workers can also send an SOS from the phone app, which sounds the vest buzzer too.'],
  [/app|phone|bluetooth|ble/, 'The vest connects to the worker\'s phone over Bluetooth Low Energy. The app shows green, yellow and red status cards, gives advice when something is wrong, attaches the phone\'s location to alerts and warns about danger zones.'],
  [/supervisor|dashboard|website|alert/, 'Supervisors see every worker live on the dashboard: a site map with danger zones, status cards, an alert feed and history graphs. When they acknowledge an alert, the worker\'s phone shows that help is coming.'],
  [/status|stage|progress|done|test|worldcur|conference|poster/, 'The worker app and supervisor website are essentially complete and the hardware is fully assembled. The team is now testing the complete system, and the project will be presented as a poster at WorldCUR 2027.'],
  [/what is|about|who|vitaguard/, 'VitaGuard is a smart safety vest for construction sites and other high-risk workplaces. It detects falls, abnormal vital signs, heat stress and poor air quality, alerts supervisors in real time, and is powered by solar energy harvesting.'],
];
export function demoAbout(q: string) {
  const t = q.toLowerCase();
  return (A.find(([re]) => re.test(t))?.[1]) ?? "I don't know that one. You can ask me how fall detection works, how the vest is powered, what sensors it uses or what stage the project is at.";
}
