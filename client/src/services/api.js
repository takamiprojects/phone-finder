import axios from 'axios';

const configuredApiUrl = typeof window !== 'undefined' && typeof window.API_URL === 'string'
  ? window.API_URL
  : import.meta.env.VITE_API_URL || '';

const api = axios.create({
  baseURL: configuredApiUrl ? `${configuredApiUrl.replace(/\/$/, '')}/api` : '/api',
  timeout: 10000
});

export default api;
