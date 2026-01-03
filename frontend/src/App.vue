<script setup lang="ts">
import { onMounted } from 'vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

onMounted(() => {
  authStore.initialize()
})
</script>

<template>
  <v-app>
    <router-view />
  </v-app>
</template>

<style>
html,
body {
  margin: 0;
  padding: 0;
  min-height: 100vh;
}
</style>
