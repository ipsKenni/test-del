<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { TodoList, Todo } from '@/domain'

interface LocalListCandidate {
  list: TodoList
  todos: Todo[]
  selected: boolean
}

const props = defineProps<{
  modelValue: boolean
  candidates: { localList: TodoList; localTodos: Todo[] }[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'confirm': [selectedListIds: string[]]
  'cancel': []
}>()

const localLists = ref<LocalListCandidate[]>([])

// Initialize when candidates change
watch(() => props.candidates, (newCandidates) => {
  localLists.value = newCandidates.map(c => ({
    list: c.localList,
    todos: c.localTodos,
    selected: true, // Default: upload all
  }))
}, { immediate: true })

const selectedCount = computed(() => localLists.value.filter(l => l.selected).length)
const totalCount = computed(() => localLists.value.length)

const toggleAll = (selected: boolean) => {
  localLists.value.forEach(l => l.selected = selected)
}

const handleConfirm = () => {
  const selectedIds = localLists.value
    .filter(l => l.selected)
    .map(l => l.list.localId)
  emit('confirm', selectedIds)
}

const handleCancel = () => {
  emit('cancel')
  emit('update:modelValue', false)
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="500"
    persistent
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="primary">mdi-cloud-upload</v-icon>
        Lokale Listen synchronisieren
      </v-card-title>
      
      <v-card-text>
        <v-alert type="info" variant="tonal" class="mb-4">
          Du hast {{ totalCount }} lokale Liste(n), die noch nicht auf dem Server gespeichert sind.
          Wähle aus, welche Listen du hochladen möchtest.
        </v-alert>

        <div class="d-flex justify-space-between mb-2">
          <v-btn size="small" variant="text" @click="toggleAll(true)">
            Alle auswählen
          </v-btn>
          <v-btn size="small" variant="text" @click="toggleAll(false)">
            Alle abwählen
          </v-btn>
        </div>

        <v-list density="compact">
          <v-list-item
            v-for="item in localLists"
            :key="item.list.localId"
            @click="item.selected = !item.selected"
          >
            <template #prepend>
              <v-checkbox-btn
                v-model="item.selected"
                color="primary"
              />
            </template>
            
            <v-list-item-title>
              {{ item.list.name }}
            </v-list-item-title>
            
            <template #append>
              <v-chip size="small" color="primary" variant="tonal">
                {{ item.todos.length }} Aufgabe(n)
              </v-chip>
            </template>
          </v-list-item>
        </v-list>

        <v-alert 
          v-if="selectedCount < totalCount" 
          type="warning" 
          variant="tonal" 
          class="mt-4"
          density="compact"
        >
          {{ totalCount - selectedCount }} Liste(n) werden nicht hochgeladen und lokal gelöscht.
        </v-alert>
      </v-card-text>

      <v-divider />

      <v-card-actions class="pa-4">
        <v-btn variant="text" @click="handleCancel">
          Abbrechen
        </v-btn>
        <v-spacer />
        <v-btn
          color="primary"
          variant="elevated"
          @click="handleConfirm"
        >
          <v-icon class="mr-1">mdi-cloud-upload</v-icon>
          {{ selectedCount }} Liste(n) hochladen
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
