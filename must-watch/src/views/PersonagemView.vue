<script setup>
/*
 * A página do personagem (/personagem/:tipo/:id/:slug): o rosto (a foto da ficha da wiki, ou a do
 * ator original), a obra, o ator original e as vozes brasileiras — a ligação personagem ↔ dublador ↔
 * ator num lugar só. Embaixo, os outros personagens do mesmo ator original (anime: a seiyū da Nami
 * também faz o Gonbe) e o mesmo personagem em outras obras.
 *
 * Custo: o elenco vem do TMDB (o mesmo pedido da página do título, em cache); a dublagem, do store
 * (1 leitura, ou nenhuma se o título já foi aberto); "Em outras obras", da parte do índice da busca
 * por personagem (1 leitura, guardada na sessão). As regras: utils/personagensDaObra.js.
 */
import '@/assets/paginas/pessoaPagina.scss' // o banner e a ficha das páginas de pessoa (fora do CSS da primeira abertura)
import { computed, ref, watch, watchEffect } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { detalhes } from '@/services/tmdb/detalhes'
import { imagem } from '@/services/tmdb/imagens'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { useColunasGrade } from '@/composables/useColunasGrade'
import { personagensDaObra, outrosDosAtores, rotaPersonagem, limparPersonagem } from '@/utils/personagensDaObra'
import { vozOriginalDoAtor } from '@/utils/vozOriginal'
import { melhorRosto } from '@/utils/rostoDoPersonagem'
import { normalizarNome } from '@/utils/personagens'
import { nomesDosEstudios } from '@/utils/estudiosDublagem'
import { versoesParaExibir } from '@/utils/fichaDublagem'
import { rotuloTemporadas } from '@/utils/temporadas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { rotaPessoa } from '@/utils/rotasPessoa'
import { chaveDe, plural } from '@/utils/midia'
import { voltarOu } from '@/utils/navegacao'
import { seoPersonagem } from '@/utils/seo'
import { fotoOk } from '@/utils/fotosQuebradas'
import IconeApp from '@/components/IconeApp.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import AvatarVoz from '@/components/AvatarVoz.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import CabecalhoPainel from '@/components/CabecalhoPainel.vue'
import ErroCarregar from '@/components/ErroCarregar.vue'
import RetratoVoz from '@/components/pessoa/RetratoVoz.vue'
import { useEpocasDosEstudios } from '@/composables/useEpocasDosEstudios'

const route = useRoute()
const router = useRouter()
const dublagens = useDublagensStore()
const pessoas = usePessoasStore()
const compartilharLink = useCompartilhar()
// as mesmas colunas das grades da página do estúdio
const { estilo: colunas } = useColunasGrade({ densidadeFixa: () => 'padrao' })

const tipo = computed(() => String(route.params.tipo || ''))
const id = computed(() => String(route.params.id || ''))
const slug = computed(() => String(route.params.slug || ''))
const chave = computed(() => chaveDe(tipo.value, id.value))

const rotaObra = computed(() => ({ name: 'detalhes', params: { tipo: tipo.value, id: id.value }, query: { aba: 'elenco' } }))
const midia = ref(null)
const carregando = ref(true)
const erro = ref(null) // 'falha'

async function carregar() {
  carregando.value = true
  erro.value = null
  try {
    const [m] = await Promise.all([detalhes(tipo.value, id.value, { comNotas: false }), dublagens.carregar(chave.value)])
    midia.value = m
  } catch {
    erro.value = 'falha'
  } finally {
    carregando.value = false
  }
}
watch(chave, carregar, { immediate: true })

// + os "só o personagem" (sem ator: utils/pessoaLocal.js): a página do Tokomon existe mesmo sem ator no TMDB
const elenco = computed(() => {
  const doTmdb = [...(midia.value?.elenco || []), ...(midia.value?.elencoSecundario || [])]
  return [...doTmdb, ...dublagens.atoresLocais(chave.value, doTmdb.map((p) => p.id)).filter((a) => a.soPersonagem)]
})
// os atores de verdade do personagem (o "só o personagem" não tem)
const atoresOriginais = computed(() => (personagem.value?.atores || []).filter((a) => a.nome && !String(a.id).startsWith('mw-')))
// sem dublagem cadastrada, em obra brasileira o papel de voz tem a própria pessoa como a voz
// (Quindim no Sítio: a voz original, utils/vozOriginal.js)
const vozesDoAtor = (a) => {
  const cadastradas = dublagens.dubladoresDe(chave.value, a.id) || []
  return cadastradas.length ? cadastradas : vozOriginalDoAtor(a, midia.value)
}
const personagens = computed(() => personagensDaObra(
  elenco.value,
  vozesDoAtor,
  (a) => dublagens.personagemDe(chave.value, a.id),
))
// pelo nome do endereço; sem o igual (link antigo, nome que mudou na ficha), o que começa igual
const personagem = computed(() => personagens.value.find((p) => p.slug === slug.value)
  || personagens.value.find((p) => p.slug.startsWith(slug.value) || slug.value.startsWith(p.slug))
  || null)
// o personagem não está mais na dublagem: a obra, na aba Elenco (melhor que uma página de erro)
watch([carregando, personagem], ([c, p]) => { if (!c && !erro.value && midia.value && !p) router.replace(rotaObra.value) })

// o rosto: a melhor imagem do personagem entre as obras dos dubladores já abertos na sessão (a escolhida
// à mão ganha da wiki; filme que não lançou fica por último: utils/rostoDoPersonagem.js, sem leitura a mais);
// sem nenhuma, o pôster da obra (o rosto do ator original confundia em animação). O mesmo dos cards do dublador.
const imagemDoPersonagem = computed(() => {
  const p = personagem.value
  if (!p) return null
  const obrasDasVozes = p.dubladores.flatMap((d) => dublagens.obrasEmCache(idDaPessoa(d)) || [])
  return melhorRosto(p.nome, { imagem: p.imagem, ano: midia.value?.ano }, p.atores.map((a) => a.id), obrasDasVozes)
})
const rosto = computed(() => imagemDoPersonagem.value || midia.value?.poster || personagem.value?.atores[0]?.foto || '')
const epocas = useEpocasDosEstudios(() => dublagens.fichaDe(chave.value)?.versoes)
const versoes = computed(() => versoesParaExibir(dublagens.fichaDe(chave.value)?.versoes || [], [], { epocas: epocas.value }))

const fotoDe = (d) => pessoas.fotoFinal(idDaPessoa(d), d.foto) || ''
const resumoDaVoz = (d) => (d.original ? 'Voz original' : [rotuloTemporadas(d.temporadas), ...nomesDosEstudios(d, versoes.value)].filter(Boolean).join(' · '))
// só a voz original (obra brasileira, sem dublagem): os rótulos falam dela, não de "vozes no Brasil"
const soOriginal = computed(() => Boolean(personagem.value?.dubladores.length) && personagem.value.dubladores.every((d) => d.original))
watch(() => personagem.value?.dubladores, (lista) => {
  const ids = (lista || []).map(idDaPessoa).filter(Boolean)
  if (ids.length) pessoas.carregarVarios(ids)
}, { immediate: true })

const outros = computed(() => outrosDosAtores(personagens.value, personagem.value))
const nomesDosAtores = computed(() => atoresOriginais.value.map((a) => a.nome))

/* o mesmo personagem em outras obras: o índice da busca por personagem (o nome igual, outra obra) */
const emOutras = ref([])
watch(() => personagem.value?.nome, async (nome) => {
  emOutras.value = []
  if (!nome) return
  try {
    const { buscarPersonagens } = await import('@/repositorios/indices')
    const alvo = normalizarNome(nome)
    const achados = await buscarPersonagens(nome)
    emOutras.value = achados.filter((p) => normalizarNome(p.personagem) === alvo && p.obra?.chave !== chave.value)
  } catch {
    // sem o índice: a seção só não aparece
  }
}, { immediate: true })

const abrirVoz = (d) => { const r = rotaPessoa(idDaPessoa(d)); if (r) router.push(r) }
const abrirPersonagem = (obra, nome) => { const r = rotaPersonagem(obra, nome); if (r) router.push(r) }
const voltar = () => voltarOu(router, rotaObra.value)
const compartilhar = () => compartilharLink({
  titulo: `${personagem.value?.nome} em ${midia.value?.titulo}`,
  texto: `Quem dubla ${personagem.value?.nome} em ${midia.value?.titulo}`,
})

watchEffect(() => {
  if (!personagem.value || !midia.value) return
  seoPersonagem({
    nome: personagem.value.nome,
    obra: midia.value.titulo,
    vozes: personagem.value.dubladores.map((d) => d.nome),
    imagem: imagemDoPersonagem.value || '',
  })
})
</script>

<template>
  <div class="detalhes-page ator-page personagem-page">
    <BarraFlutuante :titulo="personagem?.nome" titulo-fallback="Personagem" so-celular :compartilhar-desabilitado="!personagem" @voltar="voltar" @compartilhar="compartilhar" />

    <ErroCarregar v-if="erro" class="detalhe-erro" :tipo="erro" o-que="o personagem" @tentar="carregar" @voltar="voltar" />

    <div v-else-if="carregando && !personagem" class="carregando-pagina d-grid p-xl" aria-busy="true"><span class="giro" /></div>

    <template v-else-if="personagem">
      <!-- o banner no padrão da página da pessoa (paginas/_pessoa.scss → .hero-pessoa) -->
      <section class="hero hero-topo hero-pessoa">
        <img class="hero-arte" src="/banners/pessoa.webp" alt="" aria-hidden="true" fetchpriority="high" />
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="poster-wrap">
            <div class="poster">
              <img v-if="fotoOk(rosto)" :src="imagem(rosto, 'g')" :alt="personagem.nome" referrerpolicy="no-referrer" />
              <AvatarVoz v-else :nome="personagem.nome" />
            </div>
          </div>

          <div class="hero-info">
            <button class="banner-voltar so-computador-largo" type="button" @click="voltar">
              <IconeApp nome="seta-esquerda" />Voltar
            </button>
            <div class="etiquetas">
              <span class="tipo-label">Personagem</span>
            </div>

            <h1 class="titulo-pagina" :class="{ 'titulo-longo': personagem.nome.length > 40 }">{{ personagem.nome }}</h1>
            <p v-if="personagem.original" class="txt-color-muted m-0 m-b-default">No original: {{ personagem.original }}</p>

            <!-- a ligação num relance: a obra, quem faz no original e quantas vozes no Brasil -->
            <dl class="dados-pessoa d-flex flex-wrap m-0 p-default radius-sx w-fit-content overflow-hidden">
              <div class="d-grid gap-sx">
                <dt>{{ tipo === 'serie' ? 'Série' : 'Filme' }}</dt>
                <dd class="m-0"><RouterLink class="link-dado" :to="rotaObra">{{ midia.titulo }}</RouterLink><template v-if="midia.ano"> ({{ midia.ano }})</template></dd>
              </div>
              <div v-if="atoresOriginais.length" class="d-grid gap-sx">
                <dt>{{ atoresOriginais.length > 1 ? 'Atores originais' : 'Ator original' }}</dt>
                <dd class="m-0">
                  <template v-for="(a, i) in atoresOriginais" :key="a.id">
                    <template v-if="i">, </template>
                    <RouterLink class="link-dado" :to="rotaPessoa(a.id)">{{ a.nome }}</RouterLink>
                  </template>
                </dd>
              </div>
              <div class="d-grid gap-sx">
                <dt>{{ soOriginal ? 'Voz' : 'No Brasil' }}</dt>
                <dd class="m-0">{{ soOriginal ? 'Original brasileira' : plural(personagem.dubladores.length, 'voz', 'vozes') }}</dd>
              </div>
            </dl>

            <div class="hero-actions linha-acoes so-icones">
              <AcaoIcone class="so-computador" rotulo="Compartilhar" @click="compartilhar"><IconeApp nome="compartilhar" /></AcaoIcone>
            </div>
          </div>
        </div>
      </section>

      <div class="conteudo d-grid gap-lg">
        <!-- as vozes brasileiras: tocar abre a página do dublador -->
        <section class="painel filmografia-painel">
          <CabecalhoPainel :rotulo="soOriginal ? 'Voz original' : 'Vozes no Brasil'" :total="personagem.dubladores.length" singular="voz" plural="vozes" />
          <div class="grade-colunas" :style="colunas">
            <RetratoVoz
              v-for="d in personagem.dubladores"
              :key="idDaPessoa(d) || d.nome"
              :nome="d.nome"
              :foto="fotoDe(d)"
              :selo="''"
              :resumo="resumoDaVoz(d)"
              :title="`Ver a página de ${d.nome}`"
              @click="abrirVoz(d)"
            />
          </div>
        </section>

        <!-- o mesmo ator original em outros personagens desta obra -->
        <section v-if="outros.length" class="painel filmografia-painel">
          <CabecalhoPainel :rotulo="`Outros personagens de ${nomesDosAtores.join(' e ')}`" :total="outros.length" singular="personagem" plural="personagens" />
          <div class="grade-colunas" :style="colunas">
            <RetratoVoz
              v-for="p in outros"
              :key="p.slug"
              :nome="p.nome"
              :foto="p.imagem || ''"
              :selo="''"
              :resumo="`voz de ${p.dubladores.map((d) => d.nome).join(', ')}`"
              :title="`Ver ${p.nome}`"
              @click="abrirPersonagem(midia, p.nome)"
            />
          </div>
        </section>

        <!-- o mesmo personagem em outras obras (pelo índice da busca por personagem) -->
        <section v-if="emOutras.length" class="painel filmografia-painel">
          <CabecalhoPainel :rotulo="`${personagem.nome} em outras obras`" :total="emOutras.length" singular="obra" plural="obras" />
          <div class="grade-colunas" :style="colunas">
            <RetratoVoz
              v-for="p in emOutras"
              :key="p.chave"
              formato="poster"
              :nome="p.obra.titulo"
              :foto="p.obra.poster || ''"
              :selo="p.obra.ano ? String(p.obra.ano) : ''"
              :resumo="`voz de ${p.vozes.map((v) => v.nome).join(', ')}`"
              :title="`${limparPersonagem(p.personagem)} em ${p.obra.titulo}`"
              @click="abrirPersonagem(p.obra, p.personagem)"
            />
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.carregando-pagina { place-items: center; min-height: 60vh; }
/* o rosto do personagem (quase sempre quadrado, da ficha da wiki) cobre o quadro em pé, puxado para cima */
.personagem-page .hero .poster { display: grid; place-items: center; overflow: hidden; }
.personagem-page .hero .poster img { width: 100%; height: 100%; object-fit: cover; object-position: center top; }
.link-dado { color: inherit; text-decoration: underline; text-underline-offset: 3px; text-decoration-color: rgba(var(--cream-rgb), 0.3); }
.link-dado:hover { color: var(--gold); text-decoration-color: currentColor; }
</style>
