<script setup>
/*
 * "Importar dublagem": escolher a fonte (importar/EscolherFonte.vue), ler e montar a prévia (o motor:
 * services/importarDublagem.js) e gravar o que o admin confirmar. As partes da tela moram em components/importar/.
 */
import Carregando from '@/components/Carregando.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import { fonteDublanet, idDoTopicoDublanet, soLinkDublanet, urlDoTopicoDublanet } from '@/utils/fichaDublanet'
import { useTopicosDublanet } from '@/composables/useTopicosDublanet'
import { ANILIST_NOME, ehAnime, idDoLinkAnime, soLinkAnime } from '@/utils/fichaAnilist'
import { fonteDoAnilist } from '@/services/fontes/anilist'
import { fonteDaWiki } from '@/services/fontes/wiki'
import { ehLinhaSoDePersonagem, pareceNomeDePessoa } from '@/utils/pessoaLocal'
import { dubladorNoTmdb, elencoParaEscolher, entradasDaImportacao, escolherAtor, estudiosUsados, listaDaPendencia, montarLinhas, vozesDaPrevia } from '@/services/importarDublagem'
import { pessoaDaVoz } from '@/utils/vozesAdicionais'
import { numero } from '@/utils/numeros'
import { idDaPendencia, linkElencoNoTmdb, pendenciaDaLinha } from '@/utils/pendenciasDublagem'
import { useContaStore } from '@/stores/conta'
import { registrarEdicaoVista } from '@/utils/paginasAlteradas'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { useUiStore } from '@/stores/ui'
import { buscarNomesLatinos } from '@/services/nomesLatinos'
import LinhaImportacao from '@/components/importar/LinhaImportacao.vue'
import EscolherFonte from '@/components/importar/EscolherFonte.vue'
import TopoDaPrevia from '@/components/importar/TopoDaPrevia.vue'
import EscolhaDoAtor from '@/components/importar/EscolhaDoAtor.vue'
import VozesDaPrevia from '@/components/importar/VozesDaPrevia.vue'
import MandarCaso from '@/components/importar/MandarCaso.vue'
import { useMemoriaDaImportacao } from '@/composables/useMemoriaDaImportacao'
import { atoresDepoisDaImportacao, avisoDoLimite, tamanhoEstimado } from '@/utils/limiteAtores'
import { mudouAlgo, planoDeDesfazer, retratoAntes } from '@/utils/desfazerImportacao'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  midia: { type: Object, default: null },
  pagina: { type: String, default: '' }, // abre direto nesta página (reimportar), sem a busca
  dublanet: { type: Number, default: null }, // abre direto neste tópico do DubLanet (lê a ficha)
})
const emit = defineEmits(['fechar', 'concluido'])

const dublagens = useDublagensStore()
const estudios = useEstudiosStore()
const ui = useUiStore()
const conta = useContaStore()

const etapa = ref('busca')        // busca | previa
const termo = ref('')
const paginas = ref([])
const buscando = ref(false)
const processando = ref(false)
const salvando = ref(false)
const erro = ref('')
/*
 * As fontes em abas (antes, wiki, DubLanet, AniList e "colar" numa lista só, com um link para trocar de modo):
 * a aba de cada fonte mostra só os achados dela, com o total no nome. Ao abrir, se a wiki não achar nada, a
 * aba vai sozinha para a 1ª fonte que achou (até o admin escolher uma).
 */
const abaFonte = ref('wiki')
let escolheuAba = false
const escolherAba = (id) => { escolheuAba = true; abaFonte.value = id; erro.value = '' }
// o "colar" de antes: as funções de baixo continuam usando modoColar (a falha da wiki manda para o colar)
const modoColar = computed({
  get: () => abaFonte.value === 'colar',
  set: (v) => { abaFonte.value = v ? 'colar' : 'wiki' },
})
const textoColado = ref('')

const fonte = ref(null)           // { nome, url, titulo, pageid, revid } da página escolhida
const estudio = ref('')
const linhas = ref([])            // prévia
const adicionais = ref([])
const estudiosDaPagina = ref([])

const selecionadas = computed(() => linhas.value.filter((l) => l.marcada))
/*
 * Linhas sem ator no elenco do TMDB (o elenco de lançamento costuma vir incompleto): o admin
 * guarda como pendência, e a rotina diária grava quando o ator aparecer (utils/pendenciasDublagem.js).
 */
const guardaPendencias = computed(() => Boolean(conta.usuario?.admin))
/*
 * Do AniList não fica pendência: o anime lista centenas de seiyūs de figurante que o TMDB nunca vai
 * pôr no elenco (One Piece: ~218 linhas sem ator) — encheriam pendencias/ e indices/pendencias à toa.
 * A linha sem ator fica para escolher na hora ("quem é no elenco" ou "Só LOCAL").
 */
const daAnilist = computed(() => fonte.value?.nome === ANILIST_NOME)
const pendentes = computed(() => (guardaPendencias.value && !daAnilist.value ? linhas.value.filter((l) => l.situacao === 'sem-ator') : []))
const elencoNoTmdb = computed(() => linkElencoNoTmdb(props.midia?.chave))
/*
 * Escolher à mão o ator de uma linha que não casou ("quem é Kittisak?"): a linha passa a gravar
 * nele e, para o admin, a escolha fica guardada na obra (dublagens/{obra}.escolhas) — a próxima
 * importação da mesma ficha já vem com ela.
 */
const elencoEscolhivel = computed(() => elencoParaEscolher(props.midia))
const escolhendo = ref(null)      // id da linha buscando os dubladores
const existentesDe = (atorId) => dublagens.dubladoresDe(props.midia?.chave, atorId)
// o nome brasileiro do personagem já gravado: a linha com um nome novo da ficha conta como "completa"
const personagemDe = (atorId) => dublagens.personagemDe(props.midia?.chave, atorId)
const podeEscolher = (l) => l.situacao === 'sem-ator' || l.como === 'escolha'
// os nomes latinos do elenco em outro alfabeto, só quando a escolha aparece (1× por pessoa, em cache)
watch(() => props.aberto && linhas.value.some(podeEscolher), (precisa) => {
  if (precisa) buscarNomesLatinos(elencoEscolhivel.value)
}, { immediate: true })

async function escolher(l, valor) {
  // 'local': o ator só do Must Watch (o TMDB não tem no elenco: services/importarDublagem.js → atorLocalDaLinha)
  const ator = valor === 'local' ? 'local' : elencoEscolhivel.value.find((p) => String(p.id) === String(valor)) || null
  escolhendo.value = l.id
  try {
    const nova = await escolherAtor(l, ator, props.midia, existentesDe, personagemDe)
    const i = linhas.value.findIndex((x) => x.id === l.id)
    if (i >= 0) linhas.value.splice(i, 1, nova)
  } catch (e) {
    ui.avisar(`Não deu para usar esse ator (${e?.message || e}).`, { icone: 'aviso' })
  } finally {
    escolhendo.value = null
  }
}

/*
 * O "Só LOCAL" automático (admin): a linha sem ator no elenco do TMDB cujo nome parece de pessoa — 2+ nomes, sem
 * "Locução", "Título", "Narrador"… (utils/pessoaLocal.js → pareceNomeDePessoa) — já vem como o ator só do Must Watch,
 * marcada e com o selo "Só LOCAL automático". Na dúvida a linha fica para escolher, como antes; dá para trocar na escolha.
 */
/*
 * Antes, o "Só o personagem" automático (22/12/2026): a linha que só diz personagem → voz ("Tokomon: Miriam Ficher";
 * utils/pessoaLocal.js → ehLinhaSoDePersonagem) grava a voz no personagem, sem ator — nem um ator falso "Tokomon".
 * Vale antes do "Só LOCAL": "Taichi Yagami / Taichi Yagami" parece pessoa, mas é o personagem.
 */
async function escolherLocaisSozinho() {
  const semAtor = linhas.value.filter((l) => l.situacao === 'sem-ator')
  const soPersonagem = semAtor.filter((l) => ehLinhaSoDePersonagem(l.linha))
  // sem personagem na linha ("Taichi Yagami: Fulano", da ficha colada) não dá para saber se o nome é de gente: fica para escolher
  const locais = semAtor.filter((l) => !soPersonagem.includes(l) && String(l.linha?.personagem || '').trim() && pareceNomeDePessoa(l.linha?.original))
  const alvos = [...soPersonagem.map((l) => [l, 'personagem']), ...locais.map((l) => [l, 'local'])]
  const novas = await Promise.all(alvos.map(([l, tipo]) => escolherAtor(l, tipo, props.midia, existentesDe, personagemDe).catch(() => null)))
  novas.forEach((nova, i) => {
    const [l, tipo] = alvos[i]
    const j = nova ? linhas.value.findIndex((x) => x.id === l.id) : -1
    if (j >= 0) linhas.value.splice(j, 1, { ...nova, [tipo === 'personagem' ? 'personagemAutomatico' : 'localAutomatico']: true })
  })
}

// os nomes aprendidos ("É Gaby Milani?") e as escolhas à mão: a próxima importação lembra (composables/useMemoriaDaImportacao.js)
const memoria = useMemoriaDaImportacao()
const usarSugestao = memoria.usarSugestao

/*
 * "É pessoa": a prévia tirou o nome (papel, título, personagem — utils/classificarNome.js) e o admin discorda.
 * Na linha, a voz entra como nova; nas vozes adicionais, entra marcada. O nome fica aprendido.
 */
async function devolverNaLinha(l, fora) {
  const original = l.linha?.dubladores?.find((d) => d.nome === fora.nome || String(d.nome).includes(fora.nome)) || { nome: fora.nome }
  const d = await dubladorNoTmdb({ ...original, nome: fora.nome }, [], { forcar: true })
  l.desativados = (l.desativados || []).filter((x) => x !== fora)
  l.dubladores = [...(l.dubladores || []), d]
  if (!l.existentes?.some((e) => e.nome === d.nome)) l.novos = [...(l.novos || []), d]
  if (l.situacao === 'igual') l.situacao = 'soma'
  l.marcada = true
  memoria.devolverNome(fora.nome, d)
}
async function devolverVoz(fora) {
  const d = await dubladorNoTmdb({ nome: fora.nome }, [], { forcar: true })
  vozesFora.value = vozesFora.value.filter((x) => x !== fora)
  vozes.value = [...vozes.value, { id: d.id || null, local: d.local || null, nome: d.nome, foto: d.foto || null, origem: 'ficha', marcada: true, ja: false }]
  memoria.devolverNome(fora.nome, d)
}

/*
 * Vozes adicionais ("Outras vozes" da ficha, "Vozes adicionais" da wiki): o admin vê os nomes já
 * ligados a um dublador e escolhe quais entram (utils/vozesAdicionais.js). Quem já está na obra
 * aparece marcado e não conta de novo.
 */
const vozes = ref([]) // [{ id, local, nome, foto, corrigidoDe, origem, marcada, ja, confira }]
const vozesFora = ref([]) // os nomes que a prévia tirou: [{ nome, motivo }] ("É pessoa" devolve)
const buscandoVozes = ref(false)
const vozesEscolhidas = computed(() => vozes.value.filter((v) => v.marcada && !v.ja))
async function lerVozes(nomes, origem, notas = {}, personagens = []) {
  vozes.value = []
  vozesFora.value = []
  if (!guardaPendencias.value || !nomes?.length) return
  buscandoVozes.value = true
  try {
    const ja = new Set(dublagens.vozesDe(props.midia?.chave).map(pessoaDaVoz))
    const lidas = await vozesDaPrevia(nomes.slice(0, 80), origem, notas, { personagens })
    vozes.value = lidas.map((v) => ({ ...v, ja: ja.has(pessoaDaVoz(v)), marcada: true }))
    vozesFora.value = lidas.fora || []
  } finally {
    buscandoVozes.value = false
  }
}

const textoImportar = computed(() => {
  if (salvando.value) return 'Importando…'
  if (!selecionadas.value.length && pendentes.value.length) return `Guardar ${pendentes.value.length} pendente${pendentes.value.length === 1 ? '' : 's'}`
  if (!selecionadas.value.length && vozesEscolhidas.value.length) return `Importar ${vozesEscolhidas.value.length} ${vozesEscolhidas.value.length === 1 ? 'voz adicional' : 'vozes adicionais'}`
  return `Importar ${selecionadas.value.length}`
})
// o limite da obra (utils/limiteAtores.js): o TAMANHO do documento (1 MB); a prévia avisa antes de a gravação falhar
const limite = computed(() => {
  if (etapa.value !== 'previa') return null
  const gravados = dublagens.dados?.[props.midia?.chave] || {}
  const atuais = Object.keys(gravados)
  const entram = selecionadas.value.map((l) => l.ator?.id).filter(Boolean)
  const saem = selecionadas.value.flatMap((l) => l.substitui || [])
  const novos = entram.filter((id) => !(String(id) in gravados)).length
  return avisoDoLimite({ atores: atoresDepoisDaImportacao(atuais, entram, saem), bytes: tamanhoEstimado(gravados, novos) })
})
// as linhas que não mudam nada (já cadastradas iguais) ficam escondidas: só aparecem a pedido
const mostrarIguais = ref(false)
const iguais = computed(() => linhas.value.filter((l) => l.situacao === 'igual').length)
const linhasVisiveis = computed(() => (mostrarIguais.value ? linhas.value : linhas.value.filter((l) => l.situacao !== 'igual')))
const vozesNovas = computed(() => vozes.value.filter((v) => !v.ja))
const vozesVisiveis = computed(() => (mostrarIguais.value ? vozes.value : vozesNovas.value))
const semMudanca = computed(() => iguais.value + vozes.value.length - vozesNovas.value.length) // linhas iguais + vozes adicionais que já estão
const nadaNovo = computed(() => etapa.value === 'previa' && !linhas.value.some((l) => l.situacao === 'novo' || l.situacao === 'soma'))

// os tópicos do DubLanet do título (utils/indiceDublanet.js)
const { topicos: topicosDublanet, procurar: procurarTopicos } = useTopicosDublanet(computed(() => props.midia))


async function buscarPaginas(inicial = false) {
  erro.value = ''
  buscando.value = true
  try {
    // na abertura, a fonte tenta também o título original quando o traduzido não acha nada (services/fontes/wiki.js)
    const achadas = await fonteDaWiki.procurar(props.midia, { termo: termo.value, inicial })
    paginas.value = achadas
  } catch {
    erro.value = 'Não foi possível acessar a wiki agora. Você pode colar o código da página.'
    modoColar.value = true
  } finally {
    buscando.value = false
  }
}

async function escolherPagina(pagina) {
  processando.value = true
  erro.value = ''
  try {
    const lida = await fonteDaWiki.ler({ titulo: pagina.titulo })
    await montarPrevia(lida.texto, lida.fonte)
    // reimportando e a página não trouxe nada novo: a mudança não foi na dublagem, a edição já foi vista
    if (props.pagina && nadaNovo.value) registrarEdicaoVista(props.midia?.chave, fonte.value?.revid)
  } catch {
    erro.value = 'Não foi possível abrir essa página. Tente de novo ou cole o código dela.'
  } finally {
    processando.value = false
  }
}

/*
 * Texto colado: a ficha (ou o código da página da wiki), ou só o link de um tópico do DubLanet —
 * aí o servidor busca a ficha do tópico (functions/dublanet.js). Ficha colada com o link do
 * DubLanet junto: o crédito da obra vai para o tópico (utils/fichaDublanet.js).
 */
const respostasDublanet = ref([]) // as respostas do tópico depois da ficha (correções), para conferir
async function usarTextoColado() {
  const texto = textoColado.value.trim()
  if (!texto) return
  processando.value = true
  erro.value = ''
  respostasDublanet.value = []
  if (soLinkAnime(texto)) {
    processando.value = false
    return usarAnimeAnilist(idDoLinkAnime(texto))
  }
  try {
    const tid = idDoTopicoDublanet(texto)
    if (tid && soLinkDublanet(texto)) {
      let r
      try {
        r = await (await import('@/services/fontes/dublanet')).fonteDoDublanet.ler({ tid })
      } catch (e) {
        erro.value = `Não deu para ler o DubLanet (${e?.message || e}). Copie o texto da ficha no tópico e cole aqui.`
        return
      }
      respostasDublanet.value = r.respostas || []
      await montarPrevia(r.texto, r.fonte, 'dublanet')
      return
    }
    // o link no meio do texto não é linha de elenco: sai antes de ler
    const semLink = tid ? texto.split('\n').filter((l) => !/dublanet\.com\.br/i.test(l)).join('\n') : texto
    await montarPrevia(semLink, tid ? fonteDublanet(tid) : null, tid ? 'dublanet' : 'ficha')
  } finally {
    processando.value = false
  }
}

/* o tópico do DubLanet (do índice ou do topo do título): o mesmo caminho do link colado */
function usarTopicoDublanet(tid) {
  textoColado.value = urlDoTopicoDublanet(tid)
  return usarTextoColado()
}

/*
 * AniList (utils/fichaAnilist.js): os dubladores de anime em português. No anime japonês, a busca
 * mostra os animes achados (1 pedido); escolher um, ou colar o link do AniList/MyAnimeList, lê os
 * personagens (25 por pedido, 1 a cada 2 s: services/anilist.js) e segue pela mesma prévia.
 */
const candidatosAnilist = ref([])
const progressoAnilist = ref('')
const avisoAnilist = ref(null) // { personagens, linhas, portugal } do anime lido
async function procurarAnilist() {
  candidatosAnilist.value = []
  try {
    // só anime japonês (a fonte confere): services/fontes/anilist.js
    candidatosAnilist.value = await fonteDoAnilist.procurar(props.midia)
  } catch (e) {
    console.warn('[Must Watch] AniList indisponível:', e?.message || e)
  }
}
async function usarAnimeAnilist(alvo) {
  if (!alvo || processando.value) return
  processando.value = true
  erro.value = ''
  progressoAnilist.value = 'Lendo os personagens no AniList…'
  try {
    const r = await fonteDoAnilist.ler(alvo, {
      aoAvancar: (n) => { progressoAnilist.value = `Lendo os personagens no AniList… ${numero(n)}` },
    })
    if (!r) { erro.value = 'Esse anime não está no AniList. Confira o link.'; return }
    if (!r.linhas) { erro.value = `O AniList não tem dubladores brasileiros para ${r.titulo || 'esse anime'}.`; return }
    progressoAnilist.value = 'Procurando os dubladores no TMDB…'
    // muitas linhas (anime longo): sem a busca de cada ator fora do elenco no TMDB (centenas de consultas)
    await montarPrevia(r.texto, r.fonte, 'anilist', { foraDoElenco: false })
    if (etapa.value === 'previa') avisoAnilist.value = r
  } catch (e) {
    erro.value = `Não deu para ler o AniList (${e?.message || e}). Tente de novo em 1 minuto.`
  } finally {
    processando.value = false
    progressoAnilist.value = ''
  }
}

const ABAS_FONTE = computed(() => [
  { id: 'wiki', rotulo: 'Wiki', total: buscando.value ? null : paginas.value.length },
  { id: 'dublanet', rotulo: 'DubLanet', total: topicosDublanet.value.length },
  // AniList: só no anime japonês (é onde a busca acontece) ou quando achou algo
  ...(ehAnime(props.midia) || candidatosAnilist.value.length ? [{ id: 'anilist', rotulo: 'AniList', total: candidatosAnilist.value.length }] : []),
  { id: 'colar', rotulo: 'Colar' },
])
// a wiki não achou nada: vai para a 1ª fonte que achou (sem passar por cima da escolha do admin)
watch([buscando, () => topicosDublanet.value.length, () => candidatosAnilist.value.length], () => {
  if (escolheuAba || buscando.value || paginas.value.length || abaFonte.value !== 'wiki') return
  if (topicosDublanet.value.length) abaFonte.value = 'dublanet'
  else if (candidatosAnilist.value.length) abaFonte.value = 'anilist'
})

const ehSerie = computed(() => props.midia?.tipo === 'serie')

const textoDaPrevia = ref('') // o texto lido, para o "Mandar o caso" (importar/MandarCaso.vue)
const porIdentificar = ref([]) // atores que a wiki marca "Por identificar" (sem dublador ainda)
const fichaDublagem = ref(null) // direção, tradução e mídia lidas da página/ficha

async function montarPrevia(wikitexto, fonteEscolhida, origem = 'ficha', { foraDoElenco = true } = {}) {
  textoDaPrevia.value = wikitexto
  avisoAnilist.value = null
  // o admin: as escolhas à mão de importações anteriores desta obra (1 leitura)
  const escolhas = guardaPendencias.value
    ? await import('@/repositorios/dublagens/pendencias').then((m) => m.lerEscolhas(props.midia?.chave)).catch(() => ({}))
    : {}
  const resultado = await montarLinhas(wikitexto, props.midia, existentesDe, { escolhas, origem, personagemDe, foraDoElenco })
  if (!resultado.linhas.length && !resultado.adicionais?.length) {
    erro.value = 'Não encontrei dubladores no texto. Na ficha, use uma linha por ator: "Ator: Dublador".'
    return
  }
  linhas.value = resultado.linhas
  if (guardaPendencias.value) await escolherLocaisSozinho()
  adicionais.value = resultado.adicionais || []
  await lerVozes(adicionais.value, origem, resultado.notasAdicionais, resultado.personagens)
  // estúdio padrão: o do infobox quando é um só (colunas por estúdio já vêm preenchidas)
  estudio.value = resultado.estudios.length === 1 ? resultado.estudios[0] : ''
  estudiosDaPagina.value = resultado.estudios
  fichaDublagem.value = resultado.ficha || null
  porIdentificar.value = resultado.porIdentificar || [] // a wiki diz "Por identificar": o ator fica marcado
  fonte.value = fonteEscolhida
  mostrarIguais.value = false
  etapa.value = 'previa'
}

const ROTULO_SITUACAO = {
  novo: 'Novo',
  igual: 'Já cadastrado',
  soma: 'Completa o atual',
  'sem-ator': 'Sem ator',
}

/*
 * As linhas sem ator viram pendência; as que agora casaram saem dela (a pendência de uma
 * importação anterior resolvida por esta). Falhar aqui não desfaz a importação. → quantas ficaram
 */
async function guardarPendencias(padrao) {
  if (!guardaPendencias.value || !props.midia?.chave) return 0
  try {
    const novos = (await Promise.all(pendentes.value.map(async (l) => pendenciaDaLinha(l, await listaDaPendencia(l, props.midia, padrao))))).filter(Boolean)
    for (const nome of estudiosUsados(novos.map((n) => ({ novos: n.lista })), padrao)) await estudios.adicionar(nome)
    const resolvidos = linhas.value.filter((l) => l.ator).map((l) => idDaPendencia(l.linha)).filter(Boolean)
    const { guardarPendencias: gravarPendencias } = await import('@/repositorios/dublagens/pendencias')
    await gravarPendencias(props.midia, novos, resolvidos)
    return novos.length
  } catch (erro) {
    console.warn('[Must Watch] Pendências da importação não foram guardadas:', erro?.message || erro)
    return 0
  }
}

async function importar() {
  if ((!selecionadas.value.length && !pendentes.value.length && !vozesEscolhidas.value.length) || salvando.value) return
  salvando.value = true
  const padrao = estudio.value.trim() || null
  const chave = props.midia?.chave
  // as vozes adicionais escolhidas, somadas às da obra (na versão da ficha importada)
  const opcoesVozes = { vozes: vozesEscolhidas.value, vozesAtuais: dublagens.vozesDe(chave) }

  const midiaAgora = props.midia
  const retratoDe = (entradasDaVez) => retratoAntes(chave, entradasDaVez, {
    dubladoresDe: dublagens.dubladoresDe, vozes: dublagens.vozesDe(chave), ficha: dublagens.fichaDe(chave), revisao: dublagens.revisaoDe(chave),
  })

  // nenhuma linha nova: só pendências e/ou vozes adicionais
  if (!selecionadas.value.length) {
    const retrato = retratoDe([])
    const guardadas = pendentes.value.length ? await guardarPendencias(padrao) : 0
    const { vozesAdicionais } = entradasDaImportacao([], padrao, fichaDublagem.value, dublagens.fichaDe(chave), opcoesVozes)
    const vozesOk = vozesAdicionais ? await dublagens.salvarVozesAdicionais(chave, vozesAdicionais, props.midia || {}).catch(() => false) : false
    salvando.value = false
    const partes = [vozesOk && `${vozesEscolhidas.value.length} ${vozesEscolhidas.value.length === 1 ? 'voz adicional' : 'vozes adicionais'} ✓`, guardadas && avisoPendentes(guardadas)].filter(Boolean)
    emit('concluido', { importados: 0, total: 0, aviso: partes.join(' · ') || 'Não deu para gravar agora.', desfazer: vozesOk ? desfazerCom(retrato, midiaAgora) : null })
    return
  }

  // cadastra na lista do seletor todos os estúdios que serão usados
  for (const nome of estudiosUsados(selecionadas.value, padrao)) await estudios.adicionar(nome)

  // tudo num lote só: cada documento é gravado uma única vez; a ficha soma à que a obra já tem
  const { entradas, ficha, vozesAdicionais } = entradasDaImportacao(selecionadas.value, padrao, fichaDublagem.value, dublagens.fichaDe(chave), opcoesVozes)
  // o "Só LOCAL" antigo que virou o ator do TMDB: as vozes já foram para ele (existentes), o local sai
  const locaisQueSaem = selecionadas.value.flatMap((l) => (l.substitui || []).map((id) => ({ ator: { id, nome: l.linha.original, personagem: l.linha.personagem || null }, lista: [] })))
  // o AniList não troca o crédito que a obra já tem (a wiki pede o crédito: CC BY-SA); o dele aparece
  // pela origem de cada dublador (CreditoDublagem.vue)
  const gravarFonte = fonte.value && !(fonte.value.nome === ANILIST_NOME && dublagens.fonteDe(chave))
  const retrato = retratoDe([...entradas, ...locaisQueSaem])
  const r = await dublagens.definirLote(
    chave,
    [...entradas, ...locaisQueSaem],
    props.midia,
    // com a prévia na tela, quem importa confere: a dublagem já entra como conferida
    { ...(gravarFonte ? { fonte: fonte.value } : {}), ...(ficha ? { ficha } : {}), ...(vozesAdicionais ? { vozesAdicionais } : {}), ...(porIdentificar.value.length ? { porIdentificar: porIdentificar.value } : {}), revisao: 'conferida' },
  )

  const ok = r === true || Boolean(r?.ok)
  if (ok) await Promise.all([guardaPendencias.value && memoria.lembrarEscolhas(chave, selecionadas.value), memoria.aprenderNomes()])
  const guardadas = ok ? await guardarPendencias(padrao) : 0
  salvando.value = false
  // reimportou: esta edição da página já foi vista (Auditoria → Páginas que mudaram)
  if (ok && fonte.value?.revid) registrarEdicaoVista(props.midia?.chave, fonte.value.revid)
  const total = entradas.length
  // aviso: o editor (pedido ao admin, obras que faltam hoje ou o limite do dia); ou as pendências
  const aviso = r?.aviso || (guardadas ? `${total} ${total === 1 ? 'importada' : 'importadas'} ✓ · ${avisoPendentes(guardadas)}` : null)
  // o editor manda pedido ao admin (r.aviso): não há o que desfazer daqui
  emit('concluido', { importados: ok ? total : 0, total, aviso, desfazer: ok && !r?.aviso ? desfazerCom(retrato, midiaAgora) : null })
}

/*
 * Desfazer (utils/desfazerImportacao.js): o retrato de antes, gravado de volta pelo mesmo caminho da importação.
 * Vai no "concluido" como função; o aviso mostra o botão por 6 s (stores/ui.js → avisar({ desfazer })).
 */
function desfazerCom(retrato, midia) {
  return async () => {
    const chave = retrato.chave
    const { entradas, extras } = planoDeDesfazer(retrato)
    let ok = true
    if (entradas.length) {
      const r = await dublagens.definirLote(chave, entradas, midia, extras).catch(() => false)
      ok = r === true || Boolean(r?.ok)
    }
    if (mudouAlgo(retrato.vozes, dublagens.vozesDe(chave))) ok = (await dublagens.salvarVozesAdicionais(chave, retrato.vozes, midia).catch(() => false)) && ok
    if (mudouAlgo(retrato.ficha, dublagens.fichaDe(chave))) ok = (await dublagens.salvarFicha(chave, retrato.ficha || { versoes: [] }, midia).catch(() => false)) && ok
    ui.avisar(ok ? 'Importação desfeita ✓' : 'Não deu para desfazer tudo: confira a aba Elenco')
  }
}

const avisoPendentes = (n) => `${n} ${n === 1 ? 'fica pendente' : 'ficam pendentes'} até o ator aparecer no TMDB`

// immediate: o modal baixa no primeiro uso e já monta aberto (sem isso, a 1ª abertura vinha sem a busca).
// Fica no FIM do setup: o immediate roda na hora e chama funções que usam refs declaradas acima
// (aberto direto no tópico do DubLanet → usarTextoColado → respostasDublanet); no meio do setup,
// "Cannot access … before initialization".
watch(() => props.aberto, (v) => {
  if (!v) return
  etapa.value = 'busca'
  erro.value = ''
  abaFonte.value = 'wiki'
  escolheuAba = false
  memoria.esquecer()
  textoColado.value = ''
  paginas.value = []
  linhas.value = []
  fonte.value = null
  avisoAnilist.value = null
  candidatosAnilist.value = []
  termo.value = props.midia?.titulo || ''
  if (props.pagina) escolherPagina({ titulo: props.pagina })
  else if (props.dublanet) usarTopicoDublanet(props.dublanet)
  else {
    buscarPaginas(true)
    procurarTopicos() // a sugestão do DubLanet ao lado da busca da wiki (utils/indiceDublanet.js)
    procurarAnilist() // anime japonês: os animes do AniList
  }
}, { immediate: true })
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
        :abas="ABAS_FONTE"
        :paginas="paginas"
        :topicos="topicosDublanet"
        :candidatos="candidatosAnilist"
        :buscando="buscando"
        :processando="processando"
        @update:aba="escolherAba"
        @buscar="buscarPaginas()"
        @pagina="escolherPagina"
        @topico="usarTopicoDublanet"
        @anime="usarAnimeAnilist"
        @colar="usarTextoColado"
      />
      <Carregando v-if="processando" class="m-t-default" :texto="progressoAnilist || 'Lendo a fonte e procurando os dubladores no TMDB…'" />
      <CaixaAviso v-if="erro" class="m-t-default" tipo="erro">{{ erro }}</CaixaAviso>
    </template>

    <!-- 2. Prévia e confirmação -->
    <template v-else>
      <TopoDaPrevia v-model:estudio="estudio" :fonte="fonte" :estudios-da-pagina="estudiosDaPagina" :respostas="respostasDublanet" :anilist="avisoAnilist" />
      <CaixaAviso v-if="nadaNovo" class="m-t-default" titulo="Nada novo nesta página">Tudo o que ela traz já está cadastrado.</CaixaAviso>
      <CaixaAviso v-if="limite" class="m-t-default" :tipo="limite.passou ? 'erro' : 'atencao'" :titulo="limite.titulo">{{ limite.texto }}</CaixaAviso>

      <div class="previa-topo">
        <span>{{ selecionadas.length }} de {{ linhas.length - iguais }} selecionados</span>
        <button v-if="semMudanca" class="btn-link p-0" type="button" :aria-pressed="mostrarIguais" @click="mostrarIguais = !mostrarIguais">
          {{ mostrarIguais ? 'Esconder' : 'Mostrar' }} {{ semMudanca }} sem mudança
        </button>
      </div>

      <div v-if="linhasVisiveis.length" class="previa">
        <LinhaImportacao
          v-for="l in linhasVisiveis"
          :key="l.id"
          :linha="l"
          :situacao="ROTULO_SITUACAO[l.situacao]"
          :estudio="estudio"
          :eh-serie="ehSerie"
          @update:marcada="l.marcada = $event"
          @usar-sugestao="usarSugestao(l, $event)"
          @devolver="devolverNaLinha(l, $event)"
        >
          <!-- sem ator no elenco do TMDB: escolher à mão, "Só LOCAL" ou deixar pendente -->
          <template v-if="podeEscolher(l) && (guardaPendencias || elencoEscolhivel.length)" #default>
            <EscolhaDoAtor
              :linha="l"
              :elenco="elencoEscolhivel"
              :admin="guardaPendencias"
              :da-anilist="daAnilist"
              :escolhendo="escolhendo === l.id"
              :elenco-no-tmdb="elencoNoTmdb"
              @escolher="escolher(l, $event)"
            />
          </template>
        </LinhaImportacao>
      </div>

      <!-- vozes adicionais ("Outras vozes"): o admin escolhe quais entram (aba "Vozes adicionais" do Elenco) -->
      <VozesDaPrevia
        v-if="guardaPendencias && (vozesVisiveis.length || vozesFora.length || buscandoVozes)"
        :vozes="vozesVisiveis"
        :fora="vozesFora"
        :escolhidas="vozesEscolhidas.length"
        :novas="vozesNovas.length"
        :buscando="buscandoVozes"
        @devolver="devolverVoz"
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
          <button class="btn-secundario" type="button" :disabled="salvando" @click="etapa = 'busca'">Voltar</button>
          <button class="btn-principal" type="button" :aria-busy="salvando" :disabled="salvando || buscandoVozes || limite?.passou || (!selecionadas.length && !pendentes.length && !vozesEscolhidas.length)" @click="importar">
            {{ textoImportar }}
          </button>
        </div>
      </div>
    </template>
  </ModalBase>
</template>

<style scoped>
button:disabled { opacity: 0.55; cursor: default; }
</style>
