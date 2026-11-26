import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import Dashboard from './views/Dashboard.vue'
import Catalog from './views/Catalog.vue'
import ProductForm from './views/ProductForm.vue'
import Variantes from './views/Variantes.vue'
import VarianteDetalle from './views/VarianteDetalle.vue'
import Compras from './views/Compras.vue'
import Sales from './views/Sales.vue'
import Movements from './views/Movements.vue'
import Usuarios from './views/Usuarios.vue'
import Perfil from './views/Perfil.vue'
import Suscripciones from './views/Suscripciones.vue'
import NoEncontrado from './views/NoEncontrado.vue'
import { rutaPermitida } from './navegacionRoles'
import { user } from './session'
import './style.css'

const router = createRouter({ history: createWebHashHistory(import.meta.env.BASE_URL), routes: [
  { path: '/', redirect: '/inicio' },
  { path: '/inicio', name: 'inicio', component: Dashboard },
  { path: '/dashboard', redirect: '/inicio' },
  { path: '/inventario', name: 'inventario', component: Catalog, props: { kind: 'productos' } },
  { path: '/inventario/producto/nuevo', name: 'producto-nuevo', component: ProductForm },
  { path: '/inventario/producto/:id/editar', name: 'producto-editar', component: ProductForm, props: true },
  { path: '/inventario/variantes', name: 'variantes', component: Variantes },
  { path: '/inventario/variantes/:id', name: 'variante-detalle', component: VarianteDetalle, props: true },
  { path: '/compras', name: 'compras', component: Compras },
  { path: '/ventas', name: 'ventas', component: Sales },
  { path: '/servicios', name: 'servicios', component: Suscripciones },
  { path: '/historial', name: 'historial', component: Movements },
  { path: '/usuarios', name: 'usuarios', component: Usuarios },
  { path: '/perfil', name: 'perfil', component: Perfil },
  { path: '/movimientos', redirect: '/historial' },
  // A12: una ruta desconocida se explica; no se disfraza de inicio.
  { path: '/:pathMatch(.*)*', name: 'no-encontrado', component: NoEncontrado }
] })
router.beforeEach((to) => {
  if (user.value && !rutaPermitida(to.path, user.value.rol)) return '/usuarios'
})
createApp(App).use(router).mount('#app')
