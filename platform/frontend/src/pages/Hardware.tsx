import { useEffect, useState } from 'react'
import { Wifi, WifiOff, Cpu, Radio, Terminal } from 'lucide-react'
import { TopBar } from '../components/layout/TopBar'
import { StatusBadge } from '../components/ui/StatusBadge'
import { hardwareApi } from '../api/client'
import { fmt } from '../utils/format'
import type { HardwareStatus } from '../types'

const ESP32_SKETCH = `
// EnergyIQ ESP32 Firmware (PZEM-004T)
// POST readings to the EnergyIQ backend every 2 seconds.

#include <WiFi.h>
#include <HTTPClient.h>
#include <PZEM004Tv30.h>
#include <ArduinoJson.h>

const char* ssid       = "YOUR_SSID";
const char* password   = "YOUR_WIFI_PASSWORD";
const char* serverUrl  = "http://YOUR_SERVER_IP:8000/api/hardware/reading";
const char* apiKey     = "YOUR_API_KEY";

PZEM004Tv30 pzem(Serial2, 16, 17);  // RX=16 TX=17

void setup() {
  Serial.begin(115200);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) delay(500);
  Serial.println("WiFi connected: " + WiFi.localIP().toString());
}

void loop() {
  float voltage      = pzem.voltage();
  float current      = pzem.current();
  float power        = pzem.power();
  float energy       = pzem.energy();
  float frequency    = pzem.frequency();
  float power_factor = pzem.pf();

  if (!isnan(voltage)) {
    HTTPClient http;
    http.begin(serverUrl);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("X-Api-Key", apiKey);

    StaticJsonDocument<256> doc;
    doc["voltage"]       = voltage;
    doc["current"]       = current;
    doc["power"]         = power;
    doc["apparent_power"]= power / (power_factor > 0 ? power_factor : 1);
    doc["power_factor"]  = power_factor;
    doc["frequency"]     = frequency;
    doc["energy_kwh"]    = energy;

    String body;
    serializeJson(doc, body);
    int code = http.POST(body);
    Serial.println("POST " + String(code));
    http.end();
  }
  delay(2000);
}
`.trim()

export default function Hardware() {
  const [status, setStatus] = useState<HardwareStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [showSketch, setShowSketch] = useState(false)

  useEffect(() => {
    hardwareApi.status().then((r) => { setStatus(r.data); setLoading(false) }).catch(() => setLoading(false))
    const t = setInterval(() => hardwareApi.status().then((r) => setStatus(r.data)).catch(() => {}), 5000)
    return () => clearInterval(t)
  }, [])

  if (loading) return <TopBar title="Hardware Integration" />

  const online = status?.esp32_connected ?? false

  return (
    <div>
      <TopBar title="Hardware Integration" subtitle="ESP32 + PZEM-004T connection status" />
      <div className="p-6 space-y-6">

        {/* Connection status */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="card flex items-center gap-4">
            <div className={`p-3 rounded-xl ${online ? 'bg-lime-500/10' : 'bg-slate-500/10'}`}>
              {online ? <Wifi className="w-6 h-6 text-lime-400" /> : <WifiOff className="w-6 h-6 text-slate-500" />}
            </div>
            <div>
              <p className="metric-label mb-1">ESP32</p>
              <StatusBadge online={online} label={online ? 'Connected' : 'Not detected'} />
            </div>
          </div>
          <div className="card flex items-center gap-4">
            <div className={`p-3 rounded-xl ${online ? 'bg-lime-500/10' : 'bg-slate-500/10'}`}>
              <Cpu className={`w-6 h-6 ${online ? 'text-lime-400' : 'text-slate-500'}`} />
            </div>
            <div>
              <p className="metric-label mb-1">PZEM-004T</p>
              <StatusBadge online={online} label={online ? 'Reading' : 'No data'} />
            </div>
          </div>
          <div className="card flex items-center gap-4">
            <div className="p-3 rounded-xl bg-blue-500/10">
              <Radio className="w-6 h-6 text-blue-400" />
            </div>
            <div>
              <p className="metric-label mb-1">Data Source</p>
              <span className="text-sm font-medium text-slate-200">{status?.data_source ?? 'simulation'}</span>
            </div>
          </div>
        </div>

        {/* Last reading */}
        {status?.last_reading && online && (
          <div className="card">
            <h2 className="text-sm font-semibold text-slate-200 mb-4">Last Hardware Reading</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {Object.entries(status.last_reading).filter(([k]) => k !== 'timestamp').map(([k, v]) => (
                <div key={k} className="bg-surface-300 rounded-lg p-3">
                  <p className="metric-label">{k.replace(/_/g, ' ')}</p>
                  <p className="text-base font-mono font-semibold text-slate-100 mt-0.5">{String(v)}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-600 mt-3">
              Last contact: {status.last_contact ? fmt.timestamp(status.last_contact) : 'Never'}
            </p>
          </div>
        )}

        {/* Not connected message */}
        {!online && (
          <div className="card border-dashed border-slate-700 text-center py-10">
            <WifiOff className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <p className="text-slate-400 font-medium">No hardware detected</p>
            <p className="text-slate-600 text-sm mt-1">
              The platform is running on simulated data. Connect an ESP32 to activate hardware mode.
            </p>
          </div>
        )}

        {/* API endpoint */}
        <div className="card">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-sm font-semibold text-slate-200">API Integration Endpoint</h2>
            <a
              className="btn-secondary text-xs"
              href="/hardware-setup-guide.md"
              target="_blank"
              rel="noreferrer"
            >
              Full setup guide
            </a>
          </div>
          <div className="flex items-center gap-3 p-3 bg-surface-300 rounded-lg">
            <span className="badge-blue font-mono">POST</span>
            <code className="text-sm text-lime-400 font-mono">/api/hardware/reading</code>
          </div>
          <p className="text-xs text-amber-500 mt-2">
            Prototype only: the API key is not validated, readings are assigned to user ID 1, and this endpoint does not run anomaly detection. The backend is localhost-only by default. Do not expose it to a network until these limitations are fixed.
          </p>

          <div className="mt-4">
            <h3 className="text-xs font-medium text-slate-400 mb-2">Request Schema</h3>
            <pre className="text-xs text-slate-400 bg-surface-300 rounded-lg p-4 overflow-x-auto">
{`{
  "voltage":       220.3,   // V  — from PZEM
  "current":       2.145,   // A  — from PZEM
  "power":         471.9,   // W  — from PZEM
  "apparent_power":495.0,   // VA
  "power_factor":  0.953,
  "frequency":     60.0,    // Hz
  "energy_kwh":    0.00026, // kWh (interval)
  "device_id":     1        // optional
}`}
            </pre>
          </div>
        </div>

        {/* Arduino sketch */}
        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-lime-400" />
              ESP32 Arduino Sketch
            </h2>
            <button className="btn-secondary text-xs" onClick={() => setShowSketch((v) => !v)}>
              {showSketch ? 'Hide' : 'Show'} Sketch
            </button>
          </div>
          {showSketch && (
            <pre className="text-xs text-lime-400 bg-surface-300 rounded-lg p-4 overflow-x-auto font-mono leading-relaxed">
              {ESP32_SKETCH}
            </pre>
          )}
          {!showSketch && (
            <p className="text-xs text-slate-500">
              A complete Arduino sketch for ESP32 + PZEM-004T that POSTs readings to this platform. Click Show Sketch to view.
            </p>
          )}
        </div>

        {/* Wiring guide */}
        <div className="card">
          <h2 className="text-sm font-semibold text-slate-200 mb-3">PZEM-004T Wiring Guide</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            {[
              { from: 'PZEM TX', to: 'ESP32 GPIO 16 (RX2)', color: 'text-lime-400' },
              { from: 'PZEM RX', to: 'ESP32 GPIO 17 (TX2)', color: 'text-blue-400' },
              { from: 'PZEM VCC', to: 'ESP32 5V', color: 'text-orange-400' },
              { from: 'PZEM GND', to: 'ESP32 GND', color: 'text-slate-400' },
            ].map(({ from, to, color }) => (
              <div key={from} className="bg-surface-300 rounded-lg p-3">
                <p className={`font-mono font-medium ${color}`}>{from}</p>
                <p className="text-slate-500 mt-0.5">→ {to}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-600 mt-3">
            The PZEM-004T 230V module must be wired in-line with the AC load through its current transformer (CT clamp).
            Use a qualified electrician for mains wiring.
          </p>
        </div>
      </div>
    </div>
  )
}
