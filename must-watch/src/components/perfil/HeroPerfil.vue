<script setup>
/*
 * O topo do Perfil (PainelPerfil.vue), no banner padrão das telas (HeroPagina.vue): a foto, o
 * nome, o e-mail e a idade; à direita, "Editar perfil" (com conta) ou "Entrar" (sem conta).
 *
 * A cena do fundo: do filme da vida, da série da vida (Editar perfil) ou do último assistido
 * (utils/numerosPerfil.js → tituloDoBanner). O último assistido já guarda a cena na entrada; só
 * o filme/série da vida custam uma consulta leve e em cache (cenaDoTitulo).
 */
import { computed, ref, watch } from 'vue'
import HeroPagina from '@/components/HeroPagina.vue'
import { cenaDoTitulo } from '@/services/tmdb/relacionados'
import { useContaStore } from '@/stores/conta'
import { useConfigStore } from '@/stores/config'
import { fotoDeExibicao, idadeEm, nomeDeExibicao } from '@/utils/perfil'
import { tituloDoBanner } from '@/utils/numerosPerfil'

const props = defineProps({
  recentes: { type: Array, default: () => [] }, // os assistidos, do mais recente (PainelPerfil)
})
const emit = defineEmits(['entrar', 'editar'])

const conta = useContaStore()
const config = useConfigStore()

/* quem é */
const nome = computed(() => nomeDeExibicao(config.perfil, conta.usuario, conta.conectadoGoogle))
const inicial = computed(() => nome.value.trim().charAt(0).toUpperCase() || 'M')
const foto = computed(() => fotoDeExibicao(config.perfil, conta.usuario))
const fotoFalhou = ref(false)
watch(foto, () => { fotoFalhou.value = false })
const idade = computed(() => idadeEm(config.perfil?.nascimento))
const recado = computed(() => {
  if (!conta.conectadoGoogle) return 'Seus dados ficam só neste aparelho. Entre para guardar na conta.'
  return [conta.usuario?.email, idade.value !== null ? `${idade.value} anos` : ''].filter(Boolean).join(' · ')
})

/* a cena do fundo */
const titulo = computed(() => tituloDoBanner(config.perfil, props.recentes))
const chave = computed(() => (titulo.value ? `${titulo.value.tipo}:${titulo.value.id}` : ''))
const cena = ref(null)
watch(chave, async (atual) => {
  const t = titulo.value
  cena.value = t?.fundo || null
  if (!t || t.fundo) return
  const caminho = await cenaDoTitulo(t.tipo, t.id).catch(() => null)
  if (chave.value === atual) cena.value = caminho
}, { immediate: true })
</script>

<template>
  <HeroPagina :cena="cena">
    <div class="quem d-flex align-center gap-default">
      <span class="foto d-grid grid-center radius-full">
        <img v-if="foto && !fotoFalhou" :src="foto" alt="" referrerpolicy="no-referrer" @error="fotoFalhou = true" />
        <template v-else>{{ inicial }}</template>
      </span>
      <div class="textos d-grid gap-sx">
        <span class="rotulo">Perfil</span>
        <h1 class="nome m-0">{{ nome }}</h1>
        <span v-if="recado" class="recado">{{ recado }}</span>
      </div>
    </div>

    <template #acoes>
      <button v-if="conta.conectadoGoogle" type="button" class="btn contorno smaller" @click="emit('editar')">Editar perfil</button>
      <button v-else type="button" class="btn primary radius-md smaller" :disabled="conta.carregando" @click="emit('entrar')">
        {{ conta.carregando ? 'Abrindo…' : 'Entrar com Google' }}
      </button>
    </template>
  </HeroPagina>
</template>

<style scoped>
.foto {
  flex: 0 0 auto;
  width: clamp(80px, 10vw, 120px);
  height: clamp(80px, 10vw, 120px);
  overflow: hidden;
  background: var(--ink-2);
  box-shadow: 0 0 0 3px rgba(var(--gold-rgb), 0.6), 0 16px 40px rgba(0, 0, 0, 0.5);
  color: var(--gold);
  font-family: var(--display);
  font-size: clamp(32px, 4vw, 48px);
  font-weight: 800;
}
.foto img { width: 100%; height: 100%; display: block; object-fit: cover; }
.textos { min-width: 0; }
.rotulo { color: var(--gold); font-size: 12px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
.nome {
  font-family: var(--display);
  font-size: clamp(32px, 4.4vw, 56px);
  line-height: 1.05;
  overflow-wrap: anywhere;
  text-shadow: 0 2px 16px rgba(0, 0, 0, 0.5);
}
.recado { color: var(--cream); font-size: 14px; opacity: 0.8; overflow-wrap: anywhere; }
</style>
