// Vue Router Configuration
import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    redirect: '/lists',
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { guest: true },
  },
  {
    path: '/lists',
    name: 'lists',
    component: () => import('@/views/ListsView.vue'),
    meta: { requiresAuth: false }, // Works offline too
  },
  {
    path: '/lists/:id',
    name: 'list-detail',
    component: () => import('@/views/ListDetailView.vue'),
    props: true,
    meta: { requiresAuth: false },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    redirect: '/',
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

// Navigation Guards
router.beforeEach(async (to, _from, next) => {
  const authStore = useAuthStore()
  
  // Initialize auth state if not done
  if (!authStore.initialized) {
    await authStore.initialize()
  }

  // Guest routes (login) - redirect to home if already authenticated
  if (to.meta.guest && authStore.isAuthenticated) {
    return next({ name: 'lists' })
  }

  // Routes that require auth - redirect to login if not authenticated
  if (to.meta.requiresAuth === true && !authStore.isAuthenticated) {
    return next({ name: 'login', query: { redirect: to.fullPath } })
  }

  next()
})

export default router
