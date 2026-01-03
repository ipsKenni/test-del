<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const email = ref('')
const password = ref('')
const showPassword = ref(false)

const isLoading = computed(() => authStore.loading)
const errorMessage = computed(() => authStore.error)

async function handleLogin() {
  const success = await authStore.login({
    email: email.value,
    password: password.value,
  })

  if (success) {
    const redirect = route.query.redirect as string || '/lists'
    router.push(redirect)
  }
}
</script>

<template>
  <v-container class="fill-height" fluid>
    <v-row align="center" justify="center">
      <v-col cols="12" sm="8" md="5" lg="4">
        <v-card class="elevation-12">
          <v-toolbar color="primary" dark flat>
            <v-toolbar-title>OffTodo Anmeldung</v-toolbar-title>
          </v-toolbar>
          
          <v-card-text>
            <v-alert
              v-if="errorMessage"
              type="error"
              variant="tonal"
              class="mb-4"
              closable
            >
              {{ errorMessage }}
            </v-alert>

            <v-form @submit.prevent="handleLogin">
              <v-text-field
                v-model="email"
                label="E-Mail"
                name="email"
                prepend-icon="mdi-email"
                type="email"
                autocomplete="email"
                required
                :disabled="isLoading"
              />

              <v-text-field
                v-model="password"
                label="Passwort"
                name="password"
                prepend-icon="mdi-lock"
                :type="showPassword ? 'text' : 'password'"
                :append-icon="showPassword ? 'mdi-eye' : 'mdi-eye-off'"
                autocomplete="current-password"
                required
                :disabled="isLoading"
                @click:append="showPassword = !showPassword"
              />

              <v-btn
                type="submit"
                color="primary"
                block
                size="large"
                :loading="isLoading"
                :disabled="!email || !password"
                class="mt-4"
              >
                Anmelden
              </v-btn>
            </v-form>
          </v-card-text>

          <v-card-actions class="pa-4 pt-0">
            <v-spacer />
            <span class="text-caption text-grey">
              Offline-Modus verfügbar
            </span>
            <v-icon size="small" color="grey" class="ml-1">
              mdi-cloud-off-outline
            </v-icon>
          </v-card-actions>
        </v-card>

        <v-card class="mt-4 pa-4" variant="tonal" color="info">
          <div class="text-caption">
            <strong>Test-Accounts:</strong><br>
            admin@offtodo.local / password<br>
            user@offtodo.local / password
          </div>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>
