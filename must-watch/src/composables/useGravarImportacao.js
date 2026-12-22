/*
 * Etapa 3 do "Importar dublagem" (ModalImportarDublagem.vue): GRAVAR o que a prévia (usePreviaDaImportacao.js)
 * deixou marcado — tudo num lote só (stores/dublagens.js → definirLote: cada documento uma vez), as pendências
 * das linhas sem ator e o "Desfazer" (o retrato de antes, gravado de volta pelo mesmo caminho).
 *   midia: () => o título · previa: usePreviaDaImportacao · admin: computed · memoria: useMemoriaDaImportacao
 *   aoConcluir({ importados, total, aviso, desfazer }): o modal avisa e fecha
 */
import { computed, ref } from 'vue'
import { ANILIST_NOME } from '@/utils/fichaAnilist'
import { entradasDaImportacao, estudiosUsados, listaDaPendencia } from '@/services/importarDublagem'
import { idDaPendencia, pendenciaDaLinha } from '@/utils/pendenciasDublagem'
import { entradasPorFonte, fonteDaObra } from '@/utils/gravarPorFonte'
import { comAnosDigitados, fichaDoAnoNovo } from '@/utils/anoDasVersoes'
import { registrarEdicaoVista } from '@/utils/paginasAlteradas'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { useUiStore } from '@/stores/ui'
import { mudouAlgo, planoDeDesfazer, retratoAntes } from '@/utils/desfazerImportacao'

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const avisoPendentes = (n) => `${n} ${n === 1 ? 'fica pendente' : 'ficam pendentes'} até o ator aparecer no TMDB`

export function useGravarImportacao({ midia, previa, admin, memoria, aoConcluir }) {
  const dublagens = useDublagensStore()
  const estudios = useEstudiosStore()
  const ui = useUiStore()
  const salvando = ref(false)

  // o ano digitado numa versão sem ano (utils/anoDasVersoes.js): sozinho também é uma mudança (salva a ficha)
  const temAno = computed(() => Object.keys(previa.anosDigitados.value).length > 0)
  const temAlgo = computed(() => Boolean(previa.selecionadas.value.length || previa.pendentes.value.length || previa.vozesEscolhidas.value.length || temAno.value))
  const texto = computed(() => {
    const { selecionadas, pendentes, vozesEscolhidas } = previa
    if (salvando.value) return 'Importando…'
    if (!selecionadas.value.length && pendentes.value.length) return `Guardar ${pendentes.value.length} pendente${pendentes.value.length === 1 ? '' : 's'}`
    if (!selecionadas.value.length && vozesEscolhidas.value.length) return `Importar ${plural(vozesEscolhidas.value.length, 'voz adicional', 'vozes adicionais')}`
    if (!selecionadas.value.length && temAno.value) return 'Salvar o ano'
    return `Importar ${selecionadas.value.length}`
  })

  /*
   * As linhas sem ator viram pendência; as que agora casaram saem dela (a pendência de uma
   * importação anterior resolvida por esta). Falhar aqui não desfaz a importação. → quantas ficaram
   */
  async function guardarPendencias(padraoDe) {
    const obra = midia()
    if (!admin.value || !obra?.chave) return 0
    try {
      const novos = (await Promise.all(previa.pendentes.value.map(async (l) => pendenciaDaLinha(l, await listaDaPendencia(l, obra, padraoDe(l.fonteId)))))).filter(Boolean)
      for (const nome of estudiosUsados(novos.map((n) => ({ novos: n.lista })))) await estudios.adicionar(nome)
      const resolvidos = previa.linhas.value.filter((l) => l.ator).map((l) => idDaPendencia(l.linha)).filter(Boolean)
      const { guardarPendencias: gravarPendencias } = await import('@/repositorios/dublagens/pendencias')
      await gravarPendencias(obra, novos, resolvidos)
      return novos.length
    } catch (erro) {
      console.warn('[Must Watch] Pendências da importação não foram guardadas:', erro?.message || erro)
      return 0
    }
  }

  /*
   * Desfazer (utils/desfazerImportacao.js): o retrato de antes, gravado de volta pelo mesmo caminho da importação.
   * Vai no "concluido" como função; o aviso mostra o botão por 6 s (stores/ui.js → avisar({ desfazer })).
   */
  function desfazerCom(retrato, obra) {
    return async () => {
      const chave = retrato.chave
      const { entradas, extras } = planoDeDesfazer(retrato)
      let ok = true
      if (entradas.length) {
        const r = await dublagens.definirLote(chave, entradas, obra, extras).catch(() => false)
        ok = r === true || Boolean(r?.ok)
      }
      if (mudouAlgo(retrato.vozes, dublagens.vozesDe(chave))) ok = (await dublagens.salvarVozesAdicionais(chave, retrato.vozes, obra).catch(() => false)) && ok
      if (mudouAlgo(retrato.ficha, dublagens.fichaDe(chave))) ok = (await dublagens.salvarFicha(chave, retrato.ficha || { versoes: [] }, obra).catch(() => false)) && ok
      ui.avisar(ok ? 'Importação desfeita ✓' : 'Não deu para desfazer tudo: confira a aba Elenco')
    }
  }

  async function importar() {
    if (!temAlgo.value || salvando.value) return
    salvando.value = true
    const { selecionadas, pendentes, vozesEscolhidas, fontes } = previa
    const obra = midia()
    const chave = obra?.chave
    // o estúdio padrão de cada fonte (usePreviaDaImportacao.js → estudioPadraoDa): o da wiki não vai para o DubLanet
    const padraoDe = previa.estudioPadraoDa
    // as vozes adicionais escolhidas, somadas às da obra (na versão da ficha importada)
    const opcoesVozes = { vozes: vozesEscolhidas.value, vozesAtuais: dublagens.vozesDe(chave) }
    const retratoDe = (entradasDaVez) => retratoAntes(chave, entradasDaVez, {
      dubladoresDe: dublagens.dubladoresDe, vozes: dublagens.vozesDe(chave), ficha: dublagens.fichaDe(chave), revisao: dublagens.revisaoDe(chave),
    })

    // nenhuma linha nova: só pendências e/ou vozes adicionais
    if (!selecionadas.value.length) {
      const retrato = retratoDe([])
      const guardadas = pendentes.value.length ? await guardarPendencias(padraoDe) : 0
      const { vozesAdicionais } = entradasPorFonte([], fontes.value, padraoDe, dublagens.fichaDe(chave), opcoesVozes, entradasDaImportacao)
      const vozesOk = vozesAdicionais ? await dublagens.salvarVozesAdicionais(chave, vozesAdicionais, obra || {}).catch(() => false) : false
      // só o ano: a ficha cadastrada com o ano nas versões que estavam sem
      const comAno = comAnosDigitados(dublagens.fichaDe(chave), previa.anosDigitados.value)
      const anoOk = comAno.mudou ? await dublagens.salvarFicha(chave, comAno.ficha, obra || {}).catch(() => false) : false
      salvando.value = false
      const partes = [vozesOk && `${plural(vozesEscolhidas.value.length, 'voz adicional', 'vozes adicionais')} ✓`, anoOk && 'Ano da dublagem ✓', guardadas && avisoPendentes(guardadas)].filter(Boolean)
      aoConcluir({ importados: 0, total: 0, aviso: partes.join(' · ') || 'Não deu para gravar agora.', desfazer: vozesOk || anoOk ? desfazerCom(retrato, obra) : null })
      return
    }

    // cadastra na lista do seletor todos os estúdios que serão usados
    for (const f of fontes.value) {
      for (const nome of estudiosUsados(selecionadas.value.filter((l) => l.fonteId === f.id), padraoDe(f.id))) await estudios.adicionar(nome)
    }

    // tudo num lote só: cada documento é gravado uma única vez; cada fonte com a ficha dela, somada à que a obra já
    // tem (utils/gravarPorFonte.js: a voz do DubLanet na versão do DubLanet)
    // a obra sem versão nenhuma e o ano digitado (a linha "nova"): a 1ª fonte com linha marcada ganha uma ficha de
    // uma versão (o estúdio padrão dela, o ano), para as vozes ficarem nela e o ano chegar ao índice
    const anos = previa.anosDigitados.value
    const comAnoNovo = anos.nova && !previa.versoes.value.some((v) => v.chave !== 'nova')
      ? fontes.value.map((f) => (f.id === selecionadas.value[0]?.fonteId ? { ...f, resultado: { ...f.resultado, ficha: fichaDoAnoNovo(padraoDe(f.id), anos.nova) } } : f))
      : fontes.value
    const porFonte = entradasPorFonte(selecionadas.value, comAnoNovo, padraoDe, dublagens.fichaDe(chave), opcoesVozes, entradasDaImportacao)
    const { entradas, vozesAdicionais } = porFonte
    // os anos digitados nas versões que estavam sem (as cadastradas também): na ficha que vai junto
    const comAnos = comAnosDigitados(porFonte.ficha || dublagens.fichaDe(chave), anos)
    const ficha = comAnos.mudou ? comAnos.ficha : porFonte.ficha
    // o "Só LOCAL" antigo que virou o ator do TMDB (ou o personagem): as vozes já foram para ele (existentes), o local sai
    const locaisQueSaem = selecionadas.value.flatMap((l) => (l.substitui || []).map((id) => ({ ator: { id, nome: l.linha.original, personagem: l.linha.personagem || null }, lista: [] })))
    // o AniList não troca o crédito que a obra já tem (a wiki pede o crédito: CC BY-SA); o dele aparece
    // pela origem de cada dublador (CreditoDublagem.vue)
    // a fonte da obra: a da wiki se alguma linha dela entra (utils/gravarPorFonte.js → fonteDaObra)
    const fonte = fonteDaObra(selecionadas.value, fontes.value)
    const gravarFonte = fonte && !(fonte.nome === ANILIST_NOME && dublagens.fonteDe(chave))
    const porIdentificar = previa.porIdentificar.value
    const retrato = retratoDe([...entradas, ...locaisQueSaem])
    const r = await dublagens.definirLote(
      chave,
      [...entradas, ...locaisQueSaem],
      obra,
      // com a prévia na tela, quem importa confere: a dublagem já entra como conferida
      { ...(gravarFonte ? { fonte } : {}), ...(ficha ? { ficha } : {}), ...(vozesAdicionais ? { vozesAdicionais } : {}), ...(porIdentificar.length ? { porIdentificar } : {}), revisao: 'conferida' },
    )

    const ok = r === true || Boolean(r?.ok)
    if (ok) await Promise.all([admin.value && memoria.lembrarEscolhas(chave, selecionadas.value), memoria.aprenderNomes()])
    const guardadas = ok ? await guardarPendencias(padraoDe) : 0
    salvando.value = false
    // reimportou: esta edição da página já foi vista (Auditoria → Páginas que mudaram)
    const daWiki = fontes.value.find((f) => f.id === 'wiki')?.fonte
    if (ok && daWiki?.revid) registrarEdicaoVista(chave, daWiki.revid)
    const total = entradas.length
    // aviso: o editor (pedido ao admin, obras que faltam hoje ou o limite do dia); ou as pendências
    const aviso = r?.aviso || (guardadas ? `${total} ${total === 1 ? 'importada' : 'importadas'} ✓ · ${avisoPendentes(guardadas)}` : null)
    // o editor manda pedido ao admin (r.aviso): não há o que desfazer daqui
    aoConcluir({ importados: ok ? total : 0, total, aviso, desfazer: ok && !r?.aviso ? desfazerCom(retrato, obra) : null })
  }

  return { salvando, temAlgo, texto, importar }
}
