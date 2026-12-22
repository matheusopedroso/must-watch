<script setup>
/*
 * "Importar dublagem", em etapas (22/12/2026: antes, tudo neste arquivo):
 *   1. busca   — escolher a fonte e ler (composables/useFontesDaImportacao.js)
 *   2. previa  — conferir as linhas e escolher (composables/usePreviaDaImportacao.js; o motor: services/importarDublagem.js)
 *   3. gravar  — tudo num lote, pendências e Desfazer (composables/useGravarImportacao.js)
 * Aqui só a passagem entre elas. As partes da tela moram em components/importar/.
 */
import Carregando from '@/components/Carregando.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { useContaStore } from '@/stores/conta'
import { registrarEdicaoVista } from '@/utils/paginasAlteradas'
import LinhaImportacao from '@/components/importar/LinhaImportacao.vue'
import EscolherFonte from '@/components/importar/EscolherFonte.vue'
import TopoDaPrevia from '@/components/importar/TopoDaPrevia.vue'
import EscolhaDoAtor from '@/components/importar/EscolhaDoAtor.vue'
import VozesDaPrevia from '@/components/importar/VozesDaPrevia.vue'
import MandarCaso from '@/components/importar/MandarCaso.vue'
import { useMemoriaDaImportacao } from '@/composables/useMemoriaDaImportacao'
import { useFontesDaImportacao } from '@/composables/useFontesDaImportacao'
import { ROTULO_SITUACAO, usePreviaDaImportacao } from '@/composables/usePreviaDaImportacao'
import { useGravarImportacao } from '@/composables/useGravarImportacao'
import BarraDeFontes from '@/components/importar/BarraDeFontes.vue'
import AnoDasVersoes from '@/components/importar/AnoDasVersoes.vue'
import { encontrarPaginaAutomatica, encontrarTopicoAutomatico } from '@/services/importarDublagem'
import { useDublagensStore } from '@/stores/dublagens'
import { ehAnime } from '@/utils/fichaAnilist'
import { conflitaComCadastrado } from '@/utils/previaUnica'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  midia: { type: Object, default: null },
  pagina: { type: String, default: '' }, // abre direto nesta página (reimportar), sem a busca
  dublanet: { type: Number, default: null }, // abre direto neste tópico do DubLanet (lê a ficha)
})
const emit = defineEmits(['fechar', 'concluido'])

const conta = useContaStore()
const dublagens = useDublagensStore()
// o admin: guarda pendências, "Só LOCAL"/"Só o personagem", vozes adicionais
const admin = computed(() => Boolean(conta.usuario?.admin))
// o título, para as etapas (função: acompanha a prop; no template, `midia` continua sendo a prop)
const obraAtual = () => props.midia
const ehSerie = computed(() => props.midia?.tipo === 'serie')

const etapa = ref('busca') // busca | previa (a gravação acontece na prévia: "Importando…")

// os nomes aprendidos ("É Gaby Milani?") e as escolhas à mão: a próxima importação lembra
const memoria = useMemoriaDaImportacao()
const previa = usePreviaDaImportacao({ midia: obraAtual, admin, memoria })
/*
 * Prévia única (22/12/2026): "+ Fonte" volta à escolha com `somando` ligado — o que for lido SOMA à prévia (utils/
 * previaUnica.js). `rodada`: a procura das fontes ao abrir (abaixo) é descartada se o admin escolher algo antes.
 */
const somando = ref(false)
let rodada = 0
const fontes = useFontesDaImportacao({
  midia: obraAtual,
  // 1 → 2: o texto lido vira a prévia (ou soma a ela); sem ninguém nele, fica na busca com o aviso
  async aoLer(texto, fonte, origem, opcoes) {
    invalidarProcura()
    const r = await (somando.value ? previa.somar : previa.montar)(texto, fonte, origem, opcoes)
    if (r.erro) {
      fontes.erro.value = r.erro
      return false
    }
    somando.value = false
    etapa.value = 'previa'
    return true
  },
})
function somarFonte(aba) {
  somando.value = true
  fontes.voltarParaSomar(aba)
  etapa.value = 'busca'
}
function voltar() {
  somando.value = false
  etapa.value = 'busca'
}

/*
 * Ao abrir (o admin, sem página nem tópico pedidos): a página da wiki e o tópico do DubLanet procurados JUNTOS, com as
 * regras da importação automática (services/importarDublagem.js); achou alguma → a prévia já abre com elas. O DubLanet
 * sem a busca de quem está fora do elenco (seriam vários tópicos lidos). Nada no Firestore além das escolhas lembradas.
 */
const procurandoJuntas = ref(false)
// o admin escolheu uma fonte, o modal fechou ou abriu outro título: a procura em andamento não vale mais
function invalidarProcura() {
  rodada++
  procurandoJuntas.value = false
}
watch(() => fontes.processando.value, (lendo) => { if (lendo) invalidarProcura() })
async function procurarJuntas() {
  const minha = ++rodada
  const chave = props.midia?.chave
  const valendo = () => minha === rodada && props.aberto && props.midia?.chave === chave
  procurandoJuntas.value = true
  try {
    const obra = props.midia
    const existentesDe = (atorId) => dublagens.dubladoresDe(obra?.chave, atorId)
    const personagemDe = (atorId) => dublagens.personagemDe(obra?.chave, atorId)
    const opcoes = await previa.opcoesDoMotor()
    const [wiki, dublanet] = await Promise.all([
      encontrarPaginaAutomatica(obra, existentesDe, personagemDe, { ...opcoes, foraDoElenco: true }).catch(() => null),
      encontrarTopicoAutomatico(obra, existentesDe, personagemDe, null, opcoes).catch(() => null),
    ])
    if (!valendo()) return
    // o tópico só com prova de que é desta obra (como a automática): linhas seguras, ou alguma igual ao cadastrado
    const topicoProvado = dublanet?.resultado && (dublanet.seguras?.length || dublanet.resultado.linhas.some((l) => l.situacao === 'igual'))
    const achadas = [
      wiki?.resultado && { id: 'wiki', fonte: wiki.pagina, origem: 'ficha', texto: wiki.texto, resultado: wiki.resultado },
      topicoProvado && { id: 'dublanet', fonte: dublanet.fonte, origem: 'dublanet', texto: dublanet.texto, resultado: dublanet.resultado },
    ].filter(Boolean)
    if (achadas.length && valendo() && await previa.carregarResultados(achadas) && valendo()) {
      fontes.respostasDublanet.value = dublanet?.respostas || []
      etapa.value = 'previa'
    }
  } finally {
    if (minha === rodada) procurandoJuntas.value = false
  }
}
// ✕ numa fonte: as respostas do tópico saem junto com o DubLanet
function tirarFonte(id) {
  if (id === 'dublanet') fontes.respostasDublanet.value = []
  return previa.tirarFonte(id)
}
const gravar = useGravarImportacao({ midia: obraAtual, previa, admin, memoria, aoConcluir: (r) => emit('concluido', r) })

// immediate: o modal baixa no primeiro uso e já monta aberto (sem isso, a 1ª abertura vinha sem a busca)
watch(() => props.aberto, async (v) => {
  invalidarProcura()
  if (!v) return
  etapa.value = 'busca'
  somando.value = false
  memoria.esquecer()
  previa.limpar()
  const abriu = await fontes.abrir({ pagina: props.pagina, dublanet: props.dublanet })
  if (!props.pagina && !props.dublanet && admin.value) procurarJuntas()
  // reimportando e a página não trouxe nada novo: a mudança não foi na dublagem, a edição já foi vista
  if (abriu && props.pagina && previa.nadaNovo.value) registrarEdicaoVista(props.midia?.chave, previa.fonte.value?.revid)
}, { immediate: true })

/*
 * As seções da prévia: cada grupo mostra a linha principal (as fontes concordam) ou todas (divergem). O selo da
 * fonte só aparece com mais de uma fonte lida.
 */
const linhasDosGrupos = (grupos) => grupos.flatMap((grupo) => grupo.mostrar.map((l) => ({ l, grupo })))
const blocos = computed(() => {
  const { muda, semAtor, iguais: iguaisDaPrevia } = secoes.value
  return [
    muda.length && { id: 'muda', titulo: `Muda (${muda.length})`, linhas: linhasDosGrupos(muda) },
    semAtor.length && { id: 'sem-ator', titulo: `Sem ator (${semAtor.length})`, linhas: linhasDosGrupos(semAtor) },
    mostrarIguais.value && iguaisDaPrevia.length && { id: 'iguais', titulo: `Sem mudança (${iguaisDaPrevia.length})`, linhas: linhasDosGrupos(iguaisDaPrevia) },
  ].filter(Boolean)
})
// as linhas que aparecem para marcar (a repetida de uma fonte que concorda não conta)
const selecionaveis = computed(() => linhasDosGrupos([...secoes.value.muda, ...secoes.value.semAtor]).length)
const seloDasFontes = (grupo, l) => (previa.fontes.value.length > 1 ? (grupo.concorda ? grupo.fontes : [l.fonteId]) : [])

// o que o template usa direto (desembrulhado no topo do script, como antes)
const { termo, textoColado, paginas, buscando, processando, erro, abaFonte, abas, topicosDublanet, candidatosAnilist, progressoAnilist, respostasDublanet } = fontes
const {
  fonte, estudio, linhas, adicionais, estudiosDaPagina, textoDaPrevia, avisoAnilist, selecionadas, elencoNoTmdb,
  elencoEscolhivel, escolhendo, vozesFora, buscandoVozes, vozesEscolhidas, limite, mostrarIguais, vozesNovas,
  vozesVisiveis, semMudanca, nadaNovo, secoes,
} = previa
const { salvando } = gravar
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" tamanho="g" rotulo="Importar dublagem" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Importar dublagem</h2>
    <p class="descricao-modal">
      Para <i>{{ midia?.titulo }}</i>. Nada é salvo antes da sua confirmação.
    </p>

    <!-- 1. Escolher a fonte: uma aba por fonte, cada uma só com o que achou -->
    <template v-if="etapa === 'busca'">
      <EscolherFonte
        v-model:termo="termo"
        v-model:texto="textoColado"
        :aba="abaFonte"
        :abas="abas"
        :paginas="paginas"
        :topicos="topicosDublanet"
        :candidatos="candidatosAnilist"
        :buscando="buscando"
        :processando="processando"
        @update:aba="fontes.escolherAba"
        @buscar="fontes.buscarPaginas()"
        @pagina="fontes.escolherPagina"
        @topico="fontes.usarTopicoDublanet"
        @anime="fontes.usarAnimeAnilist"
        @colar="fontes.usarTextoColado"
      />
      <Carregando v-if="processando" class="m-t-default" :texto="progressoAnilist || 'Lendo a fonte e procurando os dubladores no TMDB…'" />
      <Carregando v-else-if="procurandoJuntas" class="m-t-default" texto="Procurando a página da wiki e o tópico do DubLanet…" />
      <!-- "+ Fonte": o que for escolhido agora soma à prévia -->
      <CaixaAviso v-if="somando && previa.pronta.value" class="m-t-default" tipo="info" titulo="Somando à prévia">
        A fonte que você escolher entra junto com as que já estão.
        <button class="btn-link p-0" type="button" @click="somando = false; etapa = 'previa'">Voltar à prévia</button>
      </CaixaAviso>
      <CaixaAviso v-if="erro" class="m-t-default" tipo="erro">{{ erro }}</CaixaAviso>
    </template>

    <!-- 2. Prévia e confirmação -->
    <template v-else>
      <BarraDeFontes :fontes="previa.fontes.value" :anime="ehAnime(midia)" @somar="somarFonte" @tirar="tirarFonte" />
      <TopoDaPrevia v-model:estudio="estudio" :fonte="null" :estudios-da-pagina="estudiosDaPagina" :respostas="respostasDublanet" :anilist="avisoAnilist" />
      <!-- o ano de cada versão; nas que vêm sem, você digita (utils/anoDasVersoes.js) -->
      <AnoDasVersoes v-model:anos="previa.anos.value" :versoes="previa.versoes.value" />
      <CaixaAviso v-if="nadaNovo" class="m-t-default" titulo="Nada novo nesta página">Tudo o que ela traz já está cadastrado.</CaixaAviso>
      <CaixaAviso v-if="limite" class="m-t-default" :tipo="limite.passou ? 'erro' : 'atencao'" :titulo="limite.titulo">{{ limite.texto }}</CaixaAviso>

      <div class="previa-topo">
        <span>{{ selecionadas.length }} de {{ selecionaveis }} selecionados</span>
        <button v-if="semMudanca" class="btn-link p-0" type="button" :aria-pressed="mostrarIguais" @click="mostrarIguais = !mostrarIguais">
          {{ mostrarIguais ? 'Esconder' : 'Mostrar' }} {{ semMudanca }} sem mudança
        </button>
      </div>

      <!-- as seções (utils/previaUnica.js): o que muda, o que ficou sem ator e, a pedido, o que já está igual -->
      <div v-if="blocos.length" class="previa">
        <template v-for="b in blocos" :key="b.id">
        <h3 class="rotulo-caps txt-color-muted txt-size-sx m-0 p-sx">{{ b.titulo }}</h3>
        <LinhaImportacao
          v-for="{ l, grupo } in b.linhas"
          :key="l.id"
          :linha="l"
          :situacao="ROTULO_SITUACAO[l.situacao]"
          :estudio="previa.estudioPadraoDa(l.fonteId) || ''"
          :eh-serie="ehSerie"
          :fontes="seloDasFontes(grupo, l)"
          :conflito="conflitaComCadastrado(l)"
          :diverge="grupo.diverge"
          @update:marcada="l.marcada = $event"
          @usar-sugestao="memoria.usarSugestao(l, $event)"
          @devolver="previa.devolverNaLinha(l, $event)"
        >
          <!-- sem ator no elenco do TMDB: escolher à mão, "Só LOCAL" ou deixar pendente -->
          <template v-if="previa.podeEscolher(l) && (admin || elencoEscolhivel.length)" #default>
            <EscolhaDoAtor
              :linha="l"
              :elenco="elencoEscolhivel"
              :admin="admin"
              :da-anilist="l.fonteId === 'anilist'"
              :escolhendo="escolhendo === l.id"
              :elenco-no-tmdb="elencoNoTmdb"
              @escolher="previa.escolher(l, $event)"
            />
          </template>
        </LinhaImportacao>
        </template>
      </div>

      <!-- vozes adicionais ("Outras vozes"): o admin escolhe quais entram (aba "Vozes adicionais" do Elenco) -->
      <VozesDaPrevia
        v-if="admin && (vozesVisiveis.length || vozesFora.length || buscandoVozes)"
        :vozes="vozesVisiveis"
        :fora="vozesFora"
        :escolhidas="vozesEscolhidas.length"
        :novas="vozesNovas.length"
        :buscando="buscandoVozes"
        @devolver="previa.devolverVoz"
      />
      <CaixaAviso v-else-if="adicionais.length" class="m-t-default">
        {{ adicionais.length }} {{ adicionais.length === 1 ? 'voz adicional' : 'vozes adicionais' }} na página: só o admin importa.
      </CaixaAviso>

      <div class="rodape-modal">
        <!-- o que não veio certo: o caso vai para o admin, com o texto da página -->
        <div class="rodape-modal-extra">
          <MandarCaso :midia="midia" :fonte="fonte" :texto="textoDaPrevia" :linhas="linhas" />
        </div>
        <div class="rodape-modal-botoes">
          <button class="btn-secundario" type="button" :disabled="salvando" @click="voltar">Voltar</button>
          <button class="btn-principal" type="button" :aria-busy="salvando" :disabled="salvando || buscandoVozes || limite?.passou || !gravar.temAlgo.value" @click="gravar.importar">
            {{ gravar.texto.value }}
          </button>
        </div>
      </div>
    </template>
  </ModalBase>
</template>

<style scoped>
button:disabled { opacity: 0.55; cursor: default; }
</style>
