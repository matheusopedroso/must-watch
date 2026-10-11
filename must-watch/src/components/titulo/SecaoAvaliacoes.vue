<script setup>
/*
 * Avaliações como seção (no fim da aba Detalhes do título e do episódio), em vez de aba:
 * média e total no cabeçalho, as últimas avaliações num trilho e "Ver todas" abrindo a
 * lista completa (PainelAvaliacoes) num modal. Sem nenhuma, um convite para avaliar.
 * Só busca quando a seção chega perto da tela.
 */
import { computed, ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import ModalBase from '@/components/ModalBase.vue'
import PainelAvaliacoes from '@/components/PainelAvaliacoes.vue'

const props = defineProps({
  chave: { type: String, required: true },
  titulo: { type: String, default: '' },
  rotulo: { type: String, default: 'título' }, // "filme", "série", "episódio"
})
const emit = defineEmits(['avaliar'])

const avaliacoes = useAvaliacoesStore()
const secao = ref(null)
const carregada = ref(false)
const vendoTodas = ref(false)

const visiveis = computed(() => avaliacoes.publicasPara(props.chave).filter((a) => !a.oculto))
const media = computed(() => {
  const notas = visiveis.value.map((a) => Number(a.nota)).filter(Number.isFinite)
  return notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null
})
const recentes = computed(() => [...visiveis.value]
  .sort((a, b) => Number(b.atualizadoEm || 0) - Number(a.atualizadoEm || 0))
  .slice(0, 8))

async function carregar() {
  if (carregada.value || !props.chave) return
  carregada.value = true
  try { await avaliacoes.carregarPublicas(props.chave) } catch { /* segue com o que houver */ }
}
useIntersectionObserver(secao, ([e]) => { if (e?.isIntersecting) carregar() }, { rootMargin: '400px 0px' })
watch(() => props.chave, () => { carregada.value = false; vendoTodas.value = false })

const dataCurta = (valor) => {
  const n = Number(valor)
  return Number.isFinite(n) && n ? new Date(n).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : ''
}
</script>

<template>
  <section ref="secao" class="secao-avaliacoes">
    <div class="cabecalho">
      <div>
        <h2 class="titulo-secao">Avaliações</h2>
        <p v-if="media !== null" class="resumo">
          <span class="media">★ {{ media.toFixed(1).replace('.', ',') }}</span>
          · {{ visiveis.length }} {{ visiveis.length === 1 ? 'avaliação' : 'avaliações' }}
        </p>
      </div>
      <button v-if="visiveis.length" class="pilula" type="button" @click="vendoTodas = true">Ver todas</button>
    </div>

    <TrilhoComSetas v-if="recentes.length" largura="280px" largura-movel="248px" espaco="16px" espaco-movel="8px" rotulo="Avaliações recentes">
      <button v-for="a in recentes" :key="a.id" class="cartao-avaliacao pressionavel" type="button" @click="vendoTodas = true">
        <span class="autor">
          <img v-if="a.foto" :src="a.foto" alt="" loading="lazy" />
          <span v-else class="autor-vazio" aria-hidden="true">●</span>
          <strong>{{ a.nome }}</strong>
          <small>{{ dataCurta(a.atualizadoEm) }}</small>
        </span>
        <span class="nota">★ {{ a.nota }}/10</span>
        <span v-if="a.spoiler" class="texto spoiler">⚠ Contém spoilers — toque para ver</span>
        <span v-else-if="a.descricao" class="texto">{{ a.descricao }}</span>
        <span v-else-if="a.tags?.length" class="texto">{{ a.tags.join(' · ') }}</span>
      </button>
    </TrilhoComSetas>

    <div v-else class="convite">
      <p>Ainda ninguém avaliou {{ rotulo === 'episódio' ? 'este episódio' : `este ${rotulo}` }}. Seja o primeiro.</p>
      <button class="btn primary radius-md small" type="button" @click="emit('avaliar')">Avaliar</button>
    </div>

    <ModalBase :aberto="vendoTodas" :camada="260" largura="680px" rotulo="Todas as avaliações" @fechar="vendoTodas = false">
      <PainelAvaliacoes v-if="vendoTodas" :chave="chave" :titulo="titulo" :rotulo="rotulo" />
    </ModalBase>
  </section>
</template>

<style scoped>
.secao-avaliacoes { margin-top: 32px; padding-top: 24px; border-top: 1px solid rgba(244, 237, 224, 0.09); }
.cabecalho { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
.titulo-secao { margin: 0; font-family: var(--display); font-size: 18px; font-weight: 700; }
.resumo { margin: 4px 0 0; color: var(--muted); font-family: var(--ui); font-size: 12px; }
.media { color: var(--gold); font-weight: 800; }
.cartao-avaliacao {
  display: grid; gap: 8px; align-content: start; height: 100%; padding: 16px; border-radius: 16px; cursor: pointer;
  border: 1px solid rgba(244, 237, 224, 0.08); background: rgba(244, 237, 224, 0.03); color: inherit; font: inherit; text-align: left;
}
.cartao-avaliacao:hover { border-color: rgba(var(--gold-rgb), 0.4); }
.autor { display: flex; align-items: center; gap: 8px; min-width: 0; font-family: var(--ui); }
.autor img, .autor-vazio { width: 24px; height: 24px; flex: 0 0 auto; border-radius: 50%; object-fit: cover; }
.autor-vazio { display: grid; place-items: center; background: var(--ink-2); color: var(--muted); font-size: 10px; }
.autor strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
.autor small { margin-left: auto; color: var(--muted); font-size: 11px; }
.nota { color: var(--gold); font-family: var(--ui); font-size: 13px; font-weight: 800; }
.texto {
  color: rgba(246, 239, 221, 0.86); font-size: 13px; line-height: 1.5;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}
.texto.spoiler { color: var(--muted); font-style: italic; }
.convite {
  display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px; border-radius: 16px;
  border: 1px dashed rgba(244, 237, 224, 0.14); color: var(--muted); font-size: 13px;
}
.convite p { margin: 0; }
@media (max-width: 560px) { .convite { flex-direction: column; align-items: flex-start; } }
</style>
