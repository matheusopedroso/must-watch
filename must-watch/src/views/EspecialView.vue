<script setup>
/*
 * /especial/:slug — uma página especial montada no Admin → Especiais (utils/especiais.js): o banner,
 * o texto de abertura, a contagem regressiva, a chamada do bolão e as seções (títulos automáticos
 * ou escolhidos à mão, e dubladores em destaque). Aberta a todos, com link para divulgar.
 * O corpo da página é components/especial/PaginaEspecial.vue (o mesmo da prévia do Admin); aqui,
 * a leitura, o SEO, o voltar e o compartilhar.
 * Agendada e antes da hora, a página não abre (firestore.rules): no lugar do "não encontrado", o
 * "Em breve" com a contagem (EmBreveEspecial.vue), pelo índice do tema que o app já lê. Na hora,
 * carrega a página; se ela ainda não abrir (o relógio do aparelho adiantado), tenta de novo, até 3
 * vezes a cada 5 s, mostrando o carregando — sem cair no "não encontrada".
 * Custo: 1 leitura (especiais/{slug}, guardada 30 min no aparelho) + o TMDB das seções automáticas.
 * Sem a página, o índice do tema (o do aparelho; se nele não houver o "Em breve", 1 leitura nova).
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import EstadoVazio from '@/components/EstadoVazio.vue'
import PaginaEspecial from '@/components/especial/PaginaEspecial.vue'
import EmBreveEspecial from '@/components/especial/EmBreveEspecial.vue'
import { carregarEspecial } from '@/repositorios/especiais'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { acabouDeAbrir, emBreveDoEspecial, estaNoAr, fundoDoEspecial } from '@/utils/especiais'
import { useTemaStore } from '@/stores/tema'
import { definirSeo, seoNaoEncontrado } from '@/utils/seo'
import { imagemCompleta } from '@/utils/textosSeo'

const route = useRoute()
const router = useRouter()
const compartilhar = useCompartilhar()

const tema = useTemaStore()
const especial = ref(null)
const emBreve = ref(null)
const erro = ref(null)

const MAX_TENTATIVAS = 3
let novaTentativa = 0
onBeforeUnmount(() => window.clearTimeout(novaTentativa))

async function abrir(slug, { forcar = false, tentativa = 0 } = {}) {
  window.clearTimeout(novaTentativa)
  especial.value = null
  emBreve.value = null
  erro.value = null
  try {
    const dados = await carregarEspecial(String(slug || ''), { forcar })
    if (route.params.slug !== slug) return
    if (dados?.titulo) {
      especial.value = dados
      seo(dados)
      return
    }
    // agendada? o "Em breve" do índice do aparelho
    await tema.carregar()
    if (route.params.slug !== slug) return
    let breve = emBreveDoEspecial(tema.ajuste, slug)
    if (!breve && acabouDeAbrir(tema.ajuste, slug) && tentativa < MAX_TENTATIVAS) {
      novaTentativa = window.setTimeout(() => abrir(slug, { forcar: true, tentativa: tentativa + 1 }), 5000)
      return // fica no carregando
    }
    // sem ele no índice do aparelho: o índice novo (o admin pode ter agendado agora)
    if (!breve) {
      await tema.carregar({ forcar: true })
      if (route.params.slug !== slug) return
      breve = emBreveDoEspecial(tema.ajuste, slug)
    }
    if (breve) {
      emBreve.value = breve
      definirSeo({ titulo: `${breve.titulo} (em breve) | Must Watch`, descricao: breve.subtitulo || `${breve.titulo}: em breve no Must Watch.`, imagem: imagemCompleta(breve.fundo, 'w1280'), robots: 'noindex,follow' })
    } else {
      erro.value = { titulo: 'Página não encontrada', texto: 'Ela pode ter saído do ar.' }
      seoNaoEncontrado('Página especial não encontrada')
    }
  } catch {
    erro.value = { titulo: 'Não deu para carregar a página', texto: 'Confira a internet e tente de novo.' }
  }
}
watch(() => route.params.slug, (slug) => abrir(slug), { immediate: true })

function seo(e) {
  definirSeo({
    titulo: `${e.titulo} | Must Watch`,
    descricao: e.subtitulo || e.texto || `${e.titulo}: a seleção especial do Must Watch, com a dublagem brasileira no centro.`,
    imagem: imagemCompleta(fundoDoEspecial(e), 'w1280'),
    robots: estaNoAr(e) ? 'index,follow' : 'noindex,nofollow',
  })
}

function voltar() {
  if (window.history.length > 1) router.back()
  else router.push('/')
}
const partilhar = () => compartilhar({ titulo: especial.value?.titulo, texto: especial.value?.subtitulo || '' })
</script>

<template>
  <EstadoVazio v-if="erro" class="m-t-md" :titulo="erro.titulo" :texto="erro.texto">
    <button class="btn contorno radius-md smaller" type="button" @click="voltar">Voltar</button>
  </EstadoVazio>

  <div v-else-if="!especial && !emBreve" class="largura-conteudo d-grid gap-default m-t-md" aria-busy="true" aria-label="Carregando a página">
    <div class="esqueleto linha destaque radius-sx" />
    <div class="esqueleto linha radius-sx" />
    <div class="esqueleto linha radius-sx" />
  </div>

  <EmBreveEspecial v-else-if="emBreve" :pagina="emBreve" @voltar="voltar" @chegou="abrir(emBreve.slug, { forcar: true })" />

  <PaginaEspecial v-else-if="especial" :especial="especial" @voltar="voltar" @compartilhar="partilhar" />
</template>
