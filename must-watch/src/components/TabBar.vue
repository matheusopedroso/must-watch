<script setup>
import { RouterLink, useRoute } from 'vue-router'
import { ref, computed, watch } from 'vue'

const props = defineProps({
  navegacaoOculta: { type: Boolean, default: false },
})
import { useHistoricoStore } from '@/stores/historico'
import { useContaStore } from '@/stores/conta'

const route = useRoute()
const historico = useHistoricoStore()
const conta = useContaStore()

const fotoFalhou = ref(false)
watch(() => conta.usuario?.foto, () => (fotoFalhou.value = false))
const inicial = computed(() => (conta.usuario?.nome || conta.usuario?.email || 'G').trim().charAt(0).toUpperCase())

const abas = [
  { para: '/', rotulo: 'Início', icone: 'inicio' },
  { para: '/busca', rotulo: 'Buscar', icone: 'busca' },
  { para: '/assistidos', rotulo: 'Assistidos', icone: 'assistidos' },
  { para: '/listas', rotulo: 'Listas', icone: 'listas' },
]

// Atalho do painel de administração: só para admin e só na barra do PC
// (a barra do celular fica com as 4 abas; lá o painel continua em Ajustes)
const abasPc = computed(() => (conta.usuario?.admin
  ? [...abas, { para: '/admin', rotulo: 'Admin', icone: 'admin' }]
  : abas))

const ativa = (para) => (para === '/' ? route.path === '/' : route.path.startsWith(para))
</script>

<template>
  <header class="nav-flutuante" :class="{ oculto: props.navegacaoOculta }">
    <RouterLink to="/" class="marca" aria-label="Must Watch — início">
      <img src="/must-watch-logo.svg" alt="Must Watch" />
    </RouterLink>

    <nav class="links" aria-label="Navegação principal">
      <RouterLink
        v-for="aba in abasPc"
        :key="aba.para"
        :to="aba.para"
        :class="{ active: ativa(aba.para) }"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <template v-if="aba.icone === 'inicio'">
            <path d="m4 10 8-6 8 6v9H4z" />
            <path d="M9 19v-6h6v6" />
          </template>
          <template v-else-if="aba.icone === 'busca'">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </template>
          <template v-else-if="aba.icone === 'assistidos'">
            <path d="M12 8v4l3 2" />
            <circle cx="12" cy="12" r="9" />
          </template>
          <template v-else-if="aba.icone === 'admin'">
            <path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6l-8-3Z" />
          </template>
          <template v-else>
            <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
          </template>
        </svg>
        <span>{{ aba.rotulo }}</span>
        <b v-if="aba.icone === 'assistidos' && historico.total">{{ historico.total }}</b>
      </RouterLink>
    </nav>

    <RouterLink to="/ajustes" class="perfil" aria-label="Abrir ajustes e perfil">
      <span v-if="conta.conectadoGoogle && conta.usuario?.foto && !fotoFalhou" class="avatar">
        <img :src="conta.usuario.foto" alt="" referrerpolicy="no-referrer" @error="fotoFalhou = true" />
      </span>
      <span v-else-if="conta.conectadoGoogle" class="avatar">{{ inicial }}</span>
      <svg v-else viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20c.8-4 3.2-6 7-6s6.2 2 7 6" />
      </svg>
    </RouterLink>
  </header>

  <nav class="mobile-tabbar" aria-label="Navegação principal móvel">
    <RouterLink
      v-for="aba in abas"
      :key="aba.para"
      :to="aba.para"
      :class="{ active: ativa(aba.para) }"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <template v-if="aba.icone === 'inicio'">
          <path d="m4 10 8-6 8 6v9H4z" />
          <path d="M9 19v-6h6v6" />
        </template>
        <template v-else-if="aba.icone === 'busca'">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </template>
        <template v-else-if="aba.icone === 'assistidos'">
          <path d="M12 8v4l3 2" />
          <circle cx="12" cy="12" r="9" />
        </template>
        <template v-else>
          <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
        </template>
      </svg>
      <span>{{ aba.rotulo }}</span>
      <b v-if="aba.icone === 'assistidos' && historico.total">{{ historico.total }}</b>
    </RouterLink>
  </nav>
</template>

<style scoped>
.nav-flutuante {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 50;
  width: min(1180px, calc(100% - 32px));
  min-height: 60px;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 16px;
  padding: 7px 10px 7px 18px;
  border: 1px solid rgba(244, 237, 224, 0.12);
  border-radius: 20px;
  background: rgba(25, 19, 12, 0.72);
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
  box-shadow: 0 14px 42px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(244, 237, 224, 0.07);
  transition: transform 220ms ease, opacity 180ms ease;
  will-change: transform;
}
.nav-flutuante.oculto {
  transform: translate(-50%, calc(-100% - 24px));
  opacity: 0;
  pointer-events: none;
}
.marca {
  justify-self: start;
  display: flex;
  align-items: center;
  width: 112px;
  line-height: 0;
  text-decoration: none;
}
.marca img {
  display: block;
  width: 100%;
  height: auto;
}
.links {
  display: flex;
  align-items: center;
  gap: 4px;
}
.links a {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 12px;
  border-radius: 12px;
  color: var(--muted);
  text-decoration: none;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  white-space: nowrap;
}
.links a:hover { color: var(--cream); }
.links a.active {
  color: var(--ink);
  background: var(--gold);
}
.links svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.links b {
  min-width: 17px;
  height: 17px;
  display: grid;
  place-items: center;
  padding: 0 4px;
  border-radius: 999px;
  background: rgba(244, 237, 224, 0.14);
  font-size: 9px;
}
.perfil {
  justify-self: end;
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--muted);
  background: rgba(244, 237, 224, 0.05);
  text-decoration: none;
  border: 1px solid rgba(244, 237, 224, 0.12);
}
.perfil:hover { color: var(--gold); border-color: rgba(232, 184, 75, 0.45); }
.perfil svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
}
.avatar {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  color: var(--gold);
  font-family: var(--display);
  font-size: 13px;
  font-weight: 800;
}
.avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
.mobile-tabbar {
  display: none;
}

@media (max-width: 760px) {
  .nav-flutuante {
    grid-template-columns: 1fr 40px;
    width: calc(100% - 20px);
    min-height: 56px;
    padding: 7px 10px 7px 14px;
    gap: 8px;
  }

  .links {
    display: none;
  }

  .marca {
    width: 96px;
  }

  .perfil {
    width: 36px;
    height: 36px;
  }

  .mobile-tabbar {
    position: fixed;
    left: 50%;
    bottom: calc(env(safe-area-inset-bottom) + 10px);
    transform: translateX(-50%);
    z-index: 55;
    width: min(390px, calc(100% - 20px));
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 3px;
    padding: 6px;
    border: 1px solid rgba(244, 237, 224, 0.12);
    border-radius: 999px;
    background: rgba(25, 19, 12, 0.82);
    backdrop-filter: blur(22px) saturate(160%);
    -webkit-backdrop-filter: blur(22px) saturate(160%);
    box-shadow:
      0 14px 42px rgba(0, 0, 0, 0.48),
      inset 0 1px 0 rgba(244, 237, 224, 0.07);
  }

  .mobile-tabbar a {
    min-width: 0;
    flex: 1 1 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0;
    padding: 11px 8px;
    border-radius: 999px;
    color: var(--muted);
    text-decoration: none;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    white-space: nowrap;
    transition: color 0.18s, background 0.18s, flex 0.18s, gap 0.18s;
  }

  .mobile-tabbar a.active {
    flex: 1.35 1 0;
    gap: 6px;
    color: var(--ink);
    background: var(--gold);
  }

  .mobile-tabbar a:not(.active):hover {
    color: var(--cream);
  }

  .mobile-tabbar svg {
    width: 19px;
    height: 19px;
    flex: 0 0 auto;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .mobile-tabbar a > span {
    max-width: 0;
    overflow: hidden;
    opacity: 0;
    transition: max-width 0.18s ease, opacity 0.15s ease;
  }

  .mobile-tabbar a.active > span {
    max-width: 70px;
    opacity: 1;
  }

  .mobile-tabbar b {
    min-width: 16px;
    height: 16px;
    display: grid;
    place-items: center;
    padding: 0 4px;
    border-radius: 999px;
    background: rgba(244, 237, 224, 0.14);
    color: var(--cream);
    font-size: 8px;
  }

  .mobile-tabbar a.active b {
    background: rgba(26, 17, 8, 0.2);
    color: var(--ink);
  }
}

@media (max-width: 430px) {
  .nav-flutuante {
    top: 10px;
    min-height: 54px;
  }

  .marca {
    width: 96px;
  }

  .mobile-tabbar {
    width: calc(100% - 16px);
    bottom: calc(env(safe-area-inset-bottom) + 8px);
  }

  .mobile-tabbar a {
    padding: 10px 6px;
    font-size: 9px;
  }

  .mobile-tabbar svg {
    width: 18px;
    height: 18px;
  }
}
</style>
