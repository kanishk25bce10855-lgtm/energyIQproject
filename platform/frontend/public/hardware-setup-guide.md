# EnergyIQ Hardware Setup Guide

## What the current prototype supports

The sample firmware in EnergyIQ's Hardware page is written for an ESP32 and a
PZEM-004T v3.0-compatible meter. The ESP32 reads the meter and sends JSON to
EnergyIQ over Wi-Fi and HTTP. This is not a universal driver: Modbus meters,
smart plugs, USB meters, and other sensors need a compatible gateway or code
changes.

The backend expects `voltage`, `current`, `power`, `apparent_power`, and
`power_factor`. `frequency` and `energy_kwh` are optional; the backend defaults
them to 60 Hz and 0 kWh. A `device_id` is optional.

## Lowest-cost route that matches the sample

For a small single-phase prototype, the existing example is based on:

- An ESP32 development board
- A PZEM-004T v3.0-compatible meter and its correctly rated sensor
- A suitable enclosure and certified power supply
- A Wi-Fi network and a computer running EnergyIQ on the same local network

Prices and availability vary by country. Compare the complete, correctly rated
setup rather than choosing an unverified bare module just because it is cheaper.
For whole-home, multi-circuit, or three-phase monitoring, use a certified meter
designed for that installation and have it selected and installed by a
qualified electrician.

## Important: the current demo is not ready for a real networked meter

Do not connect it to live electrical equipment or expose the backend to your
network yet. The current backend launcher binds to `127.0.0.1`, which is only
reachable from the computer itself, not from an ESP32 on Wi-Fi. Also, the
`X-Api-Key` header shown in the sample is not validated by the backend, incoming
readings are assigned to user ID 1, and this hardware endpoint does not run
anomaly detection. These are application limitations that must be addressed
before real hardware use.

Do not expose the backend to the internet. Any electrical installation or work
around mains voltage must be done by a qualified electrician. Follow the
manufacturer's documentation for the exact meter and ESP32 models; the sample
page is not a mains-wiring manual.

## Software setup once the backend is made LAN-ready

1. Start EnergyIQ with `C:\energyproject\start_app.bat` and keep both windows
   open. The computer and ESP32 must be on the same trusted local network.
2. Install the ESP32 board support in Arduino IDE and the libraries used by the
   sample sketch: `PZEM004Tv30` and `ArduinoJson`.
3. Open EnergyIQ's **Hardware** page and choose **Show Sketch**. Use it only if
   your meter and ESP32 versions match the sample.
4. In the sketch, set your Wi-Fi details and the computer's LAN address after
   the backend has been configured to accept trusted LAN connections. Do not
   use `127.0.0.1` as the ESP32's server address; that would refer to the ESP32
   itself.
5. Upload the sketch and check its serial output for Wi-Fi and HTTP status.
   When the backend security and network limitations above are fixed, the
   Hardware page should show a recent reading.

The sample posts to `POST /api/hardware/reading` every two seconds. Its JSON
payload is shaped like this:

```json
{
  "voltage": 220.3,
  "current": 2.145,
  "power": 471.9,
  "apparent_power": 495.0,
  "power_factor": 0.953,
  "frequency": 60.0,
  "energy_kwh": 0.26,
  "device_id": 1
}
```

The `energy_kwh` value should use the units and cumulative/interval behavior
reported by your specific meter. Confirm that meaning before comparing readings
or using them for analysis.
