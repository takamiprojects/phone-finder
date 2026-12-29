<script setup>
import { useAdminShellStore } from './stores/admin-shell.store';

const shell = useAdminShellStore();
</script>

<template>
  <div hidden aria-hidden="true" :data-ready="shell.ready"></div>
</template>
