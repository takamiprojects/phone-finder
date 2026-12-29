import { defineStore } from 'pinia';
import api from '../services/api';

export const useServerStore = defineStore('server', {
  state: () => ({
    status: 'checking',
    error: null,
    checkedAt: null
  }),
  actions: {
    async check() {
      this.status = 'checking';
      this.error = null;
      try {
        const { data } = await api.get('/health');
        if (data?.ok !== true) {
          throw new Error('The server health endpoint returned an unexpected response.');
        }
        this.status = 'connected';
        this.checkedAt = Date.now();
        return true;
      } catch (error) {
        this.status = 'disconnected';
        this.error = error.message;
        console.error('Vue could not connect to the API server:', error);
        return false;
      }
    }
  }
});
