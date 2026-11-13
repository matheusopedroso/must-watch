/*
 * As ações de admin sobre um dublador na lista /dubladores (o "⋮" de cada cartão): completar
 * pela wiki, gerar a descrição, sincronizar com o TMDB, "não é dublador" e excluir. O menu e
 * as mensagens são regra pura: utils/dubladores.js.
 *
 *   const acoes = useAcoesDublador({ nomeDe })   // nomeDe(d): o nome corrigido à mão ganha do índice
 *   acoes.escolher('wiki', dublador)
 */
import { ref } from 'vue'
import { useDubladoresStore } from '@/stores/dubladores'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { useUiStore } from '@/stores/ui'
import { useSincronizarPessoa } from '@/composables/useSincronizarPessoa'
import { useNaoDublador } from '@/composables/useNaoDublador'
import { descricaoDublador } from '@/utils/gerarDescricao'
import { ehIdLocal } from '@/utils/pessoaLocal'
import { pessoaDaBusca } from '@/utils/pessoasDaBusca'
import { avisoDaWiki, avisoExcluido, confirmarExclusao } from '@/utils/dubladores'

// alvoDe(d): o parecido com mais títulos (filtro "Parecidos"), para o "Juntar"
export function useAcoesDublador({ nomeDe = (d) => d.nome, alvoDe = () => null } = {}) {
  const dubladores = useDubladoresStore()
  const dublagens = useDublagensStore()
  const pessoas = usePessoasStore()
  const ui = useUiStore()

  /* completar pela wiki sem sair da lista (a mesma regra da ferramenta em lote): só a página
     com o nome exato, e só os campos vazios */
  const completando = ref(null)
  async function completarPelaWiki(d) {
    if (completando.value) return
    completando.value = d.id
    const nome = nomeDe(d)
    try {
      ui.avisar(avisoDaWiki(nome, await pessoas.completarPelaWiki(d.id, nome)))
    } catch {
      ui.avisar('Não foi possível consultar a wiki agora')
    } finally {
      completando.value = null
    }
  }

  /* a biografia com os trabalhos cadastrados (o mesmo texto do "Gerar" da página); 1 leitura, em cache */
  const gerandoDescricao = ref(null)
  async function gerarDescricao(d) {
    if (gerandoDescricao.value) return
    const nome = nomeDe(d)
    if (pessoas.complementoDe(d.id)?.biografia && !(await ui.confirmar({
      grupo: 'Dublador',
      titulo: `Substituir a biografia de ${nome}?`,
      mensagem: 'A biografia atual será trocada por um texto gerado com os trabalhos cadastrados. Dá para editar depois na página do dublador.',
      confirmar: 'Substituir',
    }))) return
    gerandoDescricao.value = d.id
    try {
      const { obras } = await dublagens.carregarDadosDublador(d.id)
      const texto = descricaoDublador(nome, obras)
      if (!texto) {
        ui.avisar(`${nome}: sem trabalhos cadastrados para montar o texto`)
        return
      }
      ui.avisar(await pessoas.salvarBiografia(d.id, texto) ? `${nome}: descrição gerada ✓` : 'Não foi possível salvar agora')
    } catch {
      ui.avisar('Não foi possível gerar agora')
    } finally {
      gerandoDescricao.value = null
    }
  }

  /* sincronizar com o TMDB (o mesmo da página da pessoa): o cartão ganha o nome e a foto novos */
  const { sincronizando, sincronizar } = useSincronizarPessoa()
  async function sincronizarDublador(d) {
    const resultado = await sincronizar(d.id)
    if (resultado?.pessoa) dubladores.atualizar(d.id, { nome: resultado.pessoa.nome || d.nome, foto: resultado.pessoa.foto || d.foto })
  }

  const { marcando, marcarNaoDublador } = useNaoDublador()

  /* excluir das dublagens (dublador que não existe, criado por engano na importação) */
  const excluindo = ref(null)
  async function excluir(d) {
    if (excluindo.value) return
    const nome = nomeDe(d)
    if (!(await ui.confirmar(confirmarExclusao({ nome, total: d.obras, semTmdb: ehIdLocal(d.id) })))) return
    excluindo.value = d.id
    try {
      const resultado = await dubladores.excluir(d.id)
      ui.avisar(resultado ? avisoExcluido(nome, resultado.obras.length) : 'Não foi possível excluir agora')
    } finally {
      excluindo.value = null
    }
  }

  /*
   * "Juntar com …": o duplicado com o nome escrito errado passa todas as dublagens para quem tem
   * mais títulos (a mesma transferência da página da pessoa) e depois sai, já vazio.
   * Custo: 1 leitura do índice dele + as gravações da transferência.
   */
  const juntando = ref(null)
  // passa as dublagens e tira o duplicado → quantas dublagens foram (null se falhou)
  async function juntarSemPerguntar(d, alvo) {
    const { obras, vozesAdicionais = [] } = await dublagens.carregarDadosDublador(d.id)
    const chaves = obras.filter((o) => o.atorId).map((o) => `${o.chave}|${o.atorId}`)
    // as vozes adicionais vão junto (todas): o duplicado sai logo depois e elas se perderiam
    const r = chaves.length || vozesAdicionais.length
      ? await dublagens.transferirDublagens(d.id, pessoaDaBusca(alvo), chaves, true)
      : { ok: true, transferidas: 0 }
    if (!r.ok) return null
    await dubladores.excluir(d.id) // já sem dublagens: só o cadastro sai
    dubladores.atualizar(String(alvo.id), { obras: (Number(alvo.obras) || 0) + (r.transferidas || 0) })
    return r.transferidas || 0
  }

  async function juntar(d) {
    const alvo = alvoDe(d)
    if (!alvo || juntando.value) return
    const nome = nomeDe(d)
    if (!(await ui.confirmar({
      grupo: 'Dublador duplicado',
      titulo: `Juntar ${nome} com ${alvo.nome}?`,
      mensagem: `As dublagens de ${nome} passam para ${alvo.nome}, com estúdio e temporadas. Depois ${nome} sai da lista. Não dá para desfazer.`,
      confirmar: 'Juntar',
    }))) return
    juntando.value = d.id
    try {
      const n = await juntarSemPerguntar(d, alvo)
      ui.avisar(n === null ? 'Não foi possível juntar agora' : `${nome} juntado com ${alvo.nome} ✓ (${n} dublagens)`)
    } catch {
      ui.avisar('Não foi possível juntar agora')
    } finally {
      juntando.value = null
    }
  }

  /*
   * "Juntar os de nome igual" (filtro Parecidos): todos os pares seguros de uma vez, um depois do
   * outro, com UMA confirmação. pares: [{ dublador, alvo }] (utils/dubladorParecido.js).
   * Custo: o mesmo de juntar cada um (1 leitura + as gravações da transferência por par).
   */
  const juntandoVarios = ref(0) // quantos faltam (0 = parado)
  async function juntarVarios(pares = []) {
    if (!pares.length || juntando.value || juntandoVarios.value) return
    if (!(await ui.confirmar({
      grupo: 'Dubladores duplicados',
      titulo: `Juntar ${pares.length} ${pares.length === 1 ? 'duplicado' : 'duplicados'} de nome igual?`,
      mensagem: 'Cada um passa as dublagens para quem tem o mesmo nome e mais títulos (por exemplo, o "Mauro Ramos" sem TMDB vai para o do TMDB) e sai da lista. Os de uma letra de diferença ficam para você conferir. Não dá para desfazer.',
      confirmar: 'Juntar todos',
    }))) return
    let feitos = 0
    let dublagensMovidas = 0
    juntandoVarios.value = pares.length
    try {
      for (const { dublador, alvo } of pares) {
        juntando.value = dublador.id
        const n = await juntarSemPerguntar(dublador, alvo).catch(() => null)
        if (n !== null) { feitos++; dublagensMovidas += n }
        juntandoVarios.value--
      }
    } finally {
      juntando.value = null
      juntandoVarios.value = 0
    }
    ui.avisar(feitos === pares.length
      ? `${feitos} ${feitos === 1 ? 'duplicado juntado' : 'duplicados juntados'} ✓ (${dublagensMovidas} dublagens)`
      : `${feitos} de ${pares.length} juntados; tente de novo os que ficaram`)
  }

  const ACOES = {
    juntar,
    wiki: completarPelaWiki,
    descricao: gerarDescricao,
    sincronizar: sincronizarDublador,
    'nao-dublador': (d) => marcarNaoDublador({ id: d.id, nome: nomeDe(d) }, d.obras),
    excluir,
  }
  const escolher = (acao, d) => (d ? ACOES[acao]?.(d) : undefined)

  return { escolher, juntarVarios, juntarSemPerguntar, completando, gerandoDescricao, sincronizando, marcando, excluindo, juntando, juntandoVarios }
}
