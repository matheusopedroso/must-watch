<script setup>
/*
 * "Dubladores desta obra" na aba Detalhes do título: trilho com as vozes principais
 * (foto, nome, quem dubla e o estúdio). Cabeçalho com estúdio(s) e total de vozes,
 * e "Ver todos" leva à aba Elenco. Sem leitura extra: usa a dublagem já carregada.
 * Enquanto a dublagem chega, se o título está no índice das obras dubladas (useObrasDubladas: no
 * máximo 1 leitura por aparelho por dia), a seção já aparece em esqueleto, do mesmo tamanho: o
 * que vem embaixo não é empurrado quando as vozes chegam.
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import AvatarVoz from '@/components/AvatarVoz.vue'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import { useRoute, useRouter } from 'vue-router'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { imagem } from '@/services/tmdb/imagens'
import { fotoOk, aoFalharFoto } from '@/utils/fotosQuebradas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { nomesDosEstudios } from '@/utils/estudiosDublagem'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import TagPessoa from '@/components/TagPessoa.vue'
import BotaoOuvirVoz from '@/components/BotaoOuvirVoz.vue'
import { primeiroAudio } from '@/utils/amostrasVoz'
import { rotaEstudio } from '@/utils/rotasPessoa'
import { slugEstudio } from '@/utils/nomeEstudio'
import { MAX_VERSOES, estudiosFormatados, juntarFichas, nomeDoEstudio, pessoasFormatadas, rotuloVersao, versaoParaEdicao, versoesParaExibir } from '@/utils/fichaDublagem'
import { elencoDaVersao } from '@/utils/versoesDublagem'
import { useJaAbriu } from '@/composables/useJaAbriu'
import { cartoesPorDublador, comFotoPrimeiro, ordenarPeloDestaque, principaisSemFoto, vozDe, dicaDoCartao } from '@/utils/vozesDaObra'
import { nomeParaExibir } from '@/services/nomesLatinos'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import { useEpocasDosEstudios } from '@/composables/useEpocasDosEstudios'

// "Comparar dublagens": só baixa ao abrir (utils/compararDublagens.js)
const ModalComparacaoDublagens = defineAsyncComponent(() => import('@/components/titulo/ModalComparacaoDublagens.vue'))
// "Ordenar" (só o admin): só baixa ao abrir
const OrdenarDubladores = defineAsyncComponent(() => import('@/components/titulo/OrdenarDubladores.vue'))
// o aviso "Elenco principal sem foto" (só o admin): só baixa quando aparece
const AlertaFotosDubladores = defineAsyncComponent(() => import('@/components/titulo/AlertaFotosDubladores.vue'))

const props = defineProps({
  chave: { type: String, default: '' },
  elenco: { type: Array, default: () => [] }, // em ordem de importância
  midia: { type: Object, default: null },      // para achar a página na wiki ("Puxar da wiki")
  ficha: { type: Object, default: null },      // ficha da dublagem: { versoes: [{ estudio, ano, direcao, traducao, midia }] }
})
const emit = defineEmits(['ver-todos'])

const router = useRouter()
const route = useRoute()
const dublagens = useDublagensStore()
const pessoas = usePessoasStore()
const MAX = 12
const conta = useContaStore()
const ui = useUiStore()
// admin ou editor editam a ficha (o editor pela função do servidor: stores/dublagens.js)
const podeEditar = computed(() => Boolean(conta.usuario?.admin || conta.usuario?.editor))

// os personagens com quem os dubla (ordem do elenco): a comparação e a ficha usam por personagem
// o personagem com o nome da dublagem brasileira, quando a ficha tem (utils/personagemDublado.js)
const grupos = computed(() => props.elenco
  .map((ator) => ({ ator: dublagens.comPersonagemDublado(props.chave, ator), dubladores: dublagens.dubladoresDe(props.chave, ator?.id) }))
  .filter((g) => g.dubladores.length))
// o trilho: um cartão por PESSOA, com todos os personagens dela (utils/vozesDaObra.js); a voz
// principal de cada personagem primeiro; quem tem foto (a salva no app ou a do TMDB) antes de quem
// só teria as iniciais; e, por cima de tudo, a ordem que o admin escolheu ("Ordenar")
const automaticos = computed(() => cartoesPorDublador(grupos.value, idDaPessoa))
// declaradas ANTES dos computeds: estadoFoto (abaixo) usa fotoDe, e o watch com immediate (comparar)
// calcula os cartões ainda no setup — com fotoDe declarada depois, dava "Cannot access before
// initialization" e o trilho sumia ao voltar para a aba com a dublagem já em cache
const fotoDe = (d) => pessoas.fotoFinal(idDaPessoa(d), d.foto)
// a amostra de voz em áudio (o "ouvir" sobre a foto): vem no complemento que o trilho já carrega
const amostraDe = (d) => primeiroAudio(pessoas.complementoDe(idDaPessoa(d))?.amostras)
// "sem foto" só quando é certo (o cadastro já chegou): enquanto espera, conta como com foto, e o
// cartão não pula de lugar para voltar depois
const semFoto = (c) => estadoFoto(c.dublador) === 'sem-foto'
const cartoes = computed(() => ordenarPeloDestaque(comFotoPrimeiro(automaticos.value, (c) => !semFoto(c)), dublagens.destaqueDe(props.chave)))
const vozes = computed(() => cartoes.value.map((c) => c.dublador))
const estudios = computed(() => [...new Set(vozes.value.flatMap((d) => nomesDosEstudios(d, props.ficha?.versoes || [])))])
const resumo = computed(() => {
  const partes = []
  if (estudios.value.length === 1) partes.push(estudios.value[0])
  else if (estudios.value.length > 1) partes.push(`${estudios.value.length} estúdios`)
  partes.push(`${vozes.value.length} ${vozes.value.length === 1 ? 'voz' : 'vozes'}`)
  return partes.join(' · ')
})
const visiveis = computed(() => cartoes.value.slice(0, MAX))

/* "Ordenar" (admin): escolhe quem aparece primeiro; 1 gravação no documento da dublagem */
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
const ordenando = ref(false)
const montarOrdenar = useJaAbriu(ordenando)
const salvandoOrdem = ref(false)
const itensParaOrdenar = computed(() => cartoes.value.map((c) => ({ id: c.id, nome: c.dublador.nome, foto: fotoDe(c.dublador), papel: vozDe(c.personagens) })))
async function salvarOrdem(ids) {
  if (salvandoOrdem.value) return
  salvandoOrdem.value = true
  try {
    const ok = await dublagens.salvarDestaque(props.chave, ids)
    ui.avisar(ok ? (ids.length ? 'Ordem dos dubladores salva ✓' : 'Voltou para a ordem automática ✓') : 'Não foi possível salvar agora')
    if (ok) ordenando.value = false
  } catch (erro) {
    ui.avisar(`Não foi possível salvar agora (${erro?.message || erro})`)
  } finally {
    salvandoOrdem.value = false
  }
}

/*
 * Esqueleto: já se sabe que a obra tem voz e falta algo para montar os cartões (a dublagem ou o
 * elenco completo). Quem sabe: o índice das obras dubladas OU a própria dublagem da obra — na
 * primeira abertura do dia, a dublagem às vezes chega antes do índice, e a seção aparecia de
 * repente quando o elenco completava, sem esqueleto antes.
 */
const obrasDubladas = useObrasDubladas()
obrasDubladas.carregar()
const esperando = computed(() => !vozes.value.length
  && (obrasDubladas.tem(props.midia) || dublagens.temDublagem(props.chave))
  && (!(props.chave in (dublagens.dados || {})) || !props.midia?.completo))
/*
 * Ficha da dublagem: uma versão por estúdio/dublagem, cada uma com ano, direção,
 * tradução e mídia. Leitura num modal com uma aba por versão; o admin edita no mesmo formato.
 */
// para exibir: versões sem estúdio herdam o único estúdio da obra ("Delart - 1ª Dublagem")
// "Tecnisom (hoje Delart) · 1971–1984": o período do nome da época quando a versão não tem o ano
const epocas = useEpocasDosEstudios(() => props.ficha?.versoes)
const versoes = computed(() => versoesParaExibir(props.ficha?.versoes || [], estudios.value, { epocas: epocas.value }))
const temFicha = computed(() => versoes.value.length > 0)
/*
 * Com mais de uma dublagem, a aba de cada versão mostra quem dubla nela: o dublador aponta para
 * a(s) versão(ões) dele; os salvos antes disso caem na versão do estúdio (utils/versoesDublagem.js)
 */
const elencoDaAba = computed(() => (versoes.value.length > 1 && versoes.value[abaFicha.value]
  ? elencoDaVersao(grupos.value, versoes.value, versoes.value[abaFicha.value].id)
  : []))
const vendoFicha = ref(false)
const abaFicha = ref(0)
/* 2+ dublagens: a voz de cada personagem em cada uma, lado a lado */
const comparando = ref(false)
const montarComparacao = useJaAbriu(comparando)
// vindo da página Redublagens (?comparar=1): abre a comparação assim que a ficha chega, e tira o pedido da URL
watch(() => [route.query.comparar, versoes.value.length], ([pedido, total]) => {
  if (!pedido || total < 2) return
  comparando.value = true
  const { comparar, ...query } = route.query
  router.replace({ query })
}, { immediate: true })
const CAMPOS_FICHA = [
  ['estudio', 'Estúdio'], ['ano', 'Ano'], ['direcao', 'Direção de dublagem'], ['traducao', 'Tradução'], ['midia', 'Mídia'],
]
// estúdio, direção e tradução: pílulas que levam à página (TagPessoa) — o estúdio pelo slug, a
// pessoa pelo nome ("MGE Studios - 1ª-5ª": o trecho depois do " - " vai apagado na pílula);
// ano e mídia: como vieram, um item por linha
const pilulaEstudio = (texto) => {
  const [nome, ...resto] = texto.split(' - ')
  return { nome, extra: resto.join(' - '), to: rotaEstudio(slugEstudio(nome)) }
}
const camposDaVersao = (v) => CAMPOS_FICHA
  .filter(([c]) => v[c])
  .map(([c, rotulo]) => {
    if (c === 'estudio') return { rotulo, partes: estudiosFormatados(v[c]).map(pilulaEstudio), pilulas: true }
    if (c === 'direcao' || c === 'traducao') return { rotulo, partes: pessoasFormatadas(v[c]).map((nome) => ({ nome })), pilulas: true }
    return { rotulo, partes: String(v[c]).split(/\s+\/\s+/).filter(Boolean) }
  })
  .filter((campo) => campo.partes.length)
function verFicha() {
  abaFicha.value = 0
  vendoFicha.value = true
}

const editandoFicha = ref(false)
const salvandoFicha = ref(false)
const formVersoes = ref([])
const abaEdicao = ref(0)
const versaoVazia = () => ({ estudio: '', ano: '', direcao: '', traducao: '', midia: '', creditado: '' })
function abrirFicha() {
  vendoFicha.value = false
  const atuais = versoes.value.length ? versoes.value : [{ ...versaoVazia(), estudio: estudios.value.length === 1 ? estudios.value[0] : '' }]
  // no editor: estúdio "Gigavoxx - 1ª" e pessoas separadas por vírgula (sem as anotações da wiki)
  formVersoes.value = atuais.map((v) => ({ ...versaoVazia(), ...versaoParaEdicao(v) }))
  abaEdicao.value = 0
  avisoWiki.value = ''
  editandoFicha.value = true
}
function adicionarVersao() {
  if (formVersoes.value.length >= MAX_VERSOES) return
  // nova dublagem já com o estúdio da obra, quando há um só
  formVersoes.value = [...formVersoes.value, { ...versaoVazia(), estudio: estudios.value.length === 1 ? estudios.value[0] : '' }]
  abaEdicao.value = formVersoes.value.length - 1
}
function removerVersao(i) {
  formVersoes.value = formVersoes.value.filter((_, j) => j !== i)
  abaEdicao.value = Math.max(0, Math.min(abaEdicao.value, formVersoes.value.length - 1))
}
/* "Puxar da wiki": preenche as abas com a ficha da página da obra (revisar e salvar) */
const puxando = ref(false)
const avisoWiki = ref('')
async function puxarDaWiki() {
  if (puxando.value) return
  puxando.value = true
  avisoWiki.value = ''
  try {
    const { buscarFichaNaWiki } = await import('@/services/importarDublagem')
    const r = await buscarFichaNaWiki(props.midia, dublagens.fonteDe(props.chave), (atorId) => dublagens.dubladoresDe(props.chave, atorId))
    if (!r) avisoWiki.value = 'Não achei a página desta obra na wiki.'
    else if (!r.versoes.length) avisoWiki.value = `A página “${r.pagina?.titulo}” não tem ficha de dublagem no quadro.`
    else {
      // soma ao que está no formulário: a versão cadastrada à mão (outro estúdio) não some, e o que
      // já está escrito prevalece; a wiki completa os campos vazios
      const { ficha, mapa } = juntarFichas({ versoes: formVersoes.value }, { versoes: r.versoes })
      const novas = Object.values(mapa).filter((id) => !formVersoes.value.some((v) => v.id === id)).length
      formVersoes.value = ficha.versoes.map((v) => ({ ...versaoVazia(), ...versaoParaEdicao(v) }))
      abaEdicao.value = 0
      avisoWiki.value = `${r.versoes.length} ${r.versoes.length === 1 ? 'dublagem lida' : 'dublagens lidas'} de “${r.pagina?.titulo}”${novas ? ` · ${novas} ${novas === 1 ? 'versão nova' : 'versões novas'}` : ''}. Revise e salve.`
    }
  } catch (e) {
    avisoWiki.value = `Não foi possível consultar a wiki agora (${e?.message || e}).`
  } finally {
    puxando.value = false
  }
}

async function salvarFicha() {
  if (salvandoFicha.value) return
  salvandoFicha.value = true
  try {
    const r = await dublagens.salvarFicha(props.chave, { versoes: formVersoes.value }, props.midia || {})
    const ok = r === true || Boolean(r?.ok)
    ui.avisar(r?.aviso || (ok ? 'Ficha da dublagem salva ✓' : 'Não foi possível salvar agora'))
    if (ok) editandoFicha.value = false
  } finally {
    salvandoFicha.value = false
  }
}

/* 'foto' (tem e vale), 'sem-foto' (certo que não tem, ou quebrou: as iniciais), 'esperando' (o cadastro do app ainda não chegou) */
function estadoFoto(d) {
  const foto = fotoDe(d)
  if (foto) return fotoOk(foto) ? 'foto' : 'sem-foto'
  return pessoas.resolvido(idDaPessoa(d)) ? 'sem-foto' : 'esperando'
}
// com as versões: quem está na 2ª e na 3ª dublagem conta os dois estúdios
const estudiosDe = (d) => nomesDosEstudios(d, props.ficha?.versoes || [])
// o cadastro de todos (não só dos visíveis): quem tem foto salva no app sobe para o trilho.
// Um lote só (carregarVarios: 1 consulta a cada 30), e só os que ainda não estão no aparelho
const idsDasVozes = computed(() => automaticos.value.map((c) => idDaPessoa(c.dublador)).filter(Boolean).join('|'))
watch(idsDasVozes, (ids) => { if (ids) pessoas.carregarVarios(ids.split('|')) }, { immediate: true })
/* admin: o elenco principal sem foto (o aviso acima do trilho, com o modal para puxar a foto) */
const semFotoNoElenco = computed(() => (ehAdmin.value
  ? principaisSemFoto(automaticos.value, semFoto, MAX).map((c) => ({ id: idDaPessoa(c.dublador), nome: c.dublador.nome, foto: c.dublador.foto || '', papel: vozDe(c.personagens) })).filter((p) => p.id)
  : []))

function abrir(d) {
  const id = idDaPessoa(d)
  if (id) router.push({ name: 'ator', params: { id } })
}
</script>

<template>
  <section v-if="vozes.length" class="destaque">
    <div class="cabecalho">
      <div>
        <h2 class="titulo">Dubladores desta obra</h2>
        <small class="resumo">{{ resumo }}</small>
      </div>
      <span class="acoes-cabecalho">
        <!-- ficha em modal: não ocupa a página de quem não se interessa por dublagem -->
        <button v-if="temFicha" class="pilula" type="button" title="Estúdio, direção de dublagem, tradução e mídia" @click="verFicha">
          Ficha da dublagem
        </button>
        <button v-else-if="podeEditar" class="pilula" type="button" title="Adicionar direção de dublagem, tradução e mídia" @click="abrirFicha">
          + Ficha
        </button>
        <button v-if="versoes.length > 1" class="pilula" type="button" title="A voz de cada personagem em cada dublagem" @click="comparando = true">
          Comparar dublagens
        </button>
        <button v-if="ehAdmin && cartoes.length > 1" class="pilula" type="button" title="Escolher quem aparece primeiro (admin)" @click="ordenando = true">
          Ordenar
        </button>
        <button class="pilula destaque-todos" type="button" @click="emit('ver-todos')">Ver todos</button>
      </span>
    </div>


    <AlertaFotosDubladores v-if="semFotoNoElenco.length" :pessoas="semFotoNoElenco" />

    <TrilhoComSetas largura="168px" largura-movel="124px" espaco="16px" espaco-movel="8px" rotulo="Dubladores desta obra">
      <div v-for="c in visiveis" :key="c.id" class="voz" :title="dicaDoCartao(c) || null">
        <div class="foto-area position-relative">
          <button class="foto" type="button" :aria-label="`${c.dublador.nome}, ${vozDe(c.personagens)}`" @click="abrir(c.dublador)">
            <!-- enquanto a foto (ou o cadastro do app, que diz se há foto) carrega: o brilho de
                 carregando; as iniciais só quando é certo que não há foto. A foto entra por cima -->
            <span class="recorte com-esqueleto" :class="{ esqueleto: estadoFoto(c.dublador) === 'esperando' }">
              <AvatarVoz v-if="estadoFoto(c.dublador) === 'sem-foto'" :nome="c.dublador.nome" />
              <img v-surgir class="sobre-iniciais" referrerpolicy="no-referrer" v-if="fotoOk(fotoDe(c.dublador))" :src="imagem(fotoDe(c.dublador), 'c')" alt="" loading="lazy" @error="aoFalharFoto($event, fotoDe(c.dublador))" />
            </span>
          </button>
          <BotaoOuvirVoz v-if="amostraDe(c.dublador)" class="ouvir-no-cartao" :amostra="amostraDe(c.dublador)" :nome="c.dublador.nome" />
        </div>
        <!-- a dica é do cartão inteiro (os atores que a pessoa dubla): sem title nos textos -->
        <strong class="nome">{{ c.dublador.nome }}</strong>
        <span class="papel">{{ vozDe(c.personagens) }}</span>
        <span v-if="estudiosDe(c.dublador).length" class="estudio">{{ estudiosDe(c.dublador).join(' · ') }}</span>
      </div>
    </TrilhoComSetas>
  </section>
  <section v-else-if="esperando" class="destaque" aria-busy="true" aria-label="Carregando os dubladores">
    <div class="cabecalho">
      <div class="d-grid gap-sx">
        <h2 class="titulo">Dubladores desta obra</h2>
        <span class="esqueleto esq-resumo radius-sx"></span>
      </div>
    </div>
    <TrilhoComSetas largura="168px" largura-movel="124px" espaco="16px" espaco-movel="8px" rotulo="Carregando">
      <div v-for="n in 6" :key="n" class="voz" aria-hidden="true">
        <span class="foto"><span class="recorte"><span class="esqueleto esq-foto"></span></span></span>
        <span class="esqueleto esq-linha radius-sx"></span>
        <span class="esqueleto esq-linha curta radius-sx"></span>
      </div>
    </TrilhoComSetas>
  </section>

  <!-- ficha da dublagem (leitura): uma aba por estúdio/dublagem -->
  <ModalComparacaoDublagens
    v-if="montarComparacao"
    :aberto="comparando"
    :titulo="midia?.titulo || ''"
    :grupos="grupos"
    :versoes="versoes"
    @fechar="comparando = false"
  />

  <ModalBase :aberto="vendoFicha" :camada="280" tamanho="g" rotulo="Ficha da dublagem" @fechar="vendoFicha = false">
    <h2 class="modal-titulo">Ficha da dublagem</h2>
    <p class="modal-desc">{{ versoes.length > 1 ? `${versoes.length} dublagens` : resumo }}</p>
    <div v-if="versoes.length > 1" class="abas-ficha" role="tablist">
      <button
        v-for="(v, i) in versoes"
        :key="i"
        class="aba-ficha"
        :class="{ ativa: abaFicha === i }"
        type="button"
        role="tab"
        :aria-selected="abaFicha === i"
        @click="abaFicha = i"
      >{{ v.rotulo }}</button>
    </div>
    <!-- um campo por linha; pessoas em pílulas que quebram linha quando não cabem -->
    <dl v-if="versoes[abaFicha]" class="ficha-lista">
      <div v-for="campo in camposDaVersao(versoes[abaFicha])" :key="campo.rotulo" class="ficha-linha">
        <dt>{{ campo.rotulo }}</dt>
        <dd v-if="campo.pilulas" class="pilulas">
          <TagPessoa v-for="(parte, i) in campo.partes" :key="i" :nome="parte.nome" :to="parte.to" :procurar="!parte.to">
            <small v-if="parte.extra">{{ parte.extra }}</small>
          </TagPessoa>
        </dd>
        <dd v-else><span v-for="(parte, i) in campo.partes" :key="i">{{ parte }}</span></dd>
      </div>
    </dl>
    <!-- quem dubla nesta versão (só quando a obra tem mais de uma dublagem) -->
    <section v-if="elencoDaAba.length" class="elenco-versao d-grid gap-sx m-t-default" aria-label="Elenco desta dublagem">
      <h3 class="section-kicker">Elenco desta dublagem</h3>
      <ul class="d-grid gap-sx">
        <li v-for="g in elencoDaAba" :key="g.ator.id" class="d-flex justify-between gap-default">
          <span class="txt-color-muted">{{ g.ator.personagem || nomeParaExibir(g.ator) }}</span>
          <span class="d-flex flex-wrap justify-end gap-sx">
            <TagPessoa v-for="d in g.dubladores" :key="idDaPessoa(d) || d.nome" :id="idDaPessoa(d)" :nome="d.nome" />
          </span>
        </li>
      </ul>
    </section>
    <div class="modal-acoes">
      <button v-if="podeEditar" class="btn-secundario" type="button" @click="abrirFicha">Editar</button>
      <button class="btn-principal" type="button" @click="vendoFicha = false">Fechar</button>
    </div>
  </ModalBase>

  <OrdenarDubladores
    v-if="montarOrdenar"
    :aberto="ordenando"
    :itens="itensParaOrdenar"
    :visiveis="MAX"
    :escolhida="dublagens.destaqueDe(chave).length > 0"
    :salvando="salvandoOrdem"
    @fechar="ordenando = false"
    @salvar="salvarOrdem"
  />

  <!-- edição (admin): uma aba por dublagem, com adicionar e remover -->
  <ModalBase :aberto="editandoFicha" :camada="300" tamanho="g" rotulo="Editar ficha da dublagem" @fechar="editandoFicha = false">
    <h2 class="modal-titulo">Ficha da dublagem</h2>
    <p class="modal-desc">Uma aba para cada dublagem (estúdio). Deixe em branco o que não souber.</p>
    <div class="puxar-wiki">
      <button class="pilula destaque" type="button" :disabled="puxando" @click="puxarDaWiki">
        {{ puxando ? 'Buscando na wiki…' : 'Puxar da wiki' }}
      </button>
      <small v-if="avisoWiki">{{ avisoWiki }}</small>
    </div>
    <div class="abas-ficha" role="tablist">
      <button
        v-for="(v, i) in formVersoes"
        :key="i"
        class="aba-ficha"
        :class="{ ativa: abaEdicao === i }"
        type="button"
        role="tab"
        @click="abaEdicao = i"
      >{{ rotuloVersao({ ...v, estudio: nomeDoEstudio(v.estudio) }, i, formVersoes.filter((x) => nomeDoEstudio(x.estudio) === nomeDoEstudio(v.estudio)).length > 1) }}</button>
      <button v-if="formVersoes.length < MAX_VERSOES" class="aba-ficha nova" type="button" @click="adicionarVersao">+ Dublagem</button>
    </div>
    <template v-if="formVersoes[abaEdicao]">
      <div class="grade-campos">
        <label><span class="rotulo-campo">Estúdio</span><input v-model="formVersoes[abaEdicao].estudio" class="campo" type="text" maxlength="120" /></label>
        <label><span class="rotulo-campo">Ano</span><input v-model="formVersoes[abaEdicao].ano" class="campo" type="text" maxlength="20" placeholder="Ex.: 1997" /></label>
      </div>
      <!-- o estúdio que mudou de nome: o nome com que esta dublagem foi creditada ("Tecnisom (hoje Delart)") -->
      <label><span class="rotulo-campo">Creditado como (nome da época)</span><input v-model="formVersoes[abaEdicao].creditado" class="campo" type="text" maxlength="120" placeholder="Só se o estúdio mudou de nome. Ex.: Tecnisom" /></label>
      <label><span class="rotulo-campo">Direção de dublagem</span><input v-model="formVersoes[abaEdicao].direcao" class="campo" type="text" maxlength="300" placeholder="Nomes separados por vírgula" /></label>
      <label><span class="rotulo-campo">Tradução</span><input v-model="formVersoes[abaEdicao].traducao" class="campo" type="text" maxlength="300" placeholder="Nomes separados por vírgula" /></label>
      <label><span class="rotulo-campo">Mídia</span><input v-model="formVersoes[abaEdicao].midia" class="campo" type="text" maxlength="300" placeholder="Ex.: Cinema / TV (Globo) / Netflix" /></label>
      <button class="pilula remover-versao" type="button" @click="removerVersao(abaEdicao)">Remover esta dublagem</button>
    </template>
    <EstadoVazio v-else compacto texto="Nenhuma dublagem. Use “+ Dublagem” para adicionar." />
    <div class="modal-acoes">
      <button class="btn-secundario" type="button" @click="editandoFicha = false">Cancelar</button>
      <button class="btn-principal" type="button" :aria-busy="salvandoFicha" :disabled="salvandoFicha" @click="salvarFicha">
        {{ salvandoFicha ? 'Salvando…' : 'Salvar' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.destaque { margin-bottom: 32px; }
/* o esqueleto: as linhas do nome e do papel com a altura delas (o cartão não muda quando chegam) */
.esq-resumo { width: 120px; height: 12px; }
.esq-foto { width: 100%; height: 100%; }
.esq-linha { width: 80%; height: 13px; margin-block: 2px; }
.esq-linha.curta { width: 56%; height: 11px; }
.cabecalho { display: flex; align-items: end; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
.titulo { margin: 0; font-family: var(--display); font-size: 1.125rem; font-weight: 700; }
.resumo { color: var(--muted); font-family: var(--ui); font-size: 0.75rem; }
/* cartão: o retrato em pé (3:4) e, embaixo, cada texto numa linha só (com …) */
.voz { display: grid; justify-items: center; align-content: start; gap: 4px; text-align: center; font-family: var(--ui); }
.foto-area { width: 100%; margin-bottom: 8px; }
.foto { display: block; width: 100%; aspect-ratio: 3 / 4; padding: 0; border: 0; background: none; cursor: pointer; }
/* o "ouvir a voz" no canto de baixo da foto (components/BotaoOuvirVoz.vue) */
.ouvir-no-cartao { position: absolute; right: 8px; bottom: 8px; }
/* o recorte arredondado fica num elemento interno, para a etiqueta do nome não ser cortada */
.recorte {
  position: relative; display: grid; place-items: center; width: 100%; height: 100%; overflow: hidden; border-radius: var(--raio);
  border: 1px solid rgba(var(--cream-rgb), 0.12); background: var(--ink-2);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
  transition: border-color 0.2s;
}
.recorte img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 20%; }
.recorte .sobre-iniciais { position: absolute; inset: 0; }
.foto:hover .recorte, .foto:focus-visible .recorte { border-color: var(--gold); }
.foto:focus-visible { outline: none; }

.nome, .estudio { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nome { font-size: 0.875rem; line-height: 1.3; }
.papel { max-width: 100%; color: var(--muted); font-size: var(--texto-min); line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.estudio { color: var(--gold); font-size: var(--texto-min); font-weight: 700; line-height: 1.5; }
.ficha-dublagem {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px 24px; margin: 0;
  padding: 16px 16px; border-radius: var(--raio); background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.06);
}
.ficha-dublagem dt { color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
.ficha-dublagem dd { margin: 4px 0 0; color: var(--cream); font-size: 0.875rem; line-height: 1.4; }
.acoes-cabecalho { display: flex; flex-wrap: wrap; gap: 8px; }
.modal-titulo { margin: 8px 0 4px; font-family: var(--display); font-size: 1.375rem; text-align: center; }
.modal-desc { margin: 0 0 16px; color: var(--muted); font-size: 0.75rem; text-align: center; }
.rotulo-campo { display: block; margin: 16px 0 8px; color: var(--muted); font-size: var(--texto-min); letter-spacing: 0.1em; text-transform: uppercase; }
.modal-acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
.abas-ficha {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  margin: 0 0 16px;
  padding: 0 0 4px;
  scrollbar-width: thin;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-x: contain;
}
.aba-ficha {
  flex: 0 0 auto; padding: 8px 16px; border-radius: var(--raio-pilula); cursor: pointer; white-space: nowrap;
  border: 1px solid rgba(var(--cream-rgb), 0.14); background: none; color: var(--muted);
  font-family: var(--ui); font-size: 0.75rem; font-weight: 700;
}
.aba-ficha.ativa { border-color: var(--selecao); background: var(--selecao); color: var(--sobre-selecao); }
.aba-ficha.nova { border-style: dashed; color: var(--gold); }
.grade-campos { display: grid; grid-template-columns: 2fr 1fr; gap: 8px; }
.remover-versao { margin-top: 16px; }
.remover-versao:hover { color: var(--erro) !important; border-color: rgba(var(--erro-rgb), 0.6) !important; }
.puxar-wiki { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 8px; margin: -4px 0 16px; }
.puxar-wiki small { color: var(--muted); font-size: var(--texto-min); text-align: center; }
.ficha-lista {
  display: grid; gap: 0; margin: 0; border-radius: var(--raio); overflow: hidden;
  background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.06);
}
.ficha-linha { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 4px 16px; padding: 16px 16px; }
.ficha-linha + .ficha-linha { border-top: 1px solid rgba(var(--cream-rgb), 0.06); }
.ficha-linha dt { color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; padding-top: 4px; }
.ficha-linha dd { margin: 0; display: grid; gap: 4px; color: var(--cream); font-size: 0.8438rem; line-height: 1.45; }
@media (max-width: 560px) { .ficha-linha { grid-template-columns: minmax(0, 1fr); } }
/* pílulas (TagPessoa, estilo global .tag-credito): quebram linha quando não cabem */
.ficha-linha dd.pilulas { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px; }
/* celular: cabeçalho em duas linhas (título · ações) e rostos menores, para caber mais por tela */
@media (max-width: 560px) {
  .cabecalho { flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 16px; }
  .cabecalho > div { flex: 1 1 100%; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .titulo { font-size: 1rem; }
  .acoes-cabecalho { flex: 1 1 100%; }
  .recorte { border-radius: var(--raio); }
  .nome { font-size: 0.75rem; }
  .papel { font-size: var(--texto-min); }
  .estudio { font-size: var(--texto-min); }
}
/* elenco da versão: lista simples, no tamanho dos campos da ficha */
.elenco-versao ul { margin: 0; padding: 0 16px; list-style: none; font-size: 0.8438rem; line-height: 1.45; }
.elenco-versao .section-kicker { margin: 0; padding: 0 16px; }
</style>
