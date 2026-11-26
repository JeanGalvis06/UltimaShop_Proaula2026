import { ref } from 'vue'
import type { User } from './types'
import { api } from './api'

export const user = ref<User | null>(null)
export const notice = ref('')
export const sessionEpoch = ref(0)
export function clearSession(message = '') {
  user.value = null
  api.csrf = null
  sessionEpoch.value++
  notice.value = message
}
api.onExpired = () => clearSession('Tu sesión terminó. Inicia sesión para continuar.')
