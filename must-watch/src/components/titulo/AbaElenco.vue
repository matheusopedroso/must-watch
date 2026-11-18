<script setup>
/*
 * Aba Elenco do título: principais × demais × por dublador (titulo/ElencoPorDublador.vue) × vozes
 * adicionais (titulo/VozesAdicionais.vue), busca (ator, personagem ou dublador), o filtro de estúdio
 * (dublagem com mais de um: Todos · Unidub · Álamo; utils/estudiosDoElenco.js),
 * cobertura da dublagem e as ações de dublagem do admin. Os modais continuam na página:
 * aqui só se avisa o que abrir (emits).
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { numero, plural } from '@/utils/numeros'
import IconeApp from '@/components/IconeApp.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { useRouter } from 'vue-router'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { useUiStore } from '@/stores/ui'
import { normalizarBusca } from '@/composables/useListaPesquisavel'
import Abas from '@/components/Abas.vue'
import FiltroStatus from '@/components/FiltroStatus.vue'
import CartaoPessoa from '@/components/CartaoPessoa.vue'
import TagPessoa from '@/components/TagPessoa.vue'
import { buscarNomesLatinos, nomeLatinoDe } from '@/services/nomesLatinos'
import ModalAcoes from '@/components/ModalAcoes.vue'
import { ehDaWiki } from '@/utils/fontes'
import { elencoPorDublador } from '@/utils/elencoPorDublador'
import { doEstudio, ehDoEstudio, estudiosDoElenco } from '@/utils/estudiosDoElenco'
import { papelDe } from '@/utils/papelDublador'
import { rotaPersonagem } from '@/utils/personagensDaObra'

// só baixa quando alguém abre a aba "Vozes adicionais"
const VozesAdicionais = defineAsyncComponent(() => import('@/components/titulo/VozesAdicionais.vue'))
// idem "Por dublador"
const ElencoPorDublador = defineAsyncComponent(() => import('@/components/titulo/ElencoPorDublador.vue'))

const props = defineProps({
  midia: { type: Object, required: true },
  ehAdmin: { type: Boolean, default: false },
  podeEditar: { type: Boolean, default: false }, // admin ou editor (o editor não apaga: pede ao admin)
  podeSugerir: { type: Boolean, default: false },
  situacaoAuto: { type: Object, default: null },     // importação automática da wiki (admin)
  apagandoDublagem: { type: Boolean, default: false },
})
const emit = defineEmits([
  'abrir-ator', 'ver-dubladores', 'editar-dubladores', 'sugerir', 'episodios',
  'importar', 'estudios-lote', 'apagar', 'auto-importar',
])

const dublagens = useDublagensStore()
const pessoasStore = usePessoasStore()

const rotuloDirecao = computed(() => (props.midia.tipo === 'serie' ? 'Criação' : 'Direção'))
// quem criou a série, com o id do TMDB (o nome vira link); cache antigo sem os ids: só os nomes
const criadores = computed(() => props.midia.direcaoPessoas?.length
  ? props.midia.direcaoPessoas
  : (props.midia.direcao || []).map((nome) => ({ id: null, nome })))
const dubladoresDe = (p) => dublagens.dubladoresDe(props.midia.chave, p?.id)
const ui = useUiStore()
const fonteDublagem = computed(() => dublagens.fonteDe(props.midia.chave))
// conferida por você (selo para todos) ou importada sozinha (o admin confere e marca)
const revisao = computed(() => dublagens.revisaoDe(props.midia.chave)?.status || null)
const marcando = ref(false)
async function marcarConferida() {
  if (marcando.value) return
  marcando.value = true
  try {
    if (await dublagens.marcarConferida(props.midia.chave)) ui.avisar('Dublagem marcada como conferida ✓')
    else ui.avisar('Não deu para marcar agora.', { icone: 'aviso' })
  } finally {
    marcando.value = false
  }
}
// quem vem sem foto do TMDB usa a do complemento local; nome em outro alfabeto ganha o latino
const comFotoLocal = (p) => {
  const foto = pessoasStore.fotoFinal(p.id, p.foto)
  const nomeLatino = nomeLatinoDe(p)
  return foto === p.foto && !nomeLatino ? p : { ...p, foto, nomeLatino }
}

/* principais × demais (os demais só são renderizados ao clicar) */
const abaElenco = ref('principais')
const qtdSecundario = ref(20)
// o personagem com o nome da dublagem brasileira quando a ficha tem ("Ash Ketchum" no lugar do
// "Satoshi" do TMDB; o original fica na dica e na busca): utils/personagemDublado.js
const comNome = (p) => dublagens.comPersonagemDublado(props.midia.chave, p)
// os atores que o elenco do TMDB não tem (só do Must Watch, ou do TMDB fora do elenco da obra)
// entram no fim dos principais: têm voz
const idsDoElenco = computed(() => [...(props.midia.elenco || []), ...(props.midia.elencoSecundario || [])].map((p) => p.id))
const todoPrincipal = computed(() => [...(props.midia.elenco || []), ...dublagens.atoresLocais(props.midia.chave, idsDoElenco.value)].map(comNome))
// demais atores: quem tem dublagem no app primeiro (é o que se procura aqui), depois a ordem do
// TMDB (mais episódios, e no empate o mais famoso: utils/elencoDaSerie.js). "Carregar mais" puxa 20 por vez
const todoSecundario = computed(() => {
  const lista = (props.midia.elencoSecundario || []).map(comNome)
  const comVoz = lista.filter((p) => dubladoresDe(p).length)
  return comVoz.length ? [...comVoz, ...lista.filter((p) => !dubladoresDe(p).length)] : lista
})

/*
 * Filtro de estúdio: só com mais de um estúdio na dublagem. Escolhido um, ficam os atores com
 * dublador daquele estúdio (e, no cartão, só esse dublador); "Todos" ('') mostra o elenco inteiro.
 */
const estudio = ref('')
const estudios = computed(() => estudiosDoElenco([...todoPrincipal.value, ...todoSecundario.value], dubladoresDe, dublagens.vozesDe(props.midia.chave)))
const filtrosEstudio = computed(() => (estudios.value.length > 1 ? estudios.value : []))
// Todos: quem tem dublador no elenco e as vozes adicionais; cada estúdio: os personagens que dublou
const opcoesEstudio = computed(() => (!filtrosEstudio.value.length ? [] : [
  { id: '', rotulo: 'Todos', total: coberturaElenco.value.com + dublagens.vozesDe(props.midia.chave).length },
  ...filtrosEstudio.value.map((e) => ({ id: e.nome, rotulo: e.nome, total: e.total })),
]))
// outro título, ou o estúdio escolhido saiu da dublagem (o admin mudou): volta para Todos
watch(() => props.midia.chave, () => { estudio.value = '' })
watch(filtrosEstudio, (lista) => { if (estudio.value && !lista.some((e) => e.nome === estudio.value)) estudio.value = '' })
const dubladoresVistos = (p) => doEstudio(dubladoresDe(p), estudio.value)
const doFiltro = (lista) => (estudio.value ? lista.filter((p) => dubladoresVistos(p).length) : lista)

const elencoPrincipal = computed(() => doFiltro(todoPrincipal.value))
const elencoSecundario = computed(() => doFiltro(todoSecundario.value))
// "Outras vozes" da ficha: dubladores sem personagem (vêm no documento da dublagem já lido)
const totalVozes = computed(() => dublagens.vozesDe(props.midia.chave).filter((v) => ehDoEstudio(v, estudio.value)).length)
// quem dublou quem: cada dublador uma vez, com os personagens dele (a aba só aparece com 2 ou mais)
const porDublador = computed(() => elencoPorDublador([...elencoPrincipal.value, ...elencoSecundario.value], dubladoresVistos))
// com um estúdio escolhido, a aba que ficou vazia some (sem ele, Principais fica sempre)
const ABAS_ELENCO = computed(() => [
  (!estudio.value || elencoPrincipal.value.length) && { id: 'principais', rotulo: 'Principais', total: elencoPrincipal.value.length },
  elencoSecundario.value.length && { id: 'demais', rotulo: 'Demais atores', total: elencoSecundario.value.length },
  porDublador.value.length > 1 && { id: 'dubladores', rotulo: 'Por dublador', total: porDublador.value.length },
  totalVozes.value && { id: 'vozes', rotulo: 'Vozes adicionais', total: totalVozes.value },
].filter(Boolean))
// a aba aberta sumiu (a última voz adicional saiu, ficou um dublador só, o estúdio não tem ninguém
// nela): vai para a primeira que sobrou
watch(ABAS_ELENCO, (abas) => { if (abas.length && !abas.some((a) => a.id === abaElenco.value)) abaElenco.value = abas[0].id })
const restanteSecundario = computed(() => Math.max(0, elencoSecundario.value.length - qtdSecundario.value))

// quantos já têm dublador (sem consulta: usa a dublagem já carregada)
const coberturaElenco = computed(() => {
  const lista = [...todoPrincipal.value, ...todoSecundario.value]
  return { com: lista.filter((p) => dubladoresDe(p).length).length, total: lista.length }
})

/* busca nas duas listas ao mesmo tempo (ator, personagem ou dublador) e nas vozes adicionais (pelo nome) */
const buscaElenco = ref('')
const termoElenco = computed(() => normalizarBusca(buscaElenco.value))
const buscandoElenco = computed(() => termoElenco.value.length >= 2)
const achou = (t) => normalizarBusca(t).includes(termoElenco.value)
/*
 * O outro papel do ator que bate com a busca ("Gonbe" → Akemi Okamura, que faz a Nami e também o
 * Gonbe): o cartão mostra "· também Gonbe" e o modal abre com esse papel em cima. '' = nenhum.
 */
const papelBuscado = (p) => {
  if (!buscandoElenco.value) return ''
  return dubladoresVistos(p).map(papelDe).find((papel) => papel && achou(papel)) || ''
}
const resultadosElenco = computed(() => (!buscandoElenco.value ? [] : [...elencoPrincipal.value, ...elencoSecundario.value]
  .filter((p) => [p.nome, nomeLatinoDe(p), p.personagem, p.personagemOriginal, ...dubladoresVistos(p).flatMap((d) => [d.nome, papelDe(d)])].some(achou))))
// o cartão da busca: com o outro papel encontrado junto do personagem
const cartaoDe = (p) => {
  const pessoa = comFotoLocal(p)
  const papel = papelBuscado(p)
  if (!papel || achou(p.personagem)) return pessoa
  return { ...pessoa, personagem: [p.personagem, `também ${papel}`].filter(Boolean).join(' · ') }
}
const vozesEncontradas = computed(() => (!buscandoElenco.value ? 0
  : dublagens.vozesDe(props.midia.chave).filter((v) => ehDoEstudio(v, estudio.value) && normalizarBusca(v.nome).includes(termoElenco.value)).length))

const elencoAtual = computed(() => {
  if (buscandoElenco.value) return resultadosElenco.value
  if (abaElenco.value === 'vozes' || abaElenco.value === 'dubladores') return []
  return abaElenco.value === 'demais' ? elencoSecundario.value.slice(0, qtdSecundario.value) : elencoPrincipal.value
})
const totalAbaElenco = computed(() => {
  if (buscandoElenco.value) return resultadosElenco.value.length + vozesEncontradas.value
  if (abaElenco.value === 'vozes') return totalVozes.value
  if (abaElenco.value === 'dubladores') return porDublador.value.length
  return abaElenco.value === 'demais' ? elencoSecundario.value.length : elencoPrincipal.value.length
})

/* botão flutuante (admin): importar, estúdios em lote, tentar a automática, apagar */
const router = useRouter()
const vendoAcoes = ref(false)
const temDublagem = computed(() => dublagens.temDublagem(props.midia.chave))
const acoesDublagem = computed(() => [
  { id: 'importar', icone: 'importar', rotulo: 'Importar dublagem', descricao: 'Da Dublagem Wiki ou de uma ficha colada' },
  temDublagem.value && { id: 'estudios-lote', icone: 'estudio', rotulo: 'Estúdios em lote', descricao: 'Definir o estúdio de vários dubladores' },
  props.ehAdmin && temDublagem.value && { id: 'mosaico', icone: 'imagem', rotulo: 'Mosaico das vozes', descricao: 'Abrir o gerador da Divulgação com este título' },
  props.ehAdmin && ['erro', 'aviso', 'pendente'].includes(props.situacaoAuto?.tipo) && { id: 'auto-importar', icone: 'sincronizar', rotulo: 'Tentar importação automática', descricao: 'Buscar de novo na Dublagem Wiki' },
  temDublagem.value && (props.ehAdmin
    ? { id: 'apagar', icone: 'excluir', rotulo: 'Apagar dublagem', descricao: 'Remove todos os dubladores deste título' }
    : { id: 'apagar', icone: 'excluir', rotulo: 'Pedir para apagar a dublagem', descricao: 'O admin decide se remove os dubladores deste título' }),
].filter(Boolean))
function escolherAcao(id) {
  vendoAcoes.value = false
  // o mosaico abre na Divulgação, já com o título (GeradorMosaicoObra: ?obra=)
  if (id === 'mosaico') { router.push({ name: 'divulgacao', query: { aba: 'mosaico', mosaico: 'obra', obra: props.midia.chave } }); return }
  emit(id)
}

/*
 * Fotos do complemento local para os cartões exibidos — cada pessoa sem cópia no aparelho é
 * um documento lido no Firestore (stores/pessoas.js).
 *
 * Com espera porque a BUSCA do elenco também passa por aqui: `elencoAtual` vira a lista de
 * resultados a cada tecla, e ela varre as DUAS listas (principais e demais). Digitar "ma"
 * disparava de uma vez a leitura de gente que a pessoa nunca rolou até ver. Esperar o fim da
 * digitação resolve sem tirar nada da tela: a foto do complemento é uma reserva para quem não
 * tem foto no TMDB, não o conteúdo do cartão.
 */
watchDebounced(elencoAtual, (lista) => {
  const ids = (lista || []).map((p) => p.id).filter(Boolean)
  if (ids.length) pessoasStore.carregarVarios(ids)
  buscarNomesLatinos(lista) // 朝倉あき → "Aki Asakura": só quem tem nome em outro alfabeto, 1×
}, { immediate: true, debounce: 300, maxWait: 1200 })
</script>

<template>
  <section class="painel">
    <!-- filmes: a direção já aparece em "Sobre o título"; séries mostram a criação aqui -->
    <div v-if="midia.tipo === 'serie' && criadores.length" class="d-flex flex-wrap align-center gap-sx m-b-default">
      <span class="direcao">{{ rotuloDirecao }}</span>
      <TagPessoa v-for="p in criadores" :key="p.id || p.nome" :id="p.id" :nome="p.nome" />
    </div>

    <div v-if="midia.elenco.length" class="elenco-secao">
      <div class="elenco-cabecalho">
        <div>
          <div class="section-kicker">{{ midia.tipo === 'serie' ? 'Pessoas na série' : 'Pessoas no filme' }}</div>
          <!-- o total do elenco (cada aba já mostra o dela no botão); buscando, os resultados -->
          <h2>{{ buscandoElenco ? plural(totalAbaElenco, 'resultado', 'resultados') : plural(coberturaElenco.total, 'pessoa', 'pessoas') }}</h2>
          <small v-if="coberturaElenco.com && !buscandoElenco" class="cobertura-elenco">
            {{ numero(coberturaElenco.com) }} com dublador
          </small>
        </div>
      </div>

      <p v-if="ehAdmin && situacaoAuto?.tipo === 'buscando'" class="auto-dublagem" :class="situacaoAuto.tipo">
        <span v-if="situacaoAuto.tipo === 'buscando'" class="giro auto-giro" aria-hidden="true"></span>
        <span class="auto-texto">{{ situacaoAuto.texto }}</span>
      </p>

      <!-- o mesmo campo de busca da temporada e das listas (BuscaLista) -->
      <BuscaLista v-model="buscaElenco" placeholder="Buscar ator, personagem ou dublador" rotulo="Buscar no elenco" />

      <Abas
        v-if="ABAS_ELENCO.length > 1 && !buscandoElenco"
        v-model="abaElenco"
        :abas="ABAS_ELENCO"
        rotulo="Categorias do elenco"
        esquerda
      />

      <!-- dublagem de mais de um estúdio: um filtro (não outra aba), embaixo das categorias, com o rótulo
           "Estúdio" e a linha fina antes dos chips (como na BarraFiltros) — Todos · Megassom · Double Sound,
           com quantos personagens cada um dublou (o mesmo chip das listas e do Perfil: FiltroStatus) -->
      <div v-if="opcoesEstudio.length" class="filtro-estudio chips-rolagem esquerda m-b-default">
        <span class="rotulo-caps txt-color-muted d-inline-flex align-center gap-sx"><IconeApp nome="microfone" class="filtro-estudio-icone" /> Estúdio</span>
        <i class="divisor-filtros" aria-hidden="true" />
        <FiltroStatus v-model="estudio" :opcoes="opcoesEstudio" rotulo="Estúdio da dublagem" />
      </div>

      <VozesAdicionais v-if="abaElenco === 'vozes' && !buscandoElenco" :chave="midia.chave" :obra="midia" :eh-admin="ehAdmin" :estudio="estudio" />
      <ElencoPorDublador v-else-if="abaElenco === 'dubladores' && !buscandoElenco" :grupos="porDublador" :titulo="midia.titulo" />
      <div v-else class="elenco">
        <CartaoPessoa
          v-for="p in elencoAtual"
          :key="`${abaElenco}-${p.id || p.nome + p.personagem}`"
          :pessoa="cartaoDe(p)"
          :dubladores="dubladoresVistos(p)"
          :rota-personagem="dubladoresDe(p).length ? rotaPersonagem(midia, p.personagem) : null"
          :por-identificar="dublagens.porIdentificar(midia.chave, p.id)"
          :pode-editar="podeEditar"
          :pode-sugerir="podeSugerir"
          @abrir="emit('abrir-ator', $event)"
          @ver-dubladores="emit('ver-dubladores', comFotoLocal(p), estudio, papelBuscado(p))"
          @editar-dubladores="emit('editar-dubladores', $event)"
          @sugerir="emit('sugerir', $event)"
        >
          <template #acoes>
            <button
              v-if="midia.tipo === 'serie' && p.episodios"
              class="acao-contagem"
              type="button"
              :title="`${p.episodios} ${p.episodios === 1 ? 'episódio' : 'episódios'}`"
              :aria-label="`Ver os ${p.episodios} ${p.episodios === 1 ? 'episódio' : 'episódios'} de ${p.nome}`"
              @click.stop="emit('episodios', p)"
            >
              <IconeApp nome="tela" />
              <span class="acao-contagem-qtd" aria-hidden="true">{{ p.episodios }}</span>
            </button>
          </template>
        </CartaoPessoa>
      </div>

      <div v-if="fonteDublagem || revisao" class="fonte-dublagem d-flex flex-wrap align-center gap-sx">
        <span v-if="revisao === 'conferida'" class="selo-conferida d-flex align-center radius-pilula" title="Conferida pela equipe do Must Watch">
          <IconeApp nome="visto" /> Conferida
        </span>
        <span v-if="fonteDublagem">
          Dados de dublagem:
          <a :href="fonteDublagem.url" target="_blank" rel="noopener">{{ fonteDublagem.nome }}</a>
          <template v-if="ehDaWiki(fonteDublagem)">&nbsp;(CC BY-SA)</template>
        </span>
        <!-- admin: a importação foi sozinha; depois de olhar as vozes, marca como conferida -->
        <button v-if="ehAdmin && revisao === 'automatica'" class="marcar-conferida" type="button" :disabled="marcando" @click="marcarConferida">
          {{ marcando ? 'Marcando…' : 'Importada sozinha · marcar como conferida' }}
        </button>
      </div>

      <!-- na busca, as vozes adicionais com o nome procurado vêm embaixo do elenco -->
      <template v-if="buscandoElenco && vozesEncontradas">
        <h3 class="rotulo-caps txt-color-muted m-t-default m-b-sx">Vozes adicionais</h3>
        <VozesAdicionais :chave="midia.chave" :obra="midia" :eh-admin="ehAdmin" :filtro="termoElenco" :estudio="estudio" />
      </template>

      <EstadoVazio v-if="buscandoElenco && !resultadosElenco.length && !vozesEncontradas" compacto>
        <template #texto>Ninguém no elenco com “{{ buscaElenco.trim() }}”.</template>
      </EstadoVazio>

      <div v-if="!buscandoElenco && abaElenco === 'demais' && restanteSecundario" class="elenco-mais-wrap">
        <button class="btn-secundario pequeno" type="button" @click="qtdSecundario += 20">
          Carregar mais ({{ Math.min(20, restanteSecundario) }})
        </button>
      </div>
    </div>
    <EstadoVazio v-else compacto texto="Elenco não disponível." />
  </section>

  <!-- admin: ações de dublagem num botão flutuante (em vez de botões no cabeçalho) -->
  <Teleport to="body">
    <button
      v-if="podeEditar"
      class="fab-dublagem"
      type="button"
      :disabled="apagandoDublagem"
      aria-label="Ações de dublagem"
      title="Ações de dublagem"
      @click="vendoAcoes = true"
    >
      <span v-if="apagandoDublagem || situacaoAuto?.tipo === 'buscando'" class="giro" aria-hidden="true"></span>
      <IconeApp nome="microfone" v-else />
    </button>
  </Teleport>
  <ModalAcoes
    :aberto="vendoAcoes"
    titulo="Dublagem"
    :subtitulo="situacaoAuto?.texto || 'Ações de dublagem deste título'"
    :opcoes="acoesDublagem"
    @escolher="escolherAcao"
    @fechar="vendoAcoes = false"
  />
</template>

<style scoped>
.direcao { color: var(--muted); font-size: 0.8125rem; }
.elenco-secao { margin-top: 8px; }
.elenco-cabecalho { display: flex; flex-wrap: wrap; align-items: end; gap: 8px 16px; margin-bottom: 16px; }
.elenco-cabecalho > div:first-child { margin-right: auto; }
.cobertura-elenco { display: block; margin-top: 4px; color: var(--teal); font-family: var(--ui); font-size: var(--texto-min); font-weight: 700; }
.auto-dublagem {
  display: flex; align-items: center; gap: 8px; margin: -4px 0 16px; padding: 8px 16px;
  border-radius: var(--raio); border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.03);
  color: var(--muted); font-size: var(--texto-min); line-height: 1.4;
}
.auto-dublagem.ok { border-color: rgba(var(--teal-rgb), 0.4); color: var(--teal); }
.auto-dublagem.buscando { border-color: rgba(var(--gold-rgb), 0.4); color: var(--gold); }
.auto-dublagem.aviso { border-color: rgba(var(--gold-rgb), 0.3); }
.auto-dublagem.erro { border-color: rgba(var(--erro-rgb), 0.45); color: var(--erro); }
.auto-texto { flex: 1; min-width: 0; }
.auto-giro { --giro-tamanho: 12px; }
.fonte-dublagem { margin: 16px 4px 0; color: var(--muted); font-size: var(--texto-min); }
.fonte-dublagem a { color: var(--gold); }
.selo-conferida { gap: 4px; padding: 4px 8px; border: 1px solid rgba(var(--teal-rgb), 0.45); color: var(--teal); font-weight: 700; }
.selo-conferida svg { width: 12px; height: 12px; stroke-width: 2.4; }
.marcar-conferida {
  padding: 4px 8px; border: 1px dashed rgba(var(--gold-rgb), 0.5); border-radius: var(--raio-pilula); background: none;
  color: var(--gold); font: inherit; font-weight: 700; cursor: pointer;
}
.elenco-cabecalho h2 { margin: 4px 0 0; font-family: var(--display); font-size: 1.55rem; line-height: 1.05; }
.elenco { display: grid; gap: 8px; }
.filtro-estudio-icone { width: 16px; height: 16px; }
.elenco-mais-wrap { display: flex; justify-content: center; margin-top: 16px; }
@media (max-width: 760px) {
  /* minmax(0, 1fr): o cartão encolhe com a tela (com 1fr ele ficava na largura do nome e estourava em 320 px) */
  .elenco { grid-template-columns: minmax(0, 1fr); }
}
.fab-dublagem {
  position: fixed; right: 18px; bottom: calc(env(safe-area-inset-bottom) + 24px); z-index: 60;
  width: 56px; height: 56px; display: grid; place-items: center; border: 0; border-radius: 50%; cursor: pointer;
  background: var(--gold); color: var(--sobre-destaque); box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5);
  transition: transform 0.15s ease;
}
.fab-dublagem:hover { transform: translateY(-2px); }
.fab-dublagem:disabled { opacity: 0.7; cursor: default; }
.fab-dublagem svg { width: 24px; height: 24px; }
/* celular: acima da barra de navegação de baixo */
@media (max-width: 760px) { .fab-dublagem { bottom: calc(env(safe-area-inset-bottom) + 88px); } }
</style>
