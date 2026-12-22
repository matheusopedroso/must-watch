/*
 * Etapa 2 do "Importar dublagem" (ModalImportarDublagem.vue): A PRÉVIA. Monta as linhas do texto lido (o motor:
 * services/importarDublagem.js → montarLinhas), as vozes adicionais e o que a tela conta e avisa (selecionadas,
 * pendentes, sem mudança, o limite do documento). As escolhas do admin na prévia (o ator à mão, "É pessoa",
 * "É Gaby Milani?") mudam só estas linhas: nada é gravado aqui (a gravação: useGravarImportacao.js).
 * Prévia única (22/12/2026): a prévia guarda VÁRIAS fontes (a wiki, o DubLanet, o AniList, a ficha colada), cada uma
 * montada pelo motor; as linhas de todas, juntas por ator, saem de utils/previaUnica.js (grupos, marcação, seções).
 *   midia: () => o título · admin: computed (guarda pendências, "Só LOCAL", vozes adicionais) · memoria: useMemoriaDaImportacao
 */
import { computed, ref, watch } from 'vue'
import { agruparLinhas, marcarPadrao, pendenciasUnicas, PRIORIDADE_DAS_FONTES, secoesDaPrevia } from '@/utils/previaUnica'
import { ehLinhaSoDePersonagem, pareceNomeDePessoa } from '@/utils/pessoaLocal'
import { dubladorNoTmdb, elencoParaEscolher, escolherAtor, montarLinhas, vozesDaPrevia } from '@/services/importarDublagem'
import { pessoaDaVoz } from '@/utils/vozesAdicionais'
import { linkElencoNoTmdb } from '@/utils/pendenciasDublagem'
import { useDublagensStore } from '@/stores/dublagens'
import { useUiStore } from '@/stores/ui'
import { buscarNomesLatinos } from '@/services/nomesLatinos'
import { atoresDepoisDaImportacao, avisoDoLimite, tamanhoEstimado } from '@/utils/limiteAtores'

export const ROTULO_SITUACAO = { novo: 'Novo', igual: 'Já cadastrado', soma: 'Completa o atual', 'sem-ator': 'Sem ator' }

export function usePreviaDaImportacao({ midia, admin, memoria }) {
  const dublagens = useDublagensStore()
  const ui = useUiStore()
  const chave = () => midia()?.chave

  const pronta = ref(false)          // a prévia montada (a etapa 2 pode abrir)
  // as fontes lidas, na ordem da prioridade: [{ id: 'wiki'|'dublanet'|'anilist'|'ficha', fonte, origem, texto, resultado, anilist }]
  const fontes = ref([])
  const estudio = ref('')
  const linhas = ref([])             // as de todas as fontes: id "fonte:n" e fonteId
  const adicionais = computed(() => [...new Set(fontes.value.flatMap((f) => f.resultado.adicionais || []))])
  const estudiosDaPagina = computed(() => [...new Set(fontes.value.flatMap((f) => f.resultado.estudios || []))])
  // o texto lido, para o "Mandar o caso" (importar/MandarCaso.vue)
  const textoDaPrevia = computed(() => fontes.value.map((f) => f.texto).filter(Boolean).join('\n\n'))
  // atores que a wiki marca "Por identificar" (sem dublador ainda)
  const porIdentificar = computed(() => [...new Set(fontes.value.flatMap((f) => f.resultado.porIdentificar || []))])
  // a fonte da obra (a de maior prioridade: o crédito, o link do topo) e o anime lido do AniList (o aviso do topo)
  const fonte = computed(() => fontes.value[0]?.fonte || null)
  const avisoAnilist = computed(() => fontes.value.find((f) => f.anilist)?.anilist || null)

  const existentesDe = (atorId) => dublagens.dubladoresDe(chave(), atorId)
  // o nome brasileiro do personagem já gravado: a linha com um nome novo da ficha conta como "completa"
  const personagemDe = (atorId) => dublagens.personagemDe(chave(), atorId)

  const selecionadas = computed(() => linhas.value.filter((l) => l.marcada))
  /*
   * Linhas sem ator no elenco do TMDB (o elenco de lançamento costuma vir incompleto): o admin
   * guarda como pendência, e a rotina diária grava quando o ator aparecer (utils/pendenciasDublagem.js).
   * Do AniList não fica pendência: o anime lista centenas de seiyūs de figurante que o TMDB nunca vai
   * pôr no elenco (One Piece: ~218 linhas sem ator) — encheriam pendencias/ e indices/pendencias à toa.
   */
  const daAnilist = computed(() => fontes.value.length > 0 && fontes.value.every((f) => f.id === 'anilist'))
  const pendentes = computed(() => (admin.value ? pendenciasUnicas(linhas.value.filter((l) => l.fonteId !== 'anilist')) : []))
  const elencoNoTmdb = computed(() => linkElencoNoTmdb(chave()))

  /*
   * Escolher à mão o ator de uma linha que não casou ("quem é Kittisak?"): a linha passa a gravar
   * nele e, para o admin, a escolha fica guardada na obra (dublagens/{obra}.escolhas) — a próxima
   * importação da mesma ficha já vem com ela.
   */
  const elencoEscolhivel = computed(() => elencoParaEscolher(midia()))
  const escolhendo = ref(null) // id da linha buscando os dubladores
  const podeEscolher = (l) => l.situacao === 'sem-ator' || l.como === 'escolha'
  // os nomes latinos do elenco em outro alfabeto, só quando a escolha aparece (1× por pessoa, em cache)
  watch(() => linhas.value.some(podeEscolher), (precisa) => {
    if (precisa) buscarNomesLatinos(elencoEscolhivel.value)
  })
  const trocarLinha = (id, nova) => {
    const i = linhas.value.findIndex((x) => x.id === id)
    if (i >= 0) linhas.value.splice(i, 1, nova)
  }
  async function escolher(l, valor) {
    // 'local' / 'personagem': o ator só do Must Watch, ou só o personagem (utils/pessoaLocal.js)
    const ator = valor === 'local' || valor === 'personagem' ? valor : elencoEscolhivel.value.find((p) => String(p.id) === String(valor)) || null
    escolhendo.value = l.id
    try {
      trocarLinha(l.id, { ...(await escolherAtor(l, ator, midia(), existentesDe, personagemDe)), fonteId: l.fonteId })
    } catch (e) {
      ui.avisar(`Não deu para usar esse ator (${e?.message || e}).`, { icone: 'aviso' })
    } finally {
      escolhendo.value = null
    }
  }

  /*
   * O "Só o personagem" automático vem pronto do motor (utils/motorDeImportacao.js → montarLinhas: a linha que só diz
   * personagem → voz, com o selo). Aqui, o "Só LOCAL" automático (admin): a linha sem ator cujo nome parece de pessoa —
   * 2+ nomes, sem "Locução", "Título", "Narrador"… (pareceNomeDePessoa) — e com personagem na linha ("Taichi Yagami:
   * Fulano", da ficha colada, pode ser o personagem: fica para escolher). Dá para trocar na escolha.
   */
  async function escolherLocaisSozinho() {
    const alvos = linhas.value.filter((l) => l.situacao === 'sem-ator' && !ehLinhaSoDePersonagem(l.linha)
      && String(l.linha?.personagem || '').trim() && pareceNomeDePessoa(l.linha?.original))
    const novas = await Promise.all(alvos.map((l) => escolherAtor(l, 'local', midia(), existentesDe, personagemDe).catch(() => null)))
    novas.forEach((nova, i) => { if (nova) trocarLinha(alvos[i].id, { ...nova, fonteId: alvos[i].fonteId, localAutomatico: true }) })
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
  // as vozes de todas as fontes, sem repetir a pessoa (a da fonte de maior prioridade fica)
  async function lerVozes() {
    vozes.value = []
    vozesFora.value = []
    if (!admin.value || !adicionais.value.length) return
    buscandoVozes.value = true
    try {
      const ja = new Set(dublagens.vozesDe(chave()).map(pessoaDaVoz))
      const vistas = new Set()
      for (const f of fontes.value) {
        const nomes = f.resultado.adicionais || []
        if (!nomes.length) continue
        const lidas = await vozesDaPrevia(nomes.slice(0, 80), f.origem, f.resultado.notasAdicionais || {}, { personagens: f.resultado.personagens || [] })
        for (const v of lidas) {
          if (vistas.has(pessoaDaVoz(v))) continue
          vistas.add(pessoaDaVoz(v))
          vozes.value.push({ ...v, ja: ja.has(pessoaDaVoz(v)), marcada: true })
        }
        vozesFora.value.push(...(lidas.fora || []).filter((x) => !vozesFora.value.some((y) => y.nome === x.nome)))
      }
    } finally {
      buscandoVozes.value = false
    }
  }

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

  // o limite da obra (utils/limiteAtores.js): o TAMANHO do documento (1 MB); a prévia avisa antes de a gravação falhar
  const limite = computed(() => {
    if (!pronta.value) return null
    const gravados = dublagens.dados?.[chave()] || {}
    const entram = selecionadas.value.map((l) => l.ator?.id).filter(Boolean)
    const saem = selecionadas.value.flatMap((l) => l.substitui || [])
    const novos = entram.filter((id) => !(String(id) in gravados)).length
    return avisoDoLimite({ atores: atoresDepoisDaImportacao(Object.keys(gravados), entram, saem), bytes: tamanhoEstimado(gravados, novos) })
  })
  // as linhas que não mudam nada (já cadastradas iguais) ficam escondidas: só aparecem a pedido
  const mostrarIguais = ref(false)
  const iguais = computed(() => linhas.value.filter((l) => l.situacao === 'igual').length)
  const linhasVisiveis = computed(() => (mostrarIguais.value ? linhas.value : linhas.value.filter((l) => l.situacao !== 'igual')))
  const vozesNovas = computed(() => vozes.value.filter((v) => !v.ja))
  const vozesVisiveis = computed(() => (mostrarIguais.value ? vozes.value : vozesNovas.value))
  const semMudanca = computed(() => iguais.value + vozes.value.length - vozesNovas.value.length) // linhas iguais + vozes adicionais que já estão
  const nadaNovo = computed(() => pronta.value && !linhas.value.some((l) => l.situacao === 'novo' || l.situacao === 'soma'))

  // as escolhas à mão de importações anteriores desta obra (o admin; 1 leitura por abertura) e o "só o personagem"
  let escolhasLidas = null
  async function opcoesDoMotor() {
    if (admin.value && !escolhasLidas) {
      escolhasLidas = await import('@/repositorios/dublagens/pendencias').then((m) => m.lerEscolhas(chave())).catch(() => ({}))
    }
    // "só o personagem" automático: só o admin (o editor grava só atores do elenco do TMDB: functions/editores.js)
    return { escolhas: escolhasLidas || {}, soPersonagem: admin.value }
  }
  const idDaFonte = (origem, fonteId) => fonteId || (['dublanet', 'anilist'].includes(origem) ? origem : 'ficha')
  const ordemDaFonte = (id) => (PRIORIDADE_DAS_FONTES.indexOf(id) + 1) || 99

  /*
   * As fontes lidas viram a prévia: as linhas de todas (id "fonte:n"), o "Só LOCAL" automático, a marcação dos grupos
   * (utils/previaUnica.js → marcarPadrao), as vozes adicionais e o estúdio padrão (o da wiki, se ela tem um só;
   * senão o da próxima fonte).
   */
  async function aplicar(lista) {
    fontes.value = [...lista].sort((a, b) => ordemDaFonte(a.id) - ordemDaFonte(b.id))
    linhas.value = fontes.value.flatMap((f) => f.resultado.linhas.map((l) => ({ ...l, id: `${f.id}:${l.id}`, fonteId: f.id })))
    if (admin.value) await escolherLocaisSozinho()
    linhas.value = marcarPadrao(linhas.value)
    await lerVozes()
    const comUmEstudio = fontes.value.find((f) => (f.resultado.estudios || []).length === 1)
    estudio.value = comUmEstudio ? comUmEstudio.resultado.estudios[0] : ''
    mostrarIguais.value = false
    pronta.value = true
  }

  /*
   * Uma fonte lida → { ok: true } ou { erro } (o texto não trouxe ninguém).
   *   opcoes.foraDoElenco: procurar no TMDB quem não está no elenco (o AniList não: centenas de linhas)
   *   opcoes.anilist: o anime lido (o aviso do topo) · opcoes.fonteId: 'wiki' (a página da wiki)
   */
  async function lerFonte(texto, fonteEscolhida, origem = 'ficha', { foraDoElenco = true, anilist = null, fonteId = null } = {}) {
    const resultado = await montarLinhas(texto, midia(), existentesDe, { ...(await opcoesDoMotor()), origem, personagemDe, foraDoElenco })
    if (!resultado.linhas.length && !resultado.adicionais?.length) {
      return { erro: 'Não encontrei dubladores no texto. Na ficha, use uma linha por ator: "Ator: Dublador".' }
    }
    return { fonte: { id: idDaFonte(origem, fonteId), fonte: fonteEscolhida, origem, texto, resultado, anilist } }
  }
  /* a prévia só com esta fonte (como era antes) */
  async function montar(texto, fonteEscolhida, origem, opcoes) {
    const r = await lerFonte(texto, fonteEscolhida, origem, opcoes)
    if (r.erro) return r
    await aplicar([r.fonte])
    return { ok: true }
  }
  /* "+ Fonte": soma à prévia (a mesma fonte lida de novo troca a anterior) */
  async function somar(texto, fonteEscolhida, origem, opcoes) {
    const r = await lerFonte(texto, fonteEscolhida, origem, opcoes)
    if (r.erro) return r
    await aplicar([...fontes.value.filter((f) => f.id !== r.fonte.id), r.fonte])
    return { ok: true }
  }
  /* as fontes achadas sozinhas ao abrir (o resultado já montado pelo motor): [{ id, fonte, origem, texto, resultado }] */
  async function carregarResultados(lista = []) {
    const validas = lista.filter((f) => f?.resultado?.linhas?.length || f?.resultado?.adicionais?.length)
    if (!validas.length) return false
    await aplicar(validas)
    return true
  }
  /* tirar uma fonte da prévia (o ✕ do chip, com mais de uma) */
  async function tirarFonte(id) {
    if (fontes.value.length < 2) return
    await aplicar(fontes.value.filter((f) => f.id !== id))
  }

  const grupos = computed(() => agruparLinhas(linhas.value))
  const secoes = computed(() => secoesDaPrevia(grupos.value))

  /* ao abrir o modal: nada da importação anterior */
  function limpar() {
    pronta.value = false
    fontes.value = []
    linhas.value = []
    vozes.value = []
    vozesFora.value = []
    escolhasLidas = null
  }

  return {
    pronta, fontes, fonte, estudio, linhas, adicionais, estudiosDaPagina, textoDaPrevia, porIdentificar, avisoAnilist, grupos, secoes,
    selecionadas, pendentes, daAnilist, elencoNoTmdb, elencoEscolhivel, escolhendo, podeEscolher, escolher,
    vozes, vozesFora, buscandoVozes, vozesEscolhidas, devolverNaLinha, devolverVoz,
    limite, mostrarIguais, iguais, linhasVisiveis, vozesNovas, vozesVisiveis, semMudanca, nadaNovo,
    montar, somar, carregarResultados, tirarFonte, opcoesDoMotor, limpar,
  }
}
