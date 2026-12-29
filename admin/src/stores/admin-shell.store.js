import { defineStore } from 'pinia';

export const useAdminShellStore = defineStore('admin-shell', {
  state: () => ({
    ready: false
  }),
  actions: {
    initialize() {
      this.ready = true;
    }
  }
});
