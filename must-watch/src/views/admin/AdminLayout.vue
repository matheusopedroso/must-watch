<script setup>
/*
 * Moldura das telas de administração (/admin/*). Tem cara de ferramenta, não de página do app:
 *   computador  menu lateral fixo, com as seções agrupadas e o número de pendentes de cada fila
 *   celular     barra no topo com o nome da tela; o mesmo menu abre por cima (gaveta)
 * Sem o menu, o rodapé e os avisos do app (meta.semNavegacao + meta.molduraAdmin no router);
 * "Voltar ao app" leva para a Início. O menu, o título e as filas: utils/adminMenu.js.
 * Busca rápida (Ctrl+K / ⌘K, ou a lupa): components/admin/BuscaAdmin.vue.
 * Estilos compartilhados das telas: assets/admin.css. Quem não é admin nem chega aqui: a guarda
 * do router (meta.admin) manda de volta.
 */
import { computed, onMounted, provide, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { useEventListener } from '@vueuse/core'
import IconeApp from '@/components/IconeApp.vue'
import BuscaAdmin from '@/components/admin/BuscaAdmin.vue'
import { contarPedidosRemocao } from '@/repositorios/remocoes'
import { contarSugestoesPendentes } from '@/repositorios/sugestoes'
import { contarRelatos } from '@/repositorios/relatos'
import { contarPedidosConvite } from '@/repositorios/listaEspera'
import { contarPedidosExclusao } from '@/repositorios/editores'
import { MENU_ADMIN, itemAtivo, tituloDaTela } from '@/utils/adminMenu'
import UsoDoDia from '@/components/admin/UsoDoDia.vue'

const route = useRoute()

// pendentes das filas (1 contagem de cada ao abrir a administração;
// as próprias telas atualizam o número conforme resolvem os itens)
const pendentes = ref({ sugestoes: null, remocoes: null, relatos: null, 'lista-espera': null, editores: null })
onMounted(async () => {
  const [sugestoes, remocoes, relatos, lista, editores] = await Promise.all([
    contarSugestoesPendentes(), contarPedidosRemocao(), contarRelatos(), contarPedidosConvite(),
    contarPedidosExclusao(),
  ])
  pendentes.value = { sugestoes, remocoes, relatos, 'lista-espera': lista, editores }
})
const definir = (chave) => (n) => { pendentes.value = { ...pendentes.value, [chave]: n } }
provide('definirSugestoesPendentes', definir('sugestoes'))
provide('definirRemocoesPendentes', definir('remocoes'))
provide('definirRelatosPendentes', definir('relatos'))
provide('definirListaPendentes', definir('lista-espera'))
provide('definirEditoresPendentes', definir('editores'))
// a Divulgação e a Visão geral leem os números
provide('pendentesAdmin', pendentes)

const aba = computed(() => (typeof route.query.aba === 'string' ? route.query.aba : ''))
const ativo = computed(() => itemAtivo(route.name, aba.value))
const titulo = computed(() => tituloDaTela(route.name, aba.value))
const total = (item) => (item.pendente ? pendentes.value[item.pendente] || 0 : 0)

/* gaveta do celular: fecha ao trocar de tela e com Esc */
const menuAberto = ref(false)
watch(() => route.fullPath, () => { menuAberto.value = false })

/* busca rápida: Ctrl+K (⌘K no Mac) de qualquer tela do admin */
const buscaAberta = ref(false)
const ehMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
function abrirBusca() {
  menuAberto.value = false
  buscaAberta.value = true
}
useEventListener(document, 'keydown', (e) => {
  if (e.key === 'Escape') menuAberto.value = false
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    if (buscaAberta.value) buscaAberta.value = false
    else abrirBusca()
  }
})
</script>

<template>
  <div class="admin" :class="{ 'menu-aberto': menuAberto }">
    <aside id="admin-menu" class="lateral d-flex d-flex-col gap-default p-default" aria-label="Menu da administração">
      <div class="d-flex align-center gap-sx">
        <img class="radius-sx" src="/icon-192.png" alt="" width="32" height="32" />
        <strong class="marca">Must Watch</strong>
        <span class="selo-admin radius-pilula">Admin</span>
        <button class="botao-icone fechar m-l-auto radius-pilula" type="button" aria-label="Fechar o menu" @click="menuAberto = false">
          <IconeApp nome="fechar" />
        </button>
      </div>

      <button class="item buscar d-flex align-center gap-sx radius-sx" type="button" @click="abrirBusca">
        <IconeApp nome="lupa" class="icone" />
        <span class="rotulo">Buscar</span>
        <kbd class="tecla m-l-auto">{{ ehMac ? '⌘K' : 'Ctrl K' }}</kbd>
      </button>

      <nav class="d-grid gap-default">
        <div v-for="g in MENU_ADMIN" :key="g.titulo || 'inicio'" class="d-grid">
          <p v-if="g.titulo" class="grupo m-b-sx">{{ g.titulo }}</p>
          <RouterLink
            v-for="item in g.itens"
            :key="item.id"
            :to="item.para"
            class="item d-flex align-center gap-sx radius-sx"
            :class="{ ativo: ativo === item.id }"
            :aria-current="ativo === item.id ? 'page' : undefined"
          >
            <IconeApp :nome="item.icone" class="icone" />
            <span class="rotulo">{{ item.rotulo }}</span>
            <span v-if="total(item)" class="contador m-l-auto radius-pilula" :aria-label="`${total(item)} pendentes`">{{ total(item) }}</span>
          </RouterLink>
        </div>
      </nav>

      <RouterLink class="item voltar d-flex align-center gap-sx radius-sx" :to="{ name: 'home' }">
        <IconeApp nome="seta-esquerda" class="icone" />
        Voltar ao app
      </RouterLink>
    </aside>
    <div v-if="menuAberto" class="veu" aria-hidden="true" @click="menuAberto = false"></div>

    <div class="corpo">
      <header class="topo d-flex align-center gap-default">
        <button
          class="botao-icone abrir radius-pilula"
          type="button"
          aria-controls="admin-menu"
          :aria-expanded="menuAberto"
          aria-label="Abrir o menu da administração"
          @click="menuAberto = true"
        >
          <IconeApp nome="menu" />
        </button>
        <div class="d-grid">
          <h1>{{ titulo }}</h1>
          <p v-if="route.meta.subtitulo" class="subtitulo">{{ route.meta.subtitulo }}</p>
        </div>
        <!-- o uso do Firestore hoje (leituras e gravações), em toda tela do admin -->
        <UsoDoDia class="uso m-l-auto" compacto />
        <button class="botao-icone lupa radius-pilula" type="button" aria-label="Buscar no admin" @click="abrirBusca">
          <IconeApp nome="lupa" />
        </button>
      </header>
      <RouterView />
      <BuscaAdmin v-model:aberto="buscaAberta" />
    </div>
  </div>
</template>

<style src="@/assets/admin.css"></style>
<style lang="scss" src="@/assets/admin/consumo.scss"></style>
<style scoped>
/* menu lateral: fixo no computador, gaveta no celular */
.lateral {
  position: fixed; top: 0; bottom: 0; left: 0; z-index: 70; width: 256px; overflow-y: auto;
  padding-top: max(16px, env(safe-area-inset-top));
  background: var(--ink-2); border-right: 1px solid rgba(var(--cream-rgb), 0.08);
}
.marca { font-family: var(--display); font-size: 0.9375rem; white-space: nowrap; }
.selo-admin {
  padding: 2px 8px; background: rgba(var(--gold-rgb), 0.16); color: var(--gold);
  font-family: var(--ui); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase;
}
.grupo {
  margin-top: 0; color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 700;
  letter-spacing: 0.12em; text-transform: uppercase; padding-inline: 8px;
}
.item {
  min-height: 40px; padding: 0 8px; color: rgba(var(--cream-rgb), 0.78); font-family: var(--ui); font-size: 0.8438rem;
  text-decoration: none; transition: background 0.15s, color 0.15s;
}
.item:hover { background: rgba(var(--cream-rgb), 0.05); color: var(--cream); }
.item.ativo { background: rgba(var(--selecao-rgb), 0.14); color: var(--cream); font-weight: 700; }
.item.ativo .icone { stroke: var(--selecao); }
.rotulo { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.icone { width: 18px; height: 18px; flex: 0 0 auto; stroke-width: 1.8; }
.contador {
  min-width: 24px; padding: 2px 8px; background: var(--gold); color: var(--sobre-destaque);
  font-size: var(--texto-min); font-weight: 700; text-align: center;
}
.voltar { margin-top: auto; color: var(--muted); }
.buscar { width: 100%; border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.03); cursor: pointer; }
.tecla { padding: 2px 8px; border-radius: var(--raio-sx); border: 1px solid rgba(var(--cream-rgb), 0.16); color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); }
.botao-icone {
  display: grid; place-items: center; width: 40px; height: 40px; flex: 0 0 auto; padding: 0; cursor: pointer;
  border: 1px solid rgba(var(--cream-rgb), 0.12); background: none; color: var(--cream);
}
.botao-icone svg { width: 18px; height: 18px; }

/* conteúdo: ao lado do menu no computador */
.corpo { margin-left: 256px; min-height: 100vh; padding: 0 32px 40px; }
.topo { padding: 32px 0 24px; }
h1 { margin: 0; font-family: var(--display); font-size: 1.6rem; line-height: 1.2; }
.subtitulo { margin: 4px 0 0; color: var(--muted); font-size: 0.875rem; }
.abrir, .fechar, .veu, .lupa { display: none; }

/* celular e tablet: o menu vira gaveta e o topo gruda em cima */
@media (max-width: 1023px) {
  .lateral { width: min(288px, 88vw); transform: translateX(-100%); transition: transform 0.22s ease; box-shadow: 0 0 48px rgba(0, 0, 0, 0.5); }
  .menu-aberto .lateral { transform: none; }
  .abrir, .fechar, .lupa { display: grid; }
  .veu { display: block; position: fixed; inset: 0; z-index: 69; background: rgba(0, 0, 0, 0.55); }
  .corpo { margin-left: 0; padding: 0 16px 40px; }
  .topo {
    position: sticky; top: 0; z-index: 10; margin: 0 -16px 16px; padding: max(8px, env(safe-area-inset-top)) 16px 8px;
    background: rgba(var(--ink-rgb), 0.88); border-bottom: 1px solid rgba(var(--cream-rgb), 0.08);
    backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  }
  h1 { font-size: 1.15rem; }
  .subtitulo { display: none; }
}
/* celular: o uso do dia não cabe ao lado do título; desce para uma linha própria, embaixo (a lupa fica na 1ª) */
@media (max-width: 720px) {
  .topo { flex-wrap: wrap; row-gap: 8px; }
  .lupa { margin-left: auto; }
  .uso { order: 3; flex-basis: 100%; margin-left: 0; flex-wrap: wrap; white-space: normal; }
}
@media (prefers-reduced-motion: reduce) { .lateral { transition: none; } }
</style>
