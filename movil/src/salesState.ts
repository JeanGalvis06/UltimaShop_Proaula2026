import { reactive } from 'vue'
import { SaleDraft } from './cart'

// Memory only; an uncertain sale survives navigation and reauthentication by the same user.
export const salesState = reactive({ owner: null as number | null, draft: new SaleDraft() })
export function resetSales(owner: number | null = null) { salesState.owner = owner; salesState.draft = new SaleDraft() }
