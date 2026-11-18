<script setup>
/*
 * Admin: a lista vira uma coleção do Must Watch (⋮ da lista → "Publicar como coleção"), uma página
 * aberta a todos em /colecao/:slug, com os títulos na ordem em que estão na tela. Mudou a lista?
 * Publica de novo (o mesmo endereço). O banner da lista vira a cena da coleção.
 * A regra fica em utils/colecoes.js; quem grava é composables/useColecoesAdmin.js.
 * "Ver no celular": a página como vai ficar, numa moldura de celular (usePreviaEmQuadro.js), com o
 * que está no formulário — sem gravar e sem consultar nada (as notas e os gêneros que a publicação
 * busca no TMDB ainda não aparecem).
 */
import Carregando from '@/components/Carregando.vue'
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ModalBase from '@/components/ModalBase.vue'
import Interruptor from '@/components/Interruptor.vue'
import { useColecoesAdmin } from '@/composables/useColecoesAdmin'
import { useEnviarPrevia } from '@/composables/usePreviaEmQuadro'
import { carregarColecao } from '@/repositorios/colecoes'
import { MAX_DESCRICAO_COLECAO, MAX_NOME_COLECAO, TIPOS_COLECAO, colecaoDaLista, montarColecao } from '@/utils/colecoes'
import { plural } from '@/utils/midia'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  lista: { type: Object, default: null }, // { id, nome, banner }
  itens: { type: Array, default: () => [] }, // na ordem da tela
})
const emit = defineEmits(['fechar'])

const col = useColecoesAdmin()
const existente = ref(null) // a linha do catálogo, se esta lista já foi publicada
const preparando = ref(false)
const form = reactive({ nome: '', tipo: 'tema', descricao: '', numerada: false, inicio: true })

watch(() => props.aberto, async (aberto) => {
  if (!aberto || !props.lista) return
  preparando.value = true
  Object.assign(form, { nome: props.lista.nome, tipo: 'tema', descricao: '', numerada: false, inicio: true })
  try {
    const catalogo = await col.carregar()
    existente.value = colecaoDaLista(catalogo, props.lista.id)
    if (existente.value) {
      const atual = await carregarColecao(existente.value.slug, { forcar: true })
      Object.assign(form, {
        nome: existente.value.nome,
        tipo: existente.value.tipo,
        descricao: atual?.descricao || '',
        numerada: Boolean(atual?.numerada),
        inicio: Boolean(existente.value.inicio),
      })
    }
  } catch {
    existente.value = null
  } finally {
    preparando.value = false
  }
}, { immediate: true })

// franquia: a ordem importa (numerada) — muda junto ao trocar o tipo, e dá para desligar
function escolherTipo(tipo) {
  form.tipo = tipo
  form.numerada = tipo === 'franquia'
}

const validos = computed(() => props.itens.filter((i) => i?.id && (i.tipo === 'filme' || i.tipo === 'serie')).length)
const publicando = computed(() => col.ocupado.value === 'publicar')
const textoProgresso = computed(() => {
  const p = col.progresso.value
  return p ? `Buscando os dados dos títulos… ${p.feitos} de ${p.total}` : ''
})

/* a prévia no celular: a coleção montada com o que está na tela (a mesma regra de publicar) */
const verCelular = ref(false)
const quadro = ref(null)
const previa = computed(() => montarColecao({ ...form, slug: existente.value?.slug, fundo: props.lista?.banner || null, titulos: props.itens }).colecao || null)
useEnviarPrevia('colecao', quadro, () => (verCelular.value ? previa.value : null))
watch(() => props.aberto, (aberto) => { if (!aberto) verCelular.value = false })

async function publicar() {
  const slug = await col.publicar({ lista: props.lista, itens: props.itens, form: { ...form }, existente: existente.value })
  if (slug) emit('fechar')
}
async function tirar() {
  if (existente.value && (await col.tirar(existente.value))) emit('fechar')
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Coleção do Must Watch" @fechar="emit('fechar')">
    <h2 class="titulo-modal">{{ existente ? 'Atualizar a coleção' : 'Publicar como coleção' }}</h2>
    <p class="descricao-modal">
      Admin: a lista vira uma página aberta a todos, com {{ plural(validos, 'título', 'títulos') }} na ordem em que estão agora.
      <template v-if="existente"> Já está no ar: publicar de novo troca pelo que a lista tem hoje.</template>
    </p>

    <Carregando v-if="preparando" texto="Conferindo as coleções…" />

    <form v-else class="d-grid gap-default" @submit.prevent="publicar">
      <label class="d-grid gap-sx">
        <span class="rotulo-campo">Nome</span>
        <input v-model="form.nome" class="campo" :maxlength="MAX_NOME_COLECAO" required />
      </label>

      <div class="d-grid gap-sx" role="radiogroup" aria-label="Tipo da coleção">
        <span class="rotulo-campo">Tipo</span>
        <div class="d-flex flex-wrap gap-sx">
          <button
            v-for="(t, id) in TIPOS_COLECAO"
            :key="id"
            type="button"
            class="chip"
            :class="{ ativo: form.tipo === id }"
            role="radio"
            :aria-checked="form.tipo === id"
            :title="t.descricao"
            @click="escolherTipo(id)"
          >{{ t.rotulo }}</button>
        </div>
      </div>

      <label class="d-grid gap-sx">
        <span class="rotulo-campo">Descrição</span>
        <textarea v-model="form.descricao" class="campo area" rows="3" :maxlength="MAX_DESCRICAO_COLECAO" placeholder="O que une estes títulos (aparece no topo da página)" />
      </label>

      <ul class="d-grid gap-sx lista-limpa m-0">
        <li class="linha-opcao d-flex align-center gap-default p-sx radius-sx">
          <span class="linha-opcao-textos d-grid">
            <strong>Numerar os títulos</strong>
            <small>Para quando a ordem importa (uma franquia, uma maratona)</small>
          </span>
          <Interruptor v-model="form.numerada" rotulo="Numerar os títulos" />
        </li>
        <li class="linha-opcao d-flex align-center gap-default p-sx radius-sx">
          <span class="linha-opcao-textos d-grid">
            <strong>Na faixa Coleções da Início</strong>
            <small>Sem isto, a coleção só abre pelo link e pela página dos títulos</small>
          </span>
          <Interruptor v-model="form.inicio" rotulo="Mostrar na faixa Coleções da Início" />
        </li>
      </ul>

      <div v-if="previa" class="d-grid gap-sx">
        <button type="button" class="btn-secundario pequeno justify-self-start" :aria-expanded="verCelular" @click="verCelular = !verCelular">
          {{ verCelular ? 'Fechar a prévia' : 'Ver no celular' }}
        </button>
        <div v-if="verCelular" class="d-flex justify-center">
          <iframe ref="quadro" class="previa-celular" src="/previa/colecao" title="A coleção no celular (prévia)" />
        </div>
      </div>

      <p v-if="textoProgresso" class="txt-color-muted txt-align-center m-0" aria-live="polite">{{ textoProgresso }}</p>

      <div class="d-flex flex-wrap align-center justify-between gap-sx">
        <span class="d-flex align-center gap-sx">
          <button v-if="existente" type="button" class="btn-secundario pequeno perigo" :disabled="publicando" @click="tirar">Tirar do ar</button>
          <RouterLink v-if="existente" class="btn-secundario pequeno" :to="{ name: 'colecao', params: { slug: existente.slug } }" @click="emit('fechar')">Abrir</RouterLink>
        </span>
        <span class="d-flex align-center gap-sx">
          <button type="button" class="btn-secundario pequeno" @click="emit('fechar')">Cancelar</button>
          <button type="submit" class="btn-principal pequeno" :disabled="publicando || validos < 2" :aria-busy="publicando">
            {{ publicando ? 'Publicando…' : existente ? 'Atualizar' : 'Publicar' }}
          </button>
        </span>
      </div>
    </form>
  </ModalBase>
</template>
