export interface User {
  id: number
  email: string
  username: string
  full_name: string
  role: string
  tariff_rate: number
  tariff_currency: string
}

export interface Device {
  id: number
  name: string
  category: string
  rated_power: number
  rated_voltage: number
  location: string
  is_active: boolean
  is_simulated: boolean
  schedule_start: string
  schedule_end: string
  priority: string
  created_at: string
}

export interface SensorReading {
  id: number
  device_id: number | null
  timestamp: string
  voltage: number
  current: number
  power: number
  power_factor: number
  frequency: number
  energy_kwh: number
  schedule: string
  data_source: string
}

export interface Anomaly {
  id: number
  device_id: number | null
  device_name: string
  reading_id: number | null
  timestamp: string
  observed_power: number
  expected_power: number
  deviation_pct: number
  z_score: number
  anomaly_score: number
  severity: 'low' | 'medium' | 'high' | 'critical'
  detection_method: string
  rule_triggered: string | null
  votes: number
  explanation: string | null
  suggested_action: string | null
  is_acknowledged: boolean
}

export interface DashboardSummary {
  current_power_w: number
  voltage_v: number
  current_a: number
  power_factor: number
  frequency_hz: number
  energy_today_kwh: number
  cost_today: number
  peak_power_w: number
  avg_power_w: number
  anomaly_count_24h: number
  efficiency_score: number
  weekly_kwh: number
  weekly_cost: number
  data_source: string
}

export interface TimeSeriesPoint {
  timestamp: string
  power: number
}

export interface HourlyPoint {
  hour: number
  avg_power: number
}

export interface DailyPoint {
  date: string
  total_kwh: number
  avg_power: number
  peak_power: number
}

export interface DeviceConsumption {
  device_id: number
  device_name: string
  category: string
  total_kwh: number
  avg_power: number
  latest_power: number
}

export interface ForecastPoint {
  timestamp: string
  hour: number
  forecasted_power: number
  forecasted_kwh: number
  forecasted_cost: number
  lower_bound: number
  upper_bound: number
}

export interface DailyForecast {
  date: string
  day_name: string
  forecasted_kwh: number
  forecasted_cost: number
  lower_bound: number
  upper_bound: number
}

export interface ModelMetric {
  id: number
  model_type: string
  trained_at: string
  accuracy: number
  precision: number
  recall: number
  f1_score: number
  false_positive_rate: number
  confusion_matrix: number[][]
  training_samples: number
  test_samples: number
  is_active: boolean
}

export interface SimulationStatus {
  is_running: boolean
  session_id: string | null
  scenario: string
  speed: number
  readings_count: number
  scenarios_available: Record<string, string>
}

export interface Recommendation {
  device_id: number | null
  device_name: string
  title: string
  description: string
  category: string
  priority: string
  estimated_savings_kwh: number
  estimated_savings_cost: number
}

export interface ScheduleProfile {
  schedule: string
  hour: number
  expected_power: number
  actual_power: number
  deviation_pct: number
}

export interface HardwareStatus {
  esp32_connected: boolean
  pzem_connected: boolean
  last_contact: string | null
  last_reading: Record<string, number | string> | null
  data_source: string
  endpoint: string
  integration_notes: string
}

export interface WSMessage {
  type: string
  timestamp: string
  voltage: number
  current: number
  total_power: number
  power_factor: number
  frequency: number
  data_source: string
}
