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
body,
#app {
  margin: 0;
  padding: 0 !important;
  min-height: 100vh;
  height: 100%;
  width: 100%;
}

.v-application {
  min-height: 100vh;
}

.lists-view,
.list-detail-view {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.lists-view .v-main,
.list-detail-view .v-main {
  flex: 1;
}
</style>
