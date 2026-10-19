<script setup>
/*
 * A foto no topo do PC, com o menu que abre ao passar o mouse.
 *
 * Por que hover e não clique: a foto já é um link para o Perfil, e tirar isso dela só para
 * abrir um menu piora o caminho de quem queria a tela inteira. Assim o clique continua
 * levando ao Perfil e o menu aparece sozinho para quem só quer um atalho.
 *
 * Detalhes que fazem o hover não irritar: uma carência de 180 ms ao sair, para o mouse poder
 * atravessar o vão entre a foto e o painel; e o painel encosta na foto por um "degrau"
 * invisível (.ponte), senão o menu fecha no meio do caminho.
 * Teclado entra pelo foco (focusin/focusout) e sai com Esc.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { onKeyStroke } from '@vueuse/core'
import AvatarConta from '@/components/AvatarConta.vue'
import IconeSecao from '@/components/perfil/IconeSecao.vue'
import { itensDoPerfil } from '@/components/perfil/secoes'
import { useContaStore } from '@/stores/conta'
import { useAvisosStore } from '@/stores/avisos'
import { useUiStore } from '@/stores/ui'
import { useSairDaConta } from '@/composables/useSairDaConta'

const props = defineProps({
  oculto: { type: Boolean, default: false }, // o topo sumiu ao rolar
})

const CARENCIA_MS = 180

const conta = useContaStore()
const avisos = useAvisosStore()
const sair = useSairDaConta()
const route = useRoute()

const aberto = ref(false)
let relogio = null
const cancelar = () => { if (relogio) { clearTimeout(relogio); relogio = null } }
function abrir() { cancelar(); aberto.value = true }
function agendarFechar() {
  cancelar()
  relogio = setTimeout(() => { aberto.value = false }, CARENCIA_MS)
}
function fechar() { cancelar(); aberto.value = false }

onKeyStroke('Escape', () => { if (aberto.value) fechar() })
watch(() => route.fullPath, fechar)
watch(() => props.oculto, (sumiu) => { if (sumiu) fechar() })
onBeforeUnmount(cancelar)

const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
// as mesmas linhas da tela do Perfil, na mesma ordem (components/perfil/secoes.js)
const meusItens = computed(() => itensDoPerfil(ehAdmin.value))
const naoVistos = computed(() => avisos.naoVistos.length)

const nome = computed(() => conta.usuario?.nome || (conta.conectadoGoogle ? 'Conta Google' : 'Visitante'))
const recado = computed(() => (conta.conectadoGoogle ? conta.usuario?.email : 'Dados só neste aparelho'))

const ui = useUiStore()
function relatar() {
  fechar()
  ui.abrirRelato()
}

async function sairDaqui() {
  fechar()
  await sair()
}
</script>

<template>
  <div
    class="menu-perfil"
    @mouseenter="abrir"
    @mouseleave="agendarFechar"
    @focusin="abrir"
    @focusout="agendarFechar"
  >
    <RouterLink
      to="/ajustes"
      class="foto d-grid grid-center radius-full"
      :class="{ ativo: aberto }"
      aria-label="Abrir o perfil"
      aria-haspopup="menu"
      :aria-expanded="aberto"
    >
      <AvatarConta />
    </RouterLink>

    <Transition name="menu">
      <div v-if="aberto" class="painel radius-default" role="menu" aria-label="Perfil">
        <!-- o degrau invisível que liga a foto ao painel: sem ele o menu fecha no vão -->
        <span class="ponte" aria-hidden="true"></span>

        <RouterLink to="/ajustes" class="cabeca d-flex align-center gap-sx p-default" role="menuitem" @click="fechar">
          <span class="cabeca-foto d-grid grid-center radius-full"><AvatarConta /></span>
          <span class="cabeca-textos">
            <strong>{{ nome }}</strong>
            <span>{{ recado }}</span>
          </span>
        </RouterLink>

        <div class="itens p-sx">
          <RouterLink
            v-for="item in meusItens"
            :key="item.id"
            :to="item.para"
            class="item d-flex align-center gap-sx p-sx radius-md"
            role="menuitem"
            @click="fechar"
          >
            <IconeSecao :nome="item.icone" />
            <span>{{ item.titulo }}</span>
            <i v-if="item.id === 'avisos' && naoVistos" class="contador">{{ naoVistos > 9 ? '9+' : naoVistos }}</i>
          </RouterLink>

          <!-- "Reportar um problema": modal global (components/app/ModalRelato.vue) -->
          <button type="button" class="item d-flex align-center gap-sx p-sx radius-md" role="menuitem" @click="relatar">
            <IconeSecao nome="relatar" />
            <span>Reportar um problema</span>
          </button>

          <button v-if="conta.conectadoGoogle" type="button" class="item perigo d-flex align-center gap-sx p-sx radius-md" role="menuitem" @click="sairDaqui">
            <IconeSecao nome="sair" />
            <span>Sair da conta</span>
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.menu-perfil { position: relative; }
/* o mesmo botão redondo de antes (e do sininho ao lado) */
.foto {
  width: 40px;
  height: 40px;
  border: 1px solid rgba(244, 237, 224, 0.12);
  background: rgba(244, 237, 224, 0.05);
  color: var(--muted);
  text-decoration: none;
}
.foto:hover,
.foto.ativo { color: var(--gold); border-color: rgba(var(--gold-rgb), 0.45); }

.painel {
  position: absolute;
  top: calc(100% + 16px);
  right: 0;
  z-index: 60;
  width: 260px;
  overflow: hidden;
  border: 1px solid rgba(244, 237, 224, 0.12);
  background: rgba(25, 19, 12, 0.96);
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
  box-shadow: 0 24px 56px rgba(0, 0, 0, 0.5);
}
/* cobre o vão entre a foto e o painel, para o mouse atravessar sem fechar */
.ponte {
  position: absolute;
  top: -16px;
  right: 0;
  left: 0;
  height: 16px;
}

.cabeca {
  border-bottom: 1px solid rgba(244, 237, 224, 0.08);
  color: var(--cream);
  text-decoration: none;
}
.cabeca:hover { background: rgba(244, 237, 224, 0.05); }
.cabeca-foto {
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  overflow: hidden;
  background: rgba(244, 237, 224, 0.08);
  color: var(--gold);
}
.cabeca-textos { min-width: 0; }
.cabeca-textos strong,
.cabeca-textos span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cabeca-textos strong { font-family: var(--ui); font-size: 13px; font-weight: 700; }
.cabeca-textos span { margin-top: 4px; color: var(--muted); font-size: 11px; }

.itens { display: grid; gap: 4px; }
.item {
  width: 100%;
  border: 0;
  background: none;
  color: var(--cream);
  font-family: var(--ui);
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.item:hover { background: rgba(244, 237, 224, 0.06); color: var(--gold); }
.item svg {
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
  color: var(--muted);
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.item:hover svg { color: var(--gold); }
.item > span { flex: 1; min-width: 0; }
.contador {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--gold);
  color: var(--sobre-destaque);
  font-size: 11px;
  font-style: normal;
  font-weight: 800;
  line-height: 1;
}
.item.perigo { color: var(--erro); }
.item.perigo:hover { background: rgba(217, 138, 120, 0.1); color: var(--erro); }
.item.perigo:hover svg { color: var(--erro); }

.menu-enter-active, .menu-leave-active { transition: opacity 0.15s ease, transform 0.15s ease; }
.menu-enter-from, .menu-leave-to { opacity: 0; transform: translateY(-8px); }
@media (prefers-reduced-motion: reduce) {
  .menu-enter-active, .menu-leave-active { transition: opacity 0.15s ease; }
  .menu-enter-from, .menu-leave-to { transform: none; }
}
/* aparelho sem mouse (celular, tablet): a foto é só o link, sem menu nenhum */
@media (hover: none) {
  .painel { display: none; }
}
</style>
