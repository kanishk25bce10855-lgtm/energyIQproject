import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  },
)

export default api

// ── Auth ──────────────────────────────────────────────────────────
export const authApi = {
  login: (username: string, password: string) =>
    api.post('/auth/login', new URLSearchParams({ username, password }), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }),
  register: (data: { email: string; username: string; password: string; full_name?: string }) =>
    api.post('/auth/register', data),
  me: () => api.get('/auth/me'),
  updateMe: (data: Partial<{ full_name: string; tariff_rate: number; tariff_currency: string }>) =>
    api.patch('/auth/me', data),
}

// ── Devices ───────────────────────────────────────────────────────
export const devicesApi = {
  list: () => api.get('/devices'),
  create: (data: object) => api.post('/devices', data),
  update: (id: number, data: object) => api.patch(`/devices/${id}`, data),
  delete: (id: number) => api.delete(`/devices/${id}`),
  stats: (id: number, hours = 168) => api.get(`/devices/${id}/stats?hours=${hours}`),
}

// ── Analytics ─────────────────────────────────────────────────────
export const analyticsApi = {
  dashboard: () => api.get('/analytics/dashboard'),
  timeseries: (hours = 24) => api.get(`/analytics/timeseries?hours=${hours}`),
  hourly: (days = 7) => api.get(`/analytics/hourly?days=${days}`),
  daily: (days = 30) => api.get(`/analytics/daily?days=${days}`),
  devices: (days = 7) => api.get(`/analytics/devices?days=${days}`),
  recommendations: () => api.get('/analytics/recommendations'),
  forecast24h: () => api.get('/analytics/forecast/24h'),
  forecast7d: () => api.get('/analytics/forecast/7d'),
  scheduleProfile: () => api.get('/analytics/schedule-profile'),
}

// ── Anomalies ─────────────────────────────────────────────────────
export const anomaliesApi = {
  list: (params?: { hours?: number; severity?: string; device_id?: number; unacknowledged_only?: boolean; limit?: number }) =>
    api.get('/anomalies', { params }),
  get: (id: number) => api.get(`/anomalies/${id}`),
  acknowledge: (id: number) => api.patch(`/anomalies/${id}/acknowledge`),
  stats: (days = 7) => api.get(`/anomalies/stats/summary?days=${days}`),
}

// ── Simulation ────────────────────────────────────────────────────
export const simulationApi = {
  start: (scenario: string, speed: number) => api.post('/simulation/start', { scenario, speed }),
  stop: () => api.post('/simulation/stop'),
  status: () => api.get('/simulation/status'),
  scenarios: () => api.get('/simulation/scenarios'),
}

// ── ML ────────────────────────────────────────────────────────────
export const mlApi = {
  train: () => api.post('/ml/train'),
  status: () => api.get('/ml/status'),
  history: () => api.get('/ml/metrics/history'),
}

// ── Readings ──────────────────────────────────────────────────────
export const readingsApi = {
  latest: () => api.get('/readings/latest'),
  list: (hours = 1, limit = 200) => api.get(`/readings?hours=${hours}&limit=${limit}`),
}

// ── Hardware ──────────────────────────────────────────────────────
export const hardwareApi = {
  status: () => api.get('/hardware/status'),
}
