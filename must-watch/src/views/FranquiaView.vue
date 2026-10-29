<script setup>
/*
 * /franquia/:id — a página de uma franquia (a coleção do TMDB: Harry Potter, Hellraiser…), no padrão
 * da página do título (assets/components/_hero-banner.scss): a cena de ponta a ponta, o nome, os
 * números (filmes, período, média das notas), o seu progresso com o próximo a ver, a sinopse e, no
 * computador, a ficha à direita. Embaixo, os filmes em ordem de lançamento, com a moldura do status.
 *
 * Chega pelo "Ver a franquia" da seção Coleção da página do filme (titulo/ColecaoTitulo.vue).
 * 1 consulta ao TMDB (a mesma da seção Coleção, em cache); o resto sai do aparelho: histórico, suas
 * notas e o índice de títulos dublados. Os números: utils/franquia.js.
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import HeroGaleria from '@/components/titulo/HeroGaleria.vue'
import CartaoFicha from '@/components/banner/CartaoFicha.vue'
import SinopseBanner from '@/components/banner/SinopseBanner.vue'
import ProgressoBanner from '@/components/banner/ProgressoBanner.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import NotaEstrela from '@/components/NotaEstrela.vue'
import { franquiaDoTmdb } from '@/services/tmdb/relacionados'
import { imagemFundo, srcsetBanner } from '@/services/tmdb/imagens'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { useUiStore } from '@/stores/ui'
import { useStatusDosTitulos } from '@/composables/useStatusDosTitulos'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { nomeDaFranquia, resumoDaFranquia, textoDoPeriodo } from '@/utils/franquia'
import { plural } from '@/utils/midia'
import { voltarOu } from '@/utils/navegacao'
import { seoFranquia } from '@/utils/seo'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const historico = useHistoricoStore()
const listas = useListasStore()
const telaLarga = useMediaQuery('(min-width: 561px)')
const compartilharNativo = useCompartilhar()

/* a coleção do TMDB */
const franquia = ref(null)
const erro = ref(false)
watch(() => route.params.id, async (id) => {
  franquia.value = null
  erro.value = false
  try {
    const dados = await franquiaDoTmdb(id)
    if (String(route.params.id) === String(id)) franquia.value = dados
  } catch {
    erro.value = true
  }
}, { immediate: true })

const nome = computed(() => nomeDaFranquia(franquia.value?.nome))
const filmes = computed(() => franquia.value?.filmes || [])

/* os números da franquia: o que você viu, suas notas e o que tem dublagem no app (tudo do aparelho) */
const dubladas = useObrasDubladas()
dubladas.carregar()
const resumo = computed(() => {
  const vistos = new Set(filmes.value.filter((f) => historico.jaAssistiu(f.chave)).map((f) => f.chave))
  const suasNotas = Object.fromEntries(historico.itens.filter((i) => i.notaUsuario).map((i) => [i.chave, i.notaUsuario]))
  return resumoDaFranquia(filmes.value, { vistos, suasNotas, dublado: (f) => dubladas.tem(f) })
})
const periodo = computed(() => textoDoPeriodo(resumo.value.periodo))

/* a ficha à direita (computador): o mesmo cartão da página do título */
const linhas = computed(() => {
  const r = resumo.value
  return [
    { rotulo: 'Filmes', valor: r.emBreve ? `${r.lancados} · ${r.emBreve} em breve` : String(r.lancados) },
    { rotulo: 'Período', valor: periodo.value },
    { rotulo: 'Média TMDB', valor: r.mediaTmdb ? `★ ${r.mediaTmdb.toFixed(1)}` : '' },
    { rotulo: 'Melhor avaliado', valor: r.melhor ? `${r.melhor.titulo} (★ ${r.melhor.nota.toFixed(1)})` : '' },
    { rotulo: 'Sua média', valor: r.suaMedia ? `★ ${r.suaMedia.toFixed(1)} em ${plural(r.avaliados, 'filme', 'filmes')}` : '' },
    { rotulo: 'Gêneros', valor: r.generos.join(', ') },
    { rotulo: 'Dublados no app', valor: r.dublados ? `${r.dublados} de ${r.total}` : '' },
  ].filter((l) => l.valor)
})

/* o progresso no banner (a mesma barra da série) e o "Próximo a ver" */
const proximoTexto = computed(() => resumo.value.proximo?.titulo || '')
function abrirProximo() {
  if (resumo.value.proximo) ui.abrirDetalhes(resumo.value.proximo)
}

/* as cenas: a da coleção primeiro, depois as dos filmes (a galeria do celular) */
const cenas = computed(() => [...new Set([franquia.value?.fundo, ...filmes.value.map((f) => f.fundo)].filter(Boolean))].slice(0, 8))
const fundo = computed(() => cenas.value[0] || null)

/*
 * os filmes embaixo, numerados na ordem de lançamento. A moldura do status só no que tem a ver com
 * você (visto, vendo, guardado): "para assistir" em todos os outros contornaria a franquia inteira.
 */
const grade = computed(() => filmes.value.map((f, i) => ({ ...f, posicao: i + 1 })))
const { statusDe } = useStatusDosTitulos(() => filmes.value)
function statusDoFilme(f) {
  const s = statusDe(f)
  if (!s || (s.id === 'para-assistir' && !listas.estaEmQueroVer(f.chave) && !listas.estaEmAlgumaLista(f.chave))) return null
  return s
}

watch([nome, resumo], () => {
  if (nome.value) seoFranquia({ nome: nome.value, filmes: resumo.value.total, periodo: periodo.value, sinopse: franquia.value?.sinopse, imagem: fundo.value })
})

const voltar = () => voltarOu(router, '/')
// "Ver os filmes" da ficha: desce até a lista
const cabecalhoFilmes = ref(null)
const irParaOsFilmes = () => cabecalhoFilmes.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
function compartilhar() {
  if (!nome.value) return
  compartilharNativo({ titulo: nome.value, texto: `A franquia ${nome.value} no Must Watch` })
}
</script>

<template>
  <div class="franquia-page">
    <BarraFlutuante
      :titulo="nome"
      titulo-fallback="Franquia"
      top="calc(var(--nav-stack-offset) + 14px)"
      margem-top="14px"
      raio="18px"
      tamanho-titulo="13px"
      transicao-top
      so-celular
      logo
      :compartilhar-desabilitado="!franquia"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <EstadoVazio v-if="erro" class="m-t-md" titulo="Não deu para carregar a franquia" texto="Volte e tente abrir de novo.">
      <button class="btn contorno radius-md smaller" type="button" @click="voltar">Voltar</button>
    </EstadoVazio>

    <div v-else-if="!franquia" class="carregando d-grid gap-default" aria-busy="true" aria-label="Carregando a franquia">
      <div class="esqueleto linha destaque radius-sx" />
      <div class="esqueleto linha radius-sx" />
      <div class="esqueleto linha radius-sx" />
    </div>

    <template v-else>
      <!-- o banner, igual ao da página do título (_hero-banner.scss): a cena de ponta a ponta no
           computador; no celular, as cenas dos filmes deslizando -->
      <section
        class="hero hero-topo hero-pagina hero-celular hero-banner hero-franquia"
        :style="fundo && !telaLarga ? { '--backdrop': `url(${imagemFundo(fundo)})` } : undefined"
      >
        <div class="hero-backdrop" :class="{ 'com-galeria': cenas.length > 1 }" aria-hidden="true"></div>
        <img
          v-if="telaLarga && fundo"
          class="hero-cena"
          :src="imagemFundo(fundo)"
          :srcset="srcsetBanner(fundo)"
          sizes="max(100vw, 107vh)"
          alt=""
          fetchpriority="high"
          aria-hidden="true"
        />
        <HeroGaleria :cenas="cenas" :titulo="nome" />
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="hero-info">
            <button v-if="telaLarga" class="banner-voltar" type="button" @click="voltar">
              <IconeApp nome="seta-esquerda" />Voltar
            </button>
            <span class="tipo-label">Franquia</span>
            <h1 class="titulo-pagina" :class="{ 'titulo-longo': nome.length > 40 }">{{ nome }}</h1>
            <div class="hero-meta">
              <span>{{ plural(resumo.total, 'filme', 'filmes') }}</span>
              <span v-if="periodo">{{ periodo }}</span>
              <NotaEstrela v-if="resumo.mediaTmdb" class="media" :title="'Média das notas do TMDB nos filmes da franquia'">{{ resumo.mediaTmdb.toFixed(1) }} de média</NotaEstrela>
            </div>
          </div>

          <div class="hero-extra">
            <!-- o seu progresso na franquia (a mesma barra da série) -->
            <ProgressoBanner
              v-if="resumo.vistos"
              :vistos="resumo.vistos"
              :total="resumo.lancados"
              :pct="resumo.pct"
              :pct-animado="resumo.pct"
              :dica="resumo.vistos >= resumo.lancados ? 'Você viu todos' : ''"
              rotulo="Seu progresso na franquia"
              unidade="filmes"
            />
            <div class="linha-acoes">
              <AcaoIcone
                v-if="resumo.proximo"
                :rotulo="resumo.vistos ? 'Próximo' : 'Começar'"
                :titulo="`${resumo.vistos ? 'Próximo a ver' : 'Comece por'}: ${proximoTexto}`"
                @click="abrirProximo"
              ><IconeApp nome="assistir" /></AcaoIcone>
              <AcaoIcone rotulo="Compartilhar" class="so-computador" @click="compartilhar">
                <IconeApp nome="compartilhar" />
              </AcaoIcone>
            </div>
            <p v-if="resumo.proximo" class="banner-agenda">
              {{ resumo.vistos ? 'Próximo a ver' : 'Comece por' }}: <b>{{ proximoTexto }}</b>
            </p>
            <SinopseBanner :texto="franquia.sinopse" />
          </div>

          <CartaoFicha v-if="telaLarga && linhas.length" class="hero-ficha" :linhas="linhas" rotulo="Ficha da franquia" rotulo-mais="Ver os filmes" @mais="irParaOsFilmes" />
        </div>
      </section>

      <main>
        <div class="conteudo">
          <!-- celular: a ficha vem aqui, antes dos filmes -->
          <CartaoFicha v-if="!telaLarga && linhas.length" class="m-b-md" :linhas="linhas" rotulo="Ficha da franquia" :com-mais="false" />
          <div ref="cabecalhoFilmes" class="d-grid gap-sx m-b-default">
            <h2 class="titulo-secao m-0">Os filmes</h2>
            <p class="sub m-0">Em ordem de lançamento{{ resumo.emBreve ? ` · ${plural(resumo.emBreve, 'ainda não estreou', 'ainda não estrearam')}` : '' }}</p>
          </div>
        </div>
        <!-- a grade já tem a largura do conteúdo (a mesma do Perfil e das listas) -->
        <GradeMidias :midias="grade" :status-de="statusDoFilme" mostrar-posicao com-ocultos :min-colunas="4" />
      </main>
    </template>
  </div>
</template>

<style scoped>
.franquia-page { min-height: 100vh; padding-bottom: 32px; }
.conteudo { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin: 0 auto; }
.carregando { width: min(1040px, calc(100% - 32px)); margin: 120px auto; }
.carregando .linha { height: 18px; }
.carregando .destaque { height: 42px; width: 60%; }

/* o fundo desfocado (só celular, atrás da galeria) e o véu: os mesmos da página do título */
.hero-backdrop,
.hero-overlay { position: absolute; inset: 0; z-index: -2; }
.hero-backdrop {
  background-image: var(--backdrop);
  background-size: cover;
  background-position: center 26%;
  filter: blur(1px) saturate(0.86);
  transform: scale(1.035);
  opacity: 0.48;
}
/* computador: a ficha à direita, como na página do título */
@media (min-width: 561px) {
  section.hero.hero-banner.hero-franquia .hero-inner { grid-template-columns: minmax(0, 1fr) 320px; column-gap: 48px; }
}
.hero-franquia .hero-info,
.hero-franquia .hero-extra { grid-column: 1; }
.hero-ficha { grid-column: 2; grid-row: 1 / span 2; align-self: end; }
.hero-info { max-width: 720px; padding-bottom: 4px; align-self: end; }
.hero-extra { max-width: 640px; align-self: start; }
.tipo-label {
  display: inline-flex; padding: 4px 8px; border-radius: 999px;
  color: var(--teal); border: 1px solid rgba(var(--teal-rgb), 0.36); background: rgba(var(--ink-rgb), 0.34);
  font-size: 11px; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase;
}
h1 { font-family: var(--display); font-size: clamp(2rem, 5vw, 4.2rem); line-height: 0.98; margin: 16px 0 8px; }
.hero-meta {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px;
  color: rgba(var(--cream-rgb), 0.78); font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase;
}
.media { color: var(--gold); font-weight: 800; letter-spacing: 0; text-transform: none; }
.banner-agenda b { color: var(--cream); }
@media (max-width: 560px) {
  .linha-acoes .so-computador { display: none; } /* no celular o Compartilhar está na barra do topo */
}

.sub { color: var(--muted); font-size: 12px; }
</style>
