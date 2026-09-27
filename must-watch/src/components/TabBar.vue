<script setup>
import { RouterLink, useRoute } from 'vue-router'
import { ref, computed, watch } from 'vue'
import { useHistoricoStore } from '@/stores/historico'
import { useContaStore } from '@/stores/conta'

const route = useRoute()
const historico = useHistoricoStore()
const conta = useContaStore()

/* Logado com o Google: a aba Ajustes mostra a foto da conta no lugar da engrenagem */
const fotoFalhou = ref(false)
watch(() => conta.usuario?.foto, () => (fotoFalhou.value = false))
const mostrarAvatar = computed(() => conta.conectadoGoogle)
const inicial = computed(() => (conta.usuario?.nome || conta.usuario?.email || 'G').trim().charAt(0).toUpperCase())

const abas = [
  { para: '/', rotulo: 'Sessão', icone: 'sessao' },
  { para: '/busca', rotulo: 'Buscar', icone: 'busca' },
  { para: '/assistidos', rotulo: 'Assistidos', icone: 'assistidos' },
  { para: '/listas', rotulo: 'Listas', icone: 'listas' },
  { para: '/ajustes', rotulo: 'Ajustes', icone: 'ajustes' },
]

/* "/" só fica ativo no início; as outras abas também acendem nas subpáginas (ex.: /listas/abc) */
const ativa = (para) => (para === '/' ? route.path === '/' : route.path.startsWith(para))
</script>

<template>
  <nav class="tabbar" aria-label="Navegação principal">
    <RouterLink
      v-for="aba in abas"
      :key="aba.para"
      :to="aba.para"
      :class="{ active: ativa(aba.para) }"
      :aria-label="aba.icone === 'ajustes' && mostrarAvatar ? `Ajustes — ${conta.usuario?.nome || 'conta conectada'}` : aba.rotulo"
    >
      <span v-if="aba.icone === 'ajustes' && mostrarAvatar" class="avatar" aria-hidden="true">
        <img
          v-if="conta.usuario?.foto && !fotoFalhou"
          :src="conta.usuario.foto"
          alt=""
          referrerpolicy="no-referrer"
          @error="fotoFalhou = true"
        />
        <template v-else>{{ inicial }}</template>
      </span>
      <svg v-else viewBox="0 0 24 24" aria-hidden="true">
        <template v-if="aba.icone === 'sessao'">
          <path d="M4 4h16v16H4z" />
          <path d="M4 9h16M9 4v16" />
        </template>
        <template v-else-if="aba.icone === 'busca'">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </template>
        <template v-else-if="aba.icone === 'assistidos'">
          <path d="M12 8v4l3 2" />
          <circle cx="12" cy="12" r="9" />
        </template>
        <template v-else-if="aba.icone === 'listas'">
          <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
        </template>
        <template v-else>
          <circle cx="12" cy="12" r="3" />
          <path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
          />
        </template>
      </svg>
      <span class="lbl">{{ aba.rotulo }}</span>
      <span v-if="aba.icone === 'assistidos' && historico.total" class="count">{{
        historico.total
      }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.avatar {
  width: 22px;
  height: 22px;
  flex: 0 0 auto;
  border-radius: 50%;
  overflow: hidden;
  display: grid;
  place-items: center;
  background: var(--ink-3);
  color: var(--gold);
  font-family: var(--display);
  font-size: 12px;
  font-weight: 700;
  box-shadow: 0 0 0 1.5px currentColor;
}
.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.tabbar {
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  bottom: calc(env(safe-area-inset-bottom) + 16px);
  z-index: 50;
  display: flex;
  gap: 4px;
  padding: 6px;
  border-radius: 999px;
  background: rgba(38, 28, 46, 0.55);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  border: 1px solid rgba(244, 237, 224, 0.12);
  box-shadow:
    0 12px 40px rgba(0, 0, 0, 0.5),
    inset 0 1px 0 rgba(244, 237, 224, 0.08);
}
a {
  display: flex;
  align-items: center;
  gap: 0;
  padding: 12px 15px;
  border-radius: 999px;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-decoration: none;
  white-space: nowrap;
  transition:
    color 0.2s,
    background 0.2s,
    gap 0.2s;
}
svg {
  width: 20px;
  height: 20px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex: 0 0 auto;
}
.lbl {
  max-width: 0;
  overflow: hidden;
  opacity: 0;
  transition:
    max-width 0.25s ease,
    opacity 0.2s ease;
}
a.active {
  color: var(--ink);
  background: var(--gold);
  gap: 8px;
}
a.active .lbl {
  max-width: 120px;
  opacity: 1;
}
a:not(.active):hover {
  color: var(--cream);
}
.count {
  font-size: 10px;
  background: rgba(244, 237, 224, 0.15);
  color: var(--cream);
  border-radius: 999px;
  padding: 1px 7px;
  font-weight: 700;
  letter-spacing: 0;
  margin-left: 5px;
}
a.active .count {
  background: rgba(26, 17, 8, 0.25);
  color: var(--ink);
  margin-left: 0;
}
@media (max-width: 400px) {
  a {
    padding: 12px;
  }
}
</style>
