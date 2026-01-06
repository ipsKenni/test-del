<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useTodosStore } from '@/stores/todos'
import { useAuthStore } from '@/stores/auth'

const props = defineProps<{
  id: string
}>()

const router = useRouter()
const todosStore = useTodosStore()
const authStore = useAuthStore()

const newTodoTitle = ref('')

const currentList = computed(() => todosStore.currentList)
const activeTodos = computed(() => todosStore.activeTodos)
const completedTodos = computed(() => todosStore.completedTodos)
const deletedTodos = computed(() => todosStore.deletedTodos)
const loading = computed(() => todosStore.loading)
const error = computed(() => todosStore.error)
const isOnline = computed(() => todosStore.isOnline)
const isAuthenticated = computed(() => authStore.isAuthenticated)

const showCompletedTodos = ref(false)
const showDeletedTodos = ref(false)

onMounted(async () => {
  await todosStore.loadList(props.id)
})

watch(() => props.id, async (newId) => {
  await todosStore.loadList(newId)
})

async function createTodo() {
  if (!newTodoTitle.value.trim()) return

  await todosStore.createTodo(newTodoTitle.value.trim())
  newTodoTitle.value = ''
}

async function toggleTodo(localId: string) {
  await todosStore.toggleTodo(localId)
}

async function deleteTodo(localId: string) {
  await todosStore.deleteTodo(localId)
}

async function permanentlyDeleteTodo(localId: string) {
  await todosStore.permanentlyDeleteTodo(localId)
}

async function restoreTodo(localId: string) {
  await todosStore.restoreTodo(localId)
}

function goBack() {
  router.push({ name: 'lists' })
}

async function manualSync() {
  await todosStore.sync()
}

async function logout() {
  await authStore.logout()
  router.push({ name: 'login' })
}
</script>

<template>
  <div class="list-detail-view d-flex flex-column" style="height: 100vh; overflow: hidden;">
    <v-app-bar color="primary" dark density="comfortable">
      <v-btn icon="mdi-arrow-left" @click="goBack" />
      <v-app-bar-title>{{ currentList?.name || 'Liste' }}</v-app-bar-title>

      <template #append>
        <v-tooltip :text="isOnline ? 'Online' : 'Offline'">
          <template #activator="{ props: tooltipProps }">
            <v-icon
              v-bind="tooltipProps"
              :color="isOnline ? 'success' : 'warning'"
              class="mr-2"
            >
              {{ isOnline ? 'mdi-cloud-check' : 'mdi-cloud-off-outline' }}
            </v-icon>
          </template>
        </v-tooltip>

        <v-btn
          v-if="isAuthenticated"
          icon="mdi-sync"
          :loading="loading"
          :disabled="!isOnline"
          @click="manualSync"
        />

        <v-btn
          v-if="isAuthenticated"
          icon="mdi-logout"
          @click="logout"
        />
      </template>
    </v-app-bar>

    <v-main class="grow overflow-hidden">
      <div class="d-flex flex-column h-100">
        <!-- Static Header Section -->
        <div class="shrink-0 pa-4 pb-0">
          <!-- Error Alert -->
          <v-alert
            v-if="error"
            type="error"
            variant="tonal"
            class="mb-4"
            closable
          >
            {{ error }}
          </v-alert>

          <!-- Not synced notice -->
          <v-alert
            v-if="currentList && !currentList.synced"
            type="warning"
            variant="tonal"
            class="mb-4"
          >
            <v-row align="center">
              <v-col>
                Diese Liste wurde noch nicht mit dem Server synchronisiert.
              </v-col>
              <v-col v-if="isAuthenticated && isOnline" cols="auto">
                <v-btn
                  color="warning"
                  variant="elevated"
                  size="small"
                  @click="manualSync"
                >
                  Jetzt synchronisieren
                </v-btn>
              </v-col>
            </v-row>
          </v-alert>

          <!-- Loading State -->
          <template v-if="loading && !currentList">
            <v-skeleton-loader type="article" />
          </template>

          <!-- List not found -->
          <v-card
            v-else-if="!currentList"
            class="pa-8 text-center"
            variant="tonal"
          >
            <v-icon size="64" color="grey-lighten-1" class="mb-4">
              mdi-alert-circle-outline
            </v-icon>
            <h3 class="text-h5 mb-2">Liste nicht gefunden</h3>
            <v-btn
              color="primary"
              class="mt-4"
              @click="goBack"
            >
              Zurück zu den Listen
            </v-btn>
          </v-card>

          <!-- New Todo Input (Static) -->
          <v-card v-if="currentList" class="mb-4">
            <v-card-text>
              <v-form @submit.prevent="createTodo">
                <v-text-field
                  v-model="newTodoTitle"
                  label="Neue Aufgabe hinzufügen"
                  placeholder="Was möchtest du erledigen?"
                  prepend-icon="mdi-plus"
                  variant="outlined"
                  hide-details
                  :disabled="loading"
                  @keyup.enter="createTodo"
                >
                  <template #append-inner>
                    <v-btn
                      icon="mdi-send"
                      variant="text"
                      :disabled="!newTodoTitle.trim()"
                      @click="createTodo"
                    />
                  </template>
                </v-text-field>
              </v-form>
            </v-card-text>
          </v-card>
        </div>

        <!-- Scrollable Todo List Section -->
        <div v-if="currentList" class="flex-grow-1 overflow-y-auto pa-4 pt-0">
          <!-- Active Todos -->
          <v-card v-if="activeTodos.length > 0" class="mb-4">
            <v-card-title class="text-subtitle-1">
              Offene Aufgaben ({{ activeTodos.length }})
            </v-card-title>
            <v-list>
              <v-list-item
                v-for="todo in activeTodos"
                :key="todo.localId"
              >
                <template #prepend>
                  <v-checkbox-btn
                    :model-value="false"
                    color="success"
                    @update:model-value="toggleTodo(todo.localId!)"
                  />
                </template>

                <v-list-item-title>{{ todo.title }}</v-list-item-title>

                <template #append>
                  <v-chip
                    v-if="!todo.synced"
                    size="x-small"
                    color="warning"
                    class="mr-2"
                  >
                    Lokal
                  </v-chip>
                  <v-btn
                    icon="mdi-delete"
                    variant="text"
                    size="small"
                    color="error"
                    @click="deleteTodo(todo.localId!)"
                  />
                </template>
              </v-list-item>
            </v-list>
          </v-card>

          <!-- Empty State for Active Todos -->
          <v-card
            v-else
            class="pa-8 text-center mb-4"
            variant="tonal"
          >
            <v-icon size="48" color="success" class="mb-4">
              mdi-check-circle-outline
            </v-icon>
            <h3 class="text-h6 mb-2">Alle Aufgaben erledigt!</h3>
            <p class="text-grey">
              Füge eine neue Aufgabe hinzu oder genieße deine freie Zeit.
            </p>
          </v-card>

          <!-- Completed Todos -->
          <v-card v-if="completedTodos.length > 0" class="mb-4">
            <v-card-title
              class="text-subtitle-1 d-flex align-center"
              style="cursor: pointer"
              @click="showCompletedTodos = !showCompletedTodos"
            >
              <v-icon class="mr-2">
                {{ showCompletedTodos ? 'mdi-chevron-down' : 'mdi-chevron-right' }}
              </v-icon>
              Erledigte Aufgaben ({{ completedTodos.length }})
            </v-card-title>

            <v-expand-transition>
              <v-list v-show="showCompletedTodos">
                <v-list-item
                  v-for="todo in completedTodos"
                  :key="todo.localId"
                  class="text-decoration-line-through text-grey"
                >
                  <template #prepend>
                    <v-checkbox-btn
                      :model-value="true"
                      color="success"
                      @update:model-value="toggleTodo(todo.localId!)"
                    />
                  </template>

                  <v-list-item-title>{{ todo.title }}</v-list-item-title>

                  <template #append>
                    <v-btn
                      icon="mdi-delete"
                      variant="text"
                      size="small"
                      color="error"
                      @click="deleteTodo(todo.localId!)"
                    />
                  </template>
                </v-list-item>
              </v-list>
            </v-expand-transition>
          </v-card>

          <!-- Deleted Todos (Trash) -->
          <v-card v-if="deletedTodos.length > 0">
            <v-card-title
              class="text-subtitle-1 d-flex align-center"
              style="cursor: pointer"
              @click="showDeletedTodos = !showDeletedTodos"
            >
              <v-icon class="mr-2">
                {{ showDeletedTodos ? 'mdi-chevron-down' : 'mdi-chevron-right' }}
              </v-icon>
              <v-icon class="mr-2" color="error">mdi-delete</v-icon>
              Papierkorb ({{ deletedTodos.length }})
            </v-card-title>

            <v-expand-transition>
              <v-list v-show="showDeletedTodos">
                <v-list-item
                  v-for="todo in deletedTodos"
                  :key="todo.localId"
                  class="text-decoration-line-through text-grey"
                >
                  <template #prepend>
                    <v-icon color="error" class="mr-2">mdi-delete-outline</v-icon>
                  </template>

                  <v-list-item-title>{{ todo.title }}</v-list-item-title>

                  <template #append>
                    <v-btn
                      icon="mdi-restore"
                      variant="text"
                      size="small"
                      color="success"
                      title="Wiederherstellen"
                      @click="restoreTodo(todo.localId!)"
                    />
                    <v-btn
                      icon="mdi-delete-forever"
                      variant="text"
                      size="small"
                      color="error"
                      title="Endgültig löschen"
                      @click="permanentlyDeleteTodo(todo.localId!)"
                    />
                  </template>
                </v-list-item>
              </v-list>
            </v-expand-transition>
          </v-card>
        </div>
      </div>
    </v-main>
  </div>
</template>
