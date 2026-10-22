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
      const { obras } = await dublagens.carregarDadosDublador(d.id)
      const chaves = obras.filter((o) => o.atorId).map((o) => `${o.chave}|${o.atorId}`)
      const r = chaves.length ? await dublagens.transferirDublagens(d.id, pessoaDaBusca(alvo), chaves) : { ok: true, transferidas: 0 }
      if (!r.ok) { ui.avisar('Não foi possível juntar agora'); return }
      await dubladores.excluir(d.id) // já sem dublagens: só o cadastro sai
      dubladores.atualizar(String(alvo.id), { obras: (Number(alvo.obras) || 0) + (r.transferidas || 0) })
      ui.avisar(`${nome} juntado com ${alvo.nome} ✓ (${r.transferidas || 0} dublagens)`)
    } catch {
      ui.avisar('Não foi possível juntar agora')
    } finally {
      juntando.value = null
    }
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

  return { escolher, completando, gerandoDescricao, sincronizando, marcando, excluindo, juntando }
}
