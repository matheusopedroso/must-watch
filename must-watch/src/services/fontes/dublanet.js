/*
 * Fonte "DubLanet" (www.dublanet.com.br/comunidade, seção Dublapédia) — o 2º adaptador do fluxo único
 * (services/fontes/index.js tem o contrato). Junta o que o modal, a página do título, a importação
 * automática, o lote e o "Completar com o DubLanet" faziam cada um:
 *
 *   procurar(midia)          os tópicos do título no índice (indices/dublanet, montado pelo GitHub Actions),
 *                            para o admin escolher (o modal e o topo do título)
 *   candidatasDaObra(midia)  os tópicos para a escolha automática: até 5, com o filtro de animação, e os
 *                            que dá para ler sozinho (sem versão no nome: utils/indiceDublanet.js)
 *   ler({ tid, titulo }, { soCopia })  a ficha do tópico (pelo servidor: functions/dublanet.js) + o crédito pronto
 *                            → { texto, fonte, titulo, ficha, respostas, daCopia }
 *   lerDaObra(midia)         os tópicos da obra lidos de uma vez, cuidando do site fora do ar → { topicos,
 *                            paraLer, fichas: Map(tid → lido), daCopia }; falhou: erro com code 'dublanet-fora'
 *
 * Fora do ar (services/estadoDublanet.js): depois da 1ª falha, não pede mais ao fórum por um tempo e usa
 * as cópias guardadas na borda (o vigia guarda as da fila quando o site volta: functions/vigiaDublanet.js).
 * As peças de rede entram por parâmetro (criarFonteDublanet): tests/fonte-dublanet.test.mjs usa as de mentira.
 */
import { DUBLANET_NOME, fonteDublanet } from '@/utils/fichaDublanet'
import { hora } from '@/utils/datas'

/*
 * O DubLanet fora do ar (manutenção, lento: o servidor desiste em 25 s): erro com code 'dublanet-fora'.
 * Quem chama grava a wiki e guarda a obra para depois (`faltaDublanet`: services/importacaoEmLote.js e
 * composables/useImportacaoAutomatica.js → a ferramenta "Completar com o DubLanet").
 */
export const erroDublanetFora = (causa) => Object.assign(
  new Error(`o DubLanet não respondeu (${causa?.message || causa || 'sem resposta'})`), { code: 'dublanet-fora', causa },
)

/*
 * pecas() → { carregarIndice() → entradas, buscarFicha(tid, { soCopia }) → { titulo, ficha, respostas, daCopia },
 *             indice: utils/indiceDublanet.js, estado: { foraAgora(), marcarFora(motivo), marcarNoAr() } }
 */
export function criarFonteDublanet(pecas) {
  async function procurar(midia) {
    const { carregarIndice, indice } = await pecas()
    return indice.topicosDoTitulo(await carregarIndice(), { titulo: midia?.titulo, tituloOriginal: midia?.tituloOriginal, ano: midia?.data || midia?.ano, tipo: midia?.tipo })
  }

  async function candidatasDaObra(midia) {
    const { carregarIndice, indice } = await pecas()
    const topicos = indice.topicosDoTitulo(await carregarIndice(), {
      titulo: midia?.titulo, tituloOriginal: midia?.tituloOriginal, ano: midia?.data || midia?.ano, tipo: midia?.tipo,
      animacao: indice.ehAnimacao(midia),
    }, 5)
    return { topicos, paraLer: indice.topicosParaAutomatico(topicos) }
  }

  async function ler({ tid, titulo = '' }, { soCopia = false } = {}) {
    const { buscarFicha } = await pecas()
    const r = await buscarFicha(tid, soCopia ? { soCopia: true } : undefined)
    return { ...r, texto: r?.ficha || '', fonte: fonteDublanet(tid, r?.titulo || titulo) }
  }

  async function lerDaObra(midia) {
    const { estado } = await pecas()
    const { topicos, paraLer } = await candidatasDaObra(midia)
    const fichas = new Map()
    // falhou há pouco: não pede ao fórum (nem espera os 25 s de novo a cada título), mas usa as cópias guardadas na borda
    const fora = paraLer.length ? estado.foraAgora() : null
    if (fora) {
      try {
        for (const topico of paraLer) fichas.set(topico.tid, await ler(topico, { soCopia: true }))
        return { topicos, paraLer, fichas, daCopia: true }
      } catch {
        throw erroDublanetFora(`fora do ar desde ${hora(fora.desde)}; tento de novo às ${hora(fora.ate)}`)
      }
    }
    for (const topico of paraLer) {
      try {
        fichas.set(topico.tid, await ler(topico))
      } catch (erro) {
        estado.marcarFora(erro?.message || String(erro))
        throw erroDublanetFora(erro)
      }
    }
    if (paraLer.length) estado.marcarNoAr()
    return { topicos, paraLer, fichas }
  }

  return { id: 'dublanet', nome: DUBLANET_NOME, origem: 'dublanet', procurar, candidatasDaObra, ler, lerDaObra }
}

/* a do app: o índice e a ficha pelo Firebase, o estado do site no aparelho (carregados só quando usados) */
export const fonteDoDublanet = criarFonteDublanet(async () => {
  const [{ carregarIndiceDublanet }, { buscarFichaDublanet }, indice, estado] = await Promise.all([
    import('@/repositorios/indiceDublanet'), import('@/repositorios/dublanet'), import('@/utils/indiceDublanet'), import('@/services/estadoDublanet'),
  ])
  return {
    carregarIndice: carregarIndiceDublanet,
    buscarFicha: buscarFichaDublanet,
    indice,
    estado: { foraAgora: estado.dublanetForaAgora, marcarFora: estado.marcarDublanetFora, marcarNoAr: estado.marcarDublanetNoAr },
  }
})
