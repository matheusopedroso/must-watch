<script setup>
import Carregando from '@/components/Carregando.vue'
import IconeApp from '@/components/IconeApp.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import SeletorEstudio from '@/components/SeletorEstudio.vue'
import { WIKI_NOME } from '@/utils/fontes'
import { fonteDublanet, idDoTopicoDublanet, soLinkDublanet, urlDoTopicoDublanet } from '@/utils/fichaDublanet'
import { useTopicosDublanet } from '@/composables/useTopicosDublanet'
import { ANILIST_NOME, ehAnime, fonteAnilist, idDoLinkAnime, rotuloDoCandidato, soLinkAnime } from '@/utils/fichaAnilist'
import { buscarPaginasWiki, fonteDaPagina, obterWikitexto } from '@/services/dublagemWiki/api'
import { elencoParaEscolher, entradasDaImportacao, escolherAtor, estudiosUsados, listaDaPendencia, montarLinhas, vozesDaPrevia } from '@/services/importarDublagem'
import { pessoaDaVoz } from '@/utils/vozesAdicionais'
import { numero } from '@/utils/numeros'
import { idDaPendencia, linkElencoNoTmdb, pendenciaDaLinha } from '@/utils/pendenciasDublagem'
import { useContaStore } from '@/stores/conta'
import { registrarEdicaoVista } from '@/utils/paginasAlteradas'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { montarCasoImportacao } from '@/utils/casoImportacao'
import { useUiStore } from '@/stores/ui'
import { buscarNomesLatinos, nomeLatinoDe } from '@/services/nomesLatinos'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import LinhaImportacao from '@/components/importar/LinhaImportacao.vue'
import { mesmoDublador } from '@/utils/listaImportacao'
import { atoresDepoisDaImportacao, avisoDoLimite } from '@/utils/limiteAtores'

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
const modoColar = ref(false)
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
// "Vita Kornienko (Виталия Корниенко) — Buratino": o nome latino primeiro, que é o que a wiki escreve
const rotuloDoAtor = (p) => {
  const latino = nomeLatinoDe(p)
  return [latino ? `${latino} (${p.nome})` : p.nome, p.personagem].filter(Boolean).join(' — ')
}
const podeEscolher = (l) => l.situacao === 'sem-ator' || l.como === 'escolha'
// os nomes latinos do elenco em outro alfabeto, só quando a escolha aparece (1× por pessoa, em cache)
watch(() => props.aberto && linhas.value.some(podeEscolher), (precisa) => {
  if (precisa) buscarNomesLatinos(elencoEscolhivel.value)
}, { immediate: true })
// o bloco de escolha fica dentro do <label> da linha: tocar no texto não marca a caixa
const naoMarcar = (e) => { if (!e.target.closest('a, select')) e.preventDefault() }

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

/* as escolhas à mão desta importação, para a próxima lembrar (só o admin grava na obra) */
/*
 * "É Gaby Milani?": o nome da ficha ia virar pessoa nova, mas parece alguém do app escrito de outro
 * jeito (utils/dubladorParecido.js → sugestaoDeMesmaPessoa). Aceitar troca a voz da linha por essa
 * pessoa e, ao importar, o nome fica aprendido: a próxima importação já vai direto para ela.
 */
const aprendidos = new Map() // nome da ficha → { id, local, nome }
function usarSugestao(l, d) {
  const s = d.sugestao
  if (!s) return
  const original = d.corrigidoDe || d.nome
  Object.assign(d, { id: s.id, local: s.local || null, nome: s.nome, foto: s.foto || d.foto || null, corrigidoDe: original, sugestao: null })
  aprendidos.set(original, { id: s.id || null, local: s.local || null, nome: s.nome })
  // já era a voz cadastrada deste ator: não entra de novo (a linha só completa o que faltar)
  if (l.existentes?.some((e) => mesmoDublador(e, d))) l.novos = (l.novos || []).filter((x) => x !== d)
}
async function aprenderNomes() {
  if (!aprendidos.size) return
  try {
    const [{ salvarApelidoDublagem }, { normalizarNome }] = await Promise.all([import('@/repositorios/pessoas'), import('@/services/dublagemWiki/marcacao')])
    await Promise.all([...aprendidos].map(([nome, pessoa]) => salvarApelidoDublagem(normalizarNome(nome), pessoa)))
  } catch (erro) {
    console.warn('[Must Watch] O nome não ficou aprendido para a próxima importação:', erro?.message || erro)
  }
  aprendidos.clear()
}

async function lembrarEscolhas() {
  if (!guardaPendencias.value) return
  const mapa = Object.fromEntries(selecionadas.value
    .filter((l) => l.como === 'escolha' && (l.jeito === 'manual' || l.jeito === 'local') && l.ator?.id)
    .map((l) => [idDaPendencia(l.linha), l.ator.soNoApp ? String(l.ator.id) : Number(l.ator.id)])
    .filter(([id]) => id))
  if (!Object.keys(mapa).length) return
  try {
    // a função daqui também se chama lembrarEscolhas: a do banco entra como gravarEscolhas
    const { lembrarEscolhas: gravarEscolhas } = await import('@/repositorios/dublagens/pendencias')
    await gravarEscolhas(props.midia?.chave, mapa)
  } catch (erro) {
    console.warn('[Must Watch] A escolha do ator não ficou guardada para a próxima importação:', erro?.message || erro)
  }
}

/*
 * Vozes adicionais ("Outras vozes" da ficha, "Vozes adicionais" da wiki): o admin vê os nomes já
 * ligados a um dublador e escolhe quais entram (utils/vozesAdicionais.js). Quem já está na obra
 * aparece marcado e não conta de novo.
 */
const vozes = ref([]) // [{ id, local, nome, foto, corrigidoDe, origem, marcada, ja }]
const buscandoVozes = ref(false)
const vozesEscolhidas = computed(() => vozes.value.filter((v) => v.marcada && !v.ja))
async function lerVozes(nomes, origem) {
  vozes.value = []
  if (!guardaPendencias.value || !nomes?.length) return
  buscandoVozes.value = true
  try {
    const ja = new Set(dublagens.vozesDe(props.midia?.chave).map(pessoaDaVoz))
    vozes.value = (await vozesDaPrevia(nomes.slice(0, 80), origem)).map((v) => ({ ...v, ja: ja.has(pessoaDaVoz(v)), marcada: true }))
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
// o limite de atores por obra do banco (utils/limiteAtores.js): a prévia avisa antes de a gravação falhar
const limite = computed(() => {
  if (etapa.value !== 'previa') return null
  const atuais = Object.keys(dublagens.dados?.[props.midia?.chave] || {})
  const entram = selecionadas.value.map((l) => l.ator?.id).filter(Boolean)
  const saem = selecionadas.value.flatMap((l) => l.substitui || [])
  return avisoDoLimite(atoresDepoisDaImportacao(atuais, entram, saem))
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
    let achadas = await buscarPaginasWiki(termo.value)
    // na abertura, tenta também o título original quando o traduzido não acha nada
    const original = props.midia?.tituloOriginal
    if (inicial && !achadas.length && original && original !== termo.value) {
      achadas = await buscarPaginasWiki(original)
    }
    paginas.value = achadas
    if (!achadas.length) erro.value = 'Nenhuma página encontrada. Tente outro nome ou cole o código da página.'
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
    const lida = await obterWikitexto(pagina.titulo)
    await montarPrevia(lida.wikitexto, fonteDaPagina(lida))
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
        r = await (await import('@/repositorios/dublanet')).buscarFichaDublanet(tid)
      } catch (e) {
        erro.value = `Não deu para ler o DubLanet (${e?.message || e}). Copie o texto da ficha no tópico e cole aqui.`
        return
      }
      respostasDublanet.value = r.respostas || []
      await montarPrevia(r.ficha, fonteDublanet(tid, r.titulo), 'dublanet')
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
  modoColar.value = true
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
  if (!ehAnime(props.midia)) return
  try {
    const { buscarAnimesNoAnilist } = await import('@/services/anilist')
    candidatosAnilist.value = await buscarAnimesNoAnilist(props.midia)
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
    const { lerFichaDoAnilist } = await import('@/services/anilist')
    const r = await lerFichaDoAnilist(alvo, {
      aoAvancar: (n) => { progressoAnilist.value = `Lendo os personagens no AniList… ${numero(n)}` },
    })
    if (!r) { erro.value = 'Esse anime não está no AniList. Confira o link.'; return }
    if (!r.linhas) { erro.value = `O AniList não tem dubladores brasileiros para ${r.titulo || 'esse anime'}.`; return }
    progressoAnilist.value = 'Procurando os dubladores no TMDB…'
    // muitas linhas (anime longo): sem a busca de cada ator fora do elenco no TMDB (centenas de consultas)
    await montarPrevia(r.texto, fonteAnilist(r.id, r.titulo), 'anilist', { foraDoElenco: false })
    if (etapa.value === 'previa') avisoAnilist.value = r
  } catch (e) {
    erro.value = `Não deu para ler o AniList (${e?.message || e}). Tente de novo em 1 minuto.`
  } finally {
    processando.value = false
    progressoAnilist.value = ''
  }
}

const ehSerie = computed(() => props.midia?.tipo === 'serie')

/*
 * "Algo errado nesta página? Mandar o caso": o texto da página (ou da ficha colada), as linhas
 * sem ator e uma nota vão para os Relatos do admin (utils/casoImportacao.js). Nada é importado.
 */
const textoDaPrevia = ref('')
const casoAberto = ref(false)
const notaCaso = ref('')
const enviandoCaso = ref(false)
async function mandarCaso() {
  if (enviandoCaso.value) return
  enviandoCaso.value = true
  try {
    const { enviarCasoImportacao } = await import('@/repositorios/relatos')
    const { texto, caso } = montarCasoImportacao({ midia: props.midia, fonte: fonte.value, wikitexto: textoDaPrevia.value, linhas: linhas.value, nota: notaCaso.value })
    const rota = props.midia?.tipo && props.midia?.id ? `/titulo/${props.midia.tipo}/${props.midia.id}` : ''
    const ok = await enviarCasoImportacao({ texto, caso, contexto: { rota, tela: `Importar: ${props.midia?.titulo || ''}`, versao: __APP_VERSAO__ } })
    if (!ok) throw new Error('sem conexão')
    casoAberto.value = false
    ui.avisar('Caso enviado ✓ Obrigado!')
  } catch (erro) {
    ui.avisar(`Não deu para enviar o caso (${erro?.message || erro})`)
  } finally {
    enviandoCaso.value = false
  }
}
const porIdentificar = ref([]) // atores que a wiki marca "Por identificar" (sem dublador ainda)
const fichaDublagem = ref(null) // direção, tradução e mídia lidas da página/ficha

async function montarPrevia(wikitexto, fonteEscolhida, origem = 'ficha', { foraDoElenco = true } = {}) {
  textoDaPrevia.value = wikitexto
  avisoAnilist.value = null
  casoAberto.value = false
  notaCaso.value = ''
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
  adicionais.value = resultado.adicionais || []
  await lerVozes(adicionais.value, origem)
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

  // nenhuma linha nova: só pendências e/ou vozes adicionais
  if (!selecionadas.value.length) {
    const guardadas = pendentes.value.length ? await guardarPendencias(padrao) : 0
    const { vozesAdicionais } = entradasDaImportacao([], padrao, fichaDublagem.value, dublagens.fichaDe(chave), opcoesVozes)
    const vozesOk = vozesAdicionais ? await dublagens.salvarVozesAdicionais(chave, vozesAdicionais, props.midia || {}).catch(() => false) : false
    salvando.value = false
    const partes = [vozesOk && `${vozesEscolhidas.value.length} ${vozesEscolhidas.value.length === 1 ? 'voz adicional' : 'vozes adicionais'} ✓`, guardadas && avisoPendentes(guardadas)].filter(Boolean)
    emit('concluido', { importados: 0, total: 0, aviso: partes.join(' · ') || 'Não deu para gravar agora.' })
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
  const r = await dublagens.definirLote(
    chave,
    [...entradas, ...locaisQueSaem],
    props.midia,
    // com a prévia na tela, quem importa confere: a dublagem já entra como conferida
    { ...(gravarFonte ? { fonte: fonte.value } : {}), ...(ficha ? { ficha } : {}), ...(vozesAdicionais ? { vozesAdicionais } : {}), ...(porIdentificar.value.length ? { porIdentificar: porIdentificar.value } : {}), revisao: 'conferida' },
  )

  const ok = r === true || Boolean(r?.ok)
  if (ok) await Promise.all([lembrarEscolhas(), aprenderNomes()])
  const guardadas = ok ? await guardarPendencias(padrao) : 0
  salvando.value = false
  // reimportou: esta edição da página já foi vista (Auditoria → Páginas que mudaram)
  if (ok && fonte.value?.revid) registrarEdicaoVista(props.midia?.chave, fonte.value.revid)
  const total = entradas.length
  // aviso: o editor (pedido ao admin, obras que faltam hoje ou o limite do dia); ou as pendências
  const aviso = r?.aviso || (guardadas ? `${total} ${total === 1 ? 'importada' : 'importadas'} ✓ · ${avisoPendentes(guardadas)}` : null)
  emit('concluido', { importados: ok ? total : 0, total, aviso })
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
  modoColar.value = false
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
      Dados de <b>{{ WIKI_NOME }}</b> para <i>{{ midia?.titulo }}</i>. Nada é salvo antes da sua confirmação.
    </p>

    <!-- 1. Escolher a página -->
    <template v-if="etapa === 'busca'">
      <div v-if="!modoColar">
        <div class="linha-busca">
          <input
            v-model="termo"
            class="campo"
            type="search"
            placeholder="Nome da página na wiki"
            @keydown.enter.prevent="buscarPaginas()"
          />
          <button class="btn-principal" type="button" :disabled="buscando" @click="buscarPaginas()">
            {{ buscando ? 'Buscando…' : 'Buscar' }}
          </button>
        </div>

        <!-- os tópicos do DubLanet deste título (o índice do GitHub Actions) -->
        <div v-if="topicosDublanet.length" class="paginas">
          <button v-for="t in topicosDublanet" :key="t.tid" class="pagina" type="button" :disabled="processando" @click="usarTopicoDublanet(t.tid)">
            <span>DubLanet: {{ t.titulo }}</span>
            <IconeApp nome="seta-direita" />
          </button>
        </div>

        <!-- anime: os animes achados no AniList (o mais provável primeiro) -->
        <div v-if="candidatosAnilist.length" class="paginas">
          <button v-for="c in candidatosAnilist" :key="c.id" class="pagina" type="button" :disabled="processando" @click="usarAnimeAnilist({ anilist: c.id })">
            <span>AniList: {{ rotuloDoCandidato(c) }}<template v-if="c.provavel"> ✓</template></span>
            <IconeApp nome="seta-direita" />
          </button>
        </div>

        <div v-if="paginas.length" class="paginas">
          <button
            v-for="p in paginas"
            :key="p.titulo"
            class="pagina"
            type="button"
            :disabled="processando"
            @click="escolherPagina(p)"
          >
            <span>{{ p.titulo }}</span>
            <IconeApp nome="seta-direita" />
          </button>
        </div>
      </div>

      <div v-else>
        <textarea
          v-model="textoColado"
          class="campo area"
          rows="8"
          placeholder="Cole o link do tópico no DubLanet, o link do anime no AniList ou no MyAnimeList, a ficha de dublagem ou o código da página da wiki:&#10;&#10;https://www.dublanet.com.br/comunidade/showthread.php?tid=43616&#10;https://anilist.co/anime/20&#10;&#10;ESTÚDIO: UniDub&#10;Ator (Personagem): Dublador"
        ></textarea>
        <button class="btn-principal w-full m-t-sx" type="button" :aria-busy="processando" :disabled="processando || !textoColado.trim()" @click="usarTextoColado">
          {{ soLinkDublanet(textoColado.trim()) ? 'Buscar no DubLanet' : soLinkAnime(textoColado.trim()) ? 'Buscar no AniList' : 'Ler texto' }}
        </button>
      </div>

      <Carregando v-if="processando" :texto="progressoAnilist || 'Lendo a página e procurando os dubladores no TMDB…'" />
      <CaixaAviso v-if="erro" class="m-t-default" tipo="erro">{{ erro }}</CaixaAviso>

      <button class="alternar" type="button" @click="modoColar = !modoColar; erro = ''">
        {{ modoColar ? 'Buscar a página na wiki' : 'Colar uma ficha, o link do DubLanet, do AniList ou o código da página' }}
      </button>
    </template>

    <!-- 2. Prévia e confirmação -->
    <template v-else>
      <a v-if="fonte" class="fonte" :href="fonte.url" target="_blank" rel="noopener">
        Página: {{ fonte.titulo }}
        <svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
      </a>

      <label class="rotulo">Estúdio padrão</label>
      <SeletorEstudio v-model="estudio" />
      <CaixaAviso v-if="estudiosDaPagina.length > 1" class="m-t-sx" :titulo="`A página cita ${estudiosDaPagina.length} estúdios`">
        {{ estudiosDaPagina.join(', ') }}. Quando a tabela separa os dubladores por estúdio, cada um já vem com o seu;
        o estúdio padrão vale para quem ficou sem.
      </CaixaAviso>
      <!-- DubLanet: as respostas do tópico costumam corrigir ou completar a ficha (não entram sozinhas) -->
      <CaixaAviso
        v-if="respostasDublanet.length"
        class="m-t-sx"
        tipo="atencao"
        :titulo="`O tópico tem ${respostasDublanet.length} ${respostasDublanet.length === 1 ? 'resposta' : 'respostas'} depois da ficha`"
      >
        Costumam corrigir ou completar a ficha (não entram sozinhas). Confira antes de importar.
        <details class="m-t-sx">
          <summary class="cursor-pointer">Ver {{ respostasDublanet.length === 1 ? 'a resposta' : 'as respostas' }}</summary>
          <div v-for="(r, i) in respostasDublanet" :key="i" class="m-t-sx">
            <strong>{{ r.autor || 'Resposta' }}</strong>
            <p class="resposta-dublanet m-0">{{ r.texto }}</p>
          </div>
        </details>
      </CaixaAviso>

      <CaixaAviso v-if="avisoAnilist" class="m-t-sx" tipo="info" titulo="Dados do AniList, feitos por fãs">
        {{ numero(avisoAnilist.linhas) }} {{ avisoAnilist.linhas === 1 ? 'personagem' : 'personagens' }} com voz em português.
        Confira antes de importar: o mesmo personagem pode trazer vozes de dublagens diferentes (a clássica e a redublagem).
        <template v-if="avisoAnilist.portugal"> {{ numero(avisoAnilist.portugal) }} {{ avisoAnilist.portugal === 1 ? 'voz de Portugal ficou' : 'vozes de Portugal ficaram' }} de fora.</template>
      </CaixaAviso>
      <CaixaAviso v-if="nadaNovo" class="m-t-default" titulo="Nada novo nesta página">Tudo o que ela traz já está cadastrado.</CaixaAviso>
      <CaixaAviso v-if="limite" class="m-t-default" :tipo="limite.passou ? 'erro' : 'atencao'" :titulo="limite.titulo">{{ limite.texto }}</CaixaAviso>

      <div class="previa-topo">
        <span>{{ selecionadas.length }} de {{ linhas.length - iguais }} selecionados</span>
        <button v-if="semMudanca" class="link-caso" type="button" :aria-pressed="mostrarIguais" @click="mostrarIguais = !mostrarIguais">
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
        >
          <!-- sem ator no elenco do TMDB: escolher à mão, ou deixar pendente (a rotina grava quando aparecer) -->
          <!-- "Só LOCAL" (admin): o TMDB não tem esse ator; entra só no Must Watch, com o nome e o personagem da wiki -->
          <template v-if="podeEscolher(l) && (guardaPendencias || elencoEscolhivel.length)" #default>
            <div class="previa-escolha d-grid gap-sx" @click="naoMarcar">
            <CampoSelect
              compacto
              :rotulo="`Quem é ${l.linha.original} no elenco?`"
              :opcoes="[
                { valor: '', rotulo: l.como === 'escolha' ? 'Nenhum (deixar sem ator)' : 'Quem é no elenco? Escolher…' },
                ...(guardaPendencias ? [{ valor: 'local', rotulo: l.linha.original, complemento: 'Só LOCAL' }] : []),
                ...elencoEscolhivel.map((p) => ({ valor: String(p.id), rotulo: rotuloDoAtor(p) })),
              ]"
              :model-value="l.como === 'escolha' ? (l.ator?.soNoApp ? 'local' : String(l.ator?.id)) : ''"
              :desativado="escolhendo === l.id"
              @update:model-value="escolher(l, $event)"
            />
            <Carregando v-if="escolhendo === l.id" em-linha texto="Procurando as vozes no TMDB…" />
            <small v-else-if="l.situacao === 'sem-ator'" class="previa-pendente txt-color-muted">
              {{ daAnilist ? 'Não está no elenco do TMDB: escolha o ator ou "Só LOCAL" (do AniList, não fica pendente).' : guardaPendencias ? 'Não está no elenco do TMDB: escolha "Só LOCAL" ou deixe pendente (entra sozinho quando aparecer).' : 'Não está no elenco do TMDB: escolha o ator para importar.' }}
              <a v-if="elencoNoTmdb" :href="elencoNoTmdb" target="_blank" rel="noopener">Completar no TMDB ↗</a>
            </small>
            </div>
          </template>
        </LinhaImportacao>
      </div>

      <!-- vozes adicionais ("Outras vozes"): o admin escolhe quais entram (aba "Vozes adicionais" do Elenco) -->
      <section v-if="guardaPendencias && (vozesVisiveis.length || buscandoVozes)" class="d-grid gap-sx m-t-default" aria-labelledby="previa-vozes">
        <h3 id="previa-vozes" class="section-kicker m-0">Vozes adicionais · {{ vozesEscolhidas.length }} de {{ vozesNovas.length }}</h3>
        <Carregando v-if="buscandoVozes" texto="Procurando os dubladores…" />
        <div v-else class="d-flex flex-wrap gap-sx">
          <button
            v-for="v in vozesVisiveis"
            :key="v.nome"
            class="chip"
            :class="{ ativo: v.marcada && !v.ja }"
            type="button"
            :disabled="v.ja"
            :title="v.ja ? 'Já está nas vozes adicionais desta obra' : v.corrigidoDe ? `Escrito “${v.corrigidoDe}” na ficha` : (v.id ? 'Dublador do TMDB' : 'Pessoa do app (sem TMDB)')"
            @click="v.marcada = !v.marcada"
          >{{ v.nome }}<template v-if="v.ja"> ✓</template></button>
        </div>
      </section>
      <CaixaAviso v-else-if="adicionais.length" class="m-t-default">
        {{ adicionais.length }} {{ adicionais.length === 1 ? 'voz adicional' : 'vozes adicionais' }} na página: só o admin importa.
      </CaixaAviso>

      <div class="rodape-modal">
        <!-- o que não veio certo: o caso vai para o admin, com o texto da página -->
        <div class="caso rodape-modal-extra">
          <button v-if="!casoAberto" class="link-caso" type="button" @click="casoAberto = true">Algo errado nesta página? Mandar o caso</button>
          <div v-else class="d-grid gap-sx">
            <textarea v-model="notaCaso" class="campo nota-caso" rows="2" maxlength="500" placeholder="O que está errado? (opcional)"></textarea>
            <div class="d-flex gap-sx">
              <button class="btn-secundario" type="button" :disabled="enviandoCaso" @click="casoAberto = false">Cancelar</button>
              <button class="btn-secundario" type="button" :disabled="enviandoCaso" @click="mandarCaso">{{ enviandoCaso ? 'Enviando…' : 'Enviar caso' }}</button>
            </div>
          </div>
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
.linha-busca { display: flex; gap: 8px; }
.area { border-radius: 14px; resize: vertical; font-family: ui-monospace, monospace; font-size: 0.7188rem; }
.linha-busca .btn-principal { flex: 0 0 auto; }
button:disabled { opacity: 0.55; cursor: default; }
.link-caso { padding: 0; border: 0; background: none; color: var(--gold); font-family: var(--ui); font-size: 0.7812rem; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.nota-caso { font-size: 0.8125rem; padding: 8px 16px; }
.paginas { display: grid; gap: 8px; margin-top: 16px; max-height: 280px; overflow-y: auto; }
.pagina {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%;
  padding: 8px 16px; border-radius: 12px; font: inherit; font-size: 0.8125rem; color: var(--cream); text-align: left; cursor: pointer;
  background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.08);
}
.pagina:hover:not(:disabled) { border-color: rgba(var(--gold-rgb), 0.46); background: rgba(var(--gold-rgb), 0.07); }
svg { width: 16px; height: 16px; flex: 0 0 auto; stroke: var(--muted); stroke-width: 1.8; }
.alternar {
  display: block; width: 100%; margin-top: 16px; padding: 8px; border-radius: 999px;
  border: 1px dashed rgba(var(--gold-rgb), 0.5); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 0.75rem; cursor: pointer;
}
.fonte { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 16px; color: var(--gold); font-size: 0.75rem; text-decoration: none; }
.fonte svg { stroke: var(--gold); width: 14px; height: 14px; }
.rotulo { display: block; color: var(--muted); font-size: 0.6875rem; letter-spacing: 0.1em; text-transform: uppercase; }
.previa-pendente { font-size: 0.7188rem; line-height: 1.5; }
.previa-pendente a { color: var(--gold); white-space: nowrap; text-underline-offset: 3px; }
.escolher-ator {
  width: 100%; min-width: 0; min-height: 40px; padding: 0 8px; border: 1px solid rgba(var(--gold-rgb), 0.4);
  background: rgba(var(--ink-rgb), 0.9); color: var(--cream); font: inherit; font-size: 0.8125rem; text-overflow: ellipsis; cursor: pointer;
}
.escolher-ator:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }

/* o campo divide a linha com o botão */
.campo:not(.area) { flex: 1; min-width: 0; }
.resposta-dublanet { white-space: pre-line; }
</style>
