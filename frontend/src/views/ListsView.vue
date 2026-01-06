<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useTodosStore } from '@/stores/todos'
import { useAuthStore } from '@/stores/auth'
import UploadDialog from '@/components/UploadDialog.vue'

const router = useRouter()
const todosStore = useTodosStore()
const authStore = useAuthStore()

const newListName = ref('')
const showCreateDialog = ref(false)
const editingList = ref<{ localId: string; name: string } | null>(null)
const showEditDialog = ref(false)
const showDeleteDialog = ref(false)
const listToDelete = ref<string | null>(null)

const lists = computed(() => todosStore.activeLists)
const loading = computed(() => todosStore.loading)
const error = computed(() => todosStore.error)
const isOnline = computed(() => todosStore.isOnline)
const isAuthenticated = computed(() => authStore.isAuthenticated)
const showUploadDialog = computed(() => todosStore.showMergeDialog)
const uploadCandidates = computed(() => todosStore.mergeCandidates)

onMounted(async () => {
  await todosStore.loadLists()
})

async function createList() {
  if (!newListName.value.trim()) return

  await todosStore.createList(newListName.value.trim())
  newListName.value = ''
  showCreateDialog.value = false
}

function openEditDialog(localId: string, name: string) {
  editingList.value = { localId, name }
  showEditDialog.value = true
}

async function updateList() {
  if (!editingList.value || !editingList.value.name.trim()) return

  await todosStore.updateList(editingList.value.localId, editingList.value.name.trim())
  showEditDialog.value = false
  editingList.value = null
}

function confirmDelete(localId: string) {
  listToDelete.value = localId
  showDeleteDialog.value = true
}

async function deleteList() {
  if (!listToDelete.value) return

  await todosStore.deleteList(listToDelete.value)
  showDeleteDialog.value = false
  listToDelete.value = null
}

function openList(localId: string) {
  router.push({ name: 'list-detail', params: { id: localId } })
}

async function manualSync() {
  await todosStore.sync()
}

async function logout() {
  await authStore.logout()
  router.push({ name: 'index' })
}

async function handleUploadConfirm(selectedListIds: string[]) {
  await todosStore.uploadSelectedLists(selectedListIds)
}

function handleUploadCancel() {
  todosStore.cancelMerge()
}
</script>

<template>
  <div class="lists-view d-flex flex-column" style="height: 100vh; overflow: hidden;">
    <v-app-bar color="primary" dark density="comfortable">
      <v-app-bar-title>OffTodo</v-app-bar-title>

      <template #append>
        <v-tooltip :text="isOnline ? 'Online' : 'Offline'">
          <template #activator="{ props }">
            <v-icon
              v-bind="props"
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

        <v-btn
          v-else
          icon="mdi-login"
          :to="{ name: 'login' }"
        />
      </template>
    </v-app-bar>

    <v-main class="flex-grow-1 overflow-hidden">
      <div class="d-flex flex-column h-100">
        <!-- Static Header Section -->
        <div class="flex-shrink-0 pa-4 pb-0">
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

          <!-- Auth Notice -->
          <v-alert
            v-if="!isAuthenticated"
            type="info"
            variant="tonal"
            class="mb-4"
          >
            <v-row align="center">
              <v-col>
                Melde dich an, um deine Listen mit dem Server zu synchronisieren.
              </v-col>
              <v-col cols="auto">
                <v-btn
                  color="primary"
                  variant="elevated"
                  :to="{ name: 'login' }"
                >
                  Anmelden
                </v-btn>
              </v-col>
            </v-row>
          </v-alert>
        </div>

        <!-- Scrollable Lists Section -->
        <div class="flex-grow-1 overflow-y-auto pa-4 pt-0">
          <!-- Loading Skeleton -->
          <template v-if="loading && lists.length === 0">
            <v-skeleton-loader
              v-for="i in 3"
              :key="i"
              type="list-item-two-line"
              class="mb-2"
            />
          </template>

          <!-- Empty State -->
          <v-card
            v-else-if="lists.length === 0"
            class="pa-8 text-center"
            variant="tonal"
          >
            <v-icon size="64" color="grey-lighten-1" class="mb-4">
              mdi-clipboard-list-outline
            </v-icon>
            <h3 class="text-h5 mb-2">Keine Listen vorhanden</h3>
            <p class="text-grey mb-4">
              Erstelle deine erste To-Do Liste
            </p>
            <v-btn
              color="primary"
              prepend-icon="mdi-plus"
              @click="showCreateDialog = true"
            >
              Liste erstellen
            </v-btn>
          </v-card>

          <!-- Lists -->
          <template v-else>
            <v-list lines="two">
              <v-list-item
                v-for="list in lists"
                :key="list.localId"
                :title="list.name"
                :subtitle="`${list.todosCount || 0} Aufgaben`"
                class="mb-2"
                rounded
                @click="openList(list.localId!)"
              >
                <template #prepend>
                  <v-avatar color="primary">
                    <v-icon>mdi-format-list-checks</v-icon>
                  </v-avatar>
                </template>

                <template #append>
                  <v-chip
                    v-if="!list.synced"
                    size="small"
                    color="warning"
                    class="mr-2"
                  >
                    Nicht synchronisiert
                  </v-chip>

                  <v-btn
                    icon="mdi-pencil"
                    variant="text"
                    size="small"
                    @click.stop="openEditDialog(list.localId!, list.name)"
                  />
                  <v-btn
                    icon="mdi-delete"
                    variant="text"
                    size="small"
                    color="error"
                    @click.stop="confirmDelete(list.localId!)"
                  />
                </template>
              </v-list-item>
            </v-list>
          </template>
        </div>

        <!-- FAB for creating new list -->
        <v-btn
          v-if="lists.length > 0"
          icon="mdi-plus"
          color="primary"
          size="large"
          position="fixed"
          location="bottom end"
          class="ma-4"
          style="z-index: 1000;"
          @click="showCreateDialog = true"
        />
      </div>
    </v-main>

    <!-- Create Dialog -->
    <v-dialog v-model="showCreateDialog" max-width="400">
      <v-card>
        <v-card-title>Neue Liste erstellen</v-card-title>
        <v-card-text>
          <v-text-field
            v-model="newListName"
            label="Name der Liste"
            autofocus
            @keyup.enter="createList"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="showCreateDialog = false">Abbrechen</v-btn>
          <v-btn
            color="primary"
            :disabled="!newListName.trim()"
            @click="createList"
          >
            Erstellen
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Edit Dialog -->
    <v-dialog v-model="showEditDialog" max-width="400">
      <v-card>
        <v-card-title>Liste bearbeiten</v-card-title>
        <v-card-text>
          <v-text-field
            v-if="editingList"
            v-model="editingList.name"
            label="Name der Liste"
            autofocus
            @keyup.enter="updateList"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="showEditDialog = false">Abbrechen</v-btn>
          <v-btn
            color="primary"
            :disabled="!editingList?.name?.trim()"
            @click="updateList"
          >
            Speichern
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Delete Confirmation Dialog -->
    <v-dialog v-model="showDeleteDialog" max-width="400">
      <v-card>
        <v-card-title>Liste löschen?</v-card-title>
        <v-card-text>
          Diese Aktion kann nicht rückgängig gemacht werden.
          Alle Aufgaben in dieser Liste werden ebenfalls gelöscht.
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="showDeleteDialog = false">Abbrechen</v-btn>
          <v-btn color="error" @click="deleteList">Löschen</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Upload Dialog -->
    <UploadDialog
      :model-value="showUploadDialog"
      :candidates="uploadCandidates"
      @confirm="handleUploadConfirm"
      @cancel="handleUploadCancel"
    />
  </div>
</template>
