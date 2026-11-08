<script setup>
/*
 * A resposta da pergunta na Busca (utils/intencaoBusca.js → useBusca `resposta`), no topo:
 *   voz     — "Com a voz de Guilherme Briggs": os títulos dele (a grade de sempre)
 *   juntos  — "Guilherme Briggs e Wendel Bezerra juntos": os títulos com os dois
 *   estudio — "Dublagens do estúdio Delart": leva à página do estúdio
 * A grade mostra 12 e cresce de 12 em 12 (os títulos já estão na memória).
 */
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import FotoPessoa from '@/components/FotoPessoa.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import { plural } from '@/utils/midia'
import { rotaEstudio, rotaPessoa } from '@/utils/rotasPessoa'

const props = defineProps({
  resposta: { type: Object, required: true },
  midias: { type: Array, default: () => [] }, // os da resposta, já com o filtro da tela (Filmes/Séries)
})

const POR_VEZ = 12
const quantos = ref(POR_VEZ)
watch(() => props.resposta, () => { quantos.value = POR_VEZ })
const visiveis = computed(() => props.midias.slice(0, quantos.value))

const pessoas = computed(() => props.resposta.pessoas || (props.resposta.pessoa ? [props.resposta.pessoa] : []))
const tipoDosTitulos = computed(() => (props.resposta.midia === 'filme' ? ['filme', 'filmes'] : props.resposta.midia === 'serie' ? ['série', 'séries'] : ['título', 'títulos']))
const titulo = computed(() => {
  const r = props.resposta
  if (r.tipo === 'estudio') return `Dublagens do estúdio ${r.estudio.nome}`
  if (r.tipo === 'juntos') return `${pessoas.value.map((p) => p.nome).join(' e ')} juntos`
  return `Com a voz de ${r.pessoa.nome}`
})
const resumo = computed(() => {
  if (props.resposta.tipo === 'estudio') return 'Os títulos, as vozes e a história do estúdio'
  const [um, varios] = tipoDosTitulos.value
  if (!props.midias.length) return props.resposta.tipo === 'juntos' ? `Nenhum ${um} com os dois no app ainda` : `Nenhum ${um} cadastrado ainda`
  return plural(props.midias.length, um, varios)
})
</script>

<template>
  <section class="resposta d-grid gap-default" aria-live="polite">
    <header class="cabeca d-flex align-center gap-default p-default radius-default">
      <span v-if="pessoas.length" class="fotos d-flex">
        <RouterLink v-for="p in pessoas" :key="p.id" :to="rotaPessoa(p.id, { aba: 'dublados' })" :aria-label="`Página de ${p.nome}`">
          <FotoPessoa :foto="p.foto || ''" :alt="p.nome" :pessoa-id="p.id" :tamanho="48" />
        </RouterLink>
      </span>
      <span class="d-grid texto">
        <small class="rotulo txt-color-muted">Entendi a pergunta</small>
        <strong>{{ titulo }}</strong>
        <small class="txt-color-muted">{{ resumo }}</small>
      </span>
      <RouterLink v-if="resposta.tipo === 'estudio'" class="ir" :to="rotaEstudio(resposta.estudio.id)">Ver estúdio →</RouterLink>
      <RouterLink v-else-if="resposta.tipo === 'voz'" class="ir" :to="rotaPessoa(resposta.pessoa.id, { aba: 'dublados' })">Ver página →</RouterLink>
    </header>

    <GradeMidias v-if="visiveis.length" formato-fixo="poster" densidade-fixa="padrao" :midias="visiveis" />
    <div v-if="midias.length > quantos" class="d-flex justify-center">
      <button class="btn-secundario pequeno" type="button" @click="quantos += POR_VEZ">
        Mostrar mais ({{ midias.length - quantos }})
      </button>
    </div>
  </section>
</template>

<style scoped>
.resposta { max-width: 1100px; margin: 0 auto 32px; }
.cabeca {
  margin: 0 16px; border: 1px solid rgba(var(--gold-rgb), 0.35);
  background: linear-gradient(135deg, rgba(var(--gold-rgb), 0.1), rgba(var(--gold-rgb), 0.02));
}
.fotos > * + * { margin-left: -16px; } /* os dois rostos encostados (juntos) */
.texto { flex: 1; min-width: 0; }
.texto strong { font-family: var(--display); font-size: 1.125rem; line-height: 1.2; }
.rotulo { font-size: var(--texto-min); letter-spacing: 0.16em; text-transform: uppercase; }
.ir { color: var(--gold); font-size: 0.75rem; font-weight: 700; white-space: nowrap; text-decoration: none; }
@media (max-width: 520px) {
  .cabeca { flex-wrap: wrap; }
  .ir { width: 100%; text-align: right; }
}
</style>
