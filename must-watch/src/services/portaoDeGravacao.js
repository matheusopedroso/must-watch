/*
 * Antes de o ADMIN gravar no Firestore: confere o uso de hoje no projeto (services/usoReal.js — o Cloud
 * Monitoring, relido no máximo a cada 5 min, + o que este navegador fez depois; não lê o banco) e, perto do
 * limite grátis (utils/franquiaDiaria.js → motivoDaPausa), pergunta se quer continuar.
 *
 * Fica no ponto por onde passa TODA gravação do app (services/contadorFirestore.js → definirPortaoDeGravacao,
 * ligado em stores/conta.js só para o admin): qualquer ação — salvar dublagem, trocar imagem, destacar,
 * juntar estúdios, as que vierem depois — passa por aqui sem cada tela lembrar de conferir.
 *   - "Continuar mesmo assim": libera as gravações por LIBERACAO (30 min), para não perguntar a cada clique;
 *   - "Agora não": a gravação é recusada (erro com code 'mw/cota'); as outras da mesma ação, nos próximos
 *     segundos, também (sem uma pergunta para cada documento);
 *   - várias gravações juntas esperam a MESMA pergunta;
 *   - as ferramentas em lote (importação, completar dubladores, versões, amostras, nomes) já pausam sozinhas
 *     perto do limite: marcam marcarAutomacao() a cada item e passam sem pergunta.
 * Testes em tests/portao-gravacao.test.mjs.
 */
import { perguntaPertoDoLimite, proximaRenovacao } from '@/utils/franquiaDiaria'
import { hora } from '@/utils/datas'

export const LIBERACAO = 30 * 60 * 1000
export const JANELA_DA_AUTOMACAO = 5 * 60 * 1000
const JANELA_DO_NAO = 5 * 1000

let liberadoAte = 0
let automacaoAte = 0
let negadoAte = 0
let pendente = null

/* as ferramentas em lote: "estou rodando e cuido do limite" (vale JANELA_DA_AUTOMACAO desde a última marca) */
export function marcarAutomacao(agora = Date.now()) { automacaoAte = agora + JANELA_DA_AUTOMACAO }

export const erroDeCota = () => Object.assign(new Error('Gravação cancelada: perto do limite grátis do dia'), { code: 'mw/cota' })

/*
 * deps (para os testes): uso() → { leituras, gravacoes, exclusoes }; perguntar(opcoes) → Promise<boolean>
 * opcoes: { titulo, acao } — o texto da pergunta (sem: a genérica, com o documento que ia ser gravado)
 * → true (pode gravar) | false
 */
export function criarPortao({ uso, perguntar, agora = () => Date.now() }) {
  return async function conferirAntesDeGravar(opcoes = {}) {
    const t = agora()
    if (t < liberadoAte || t < automacaoAte) return true
    if (t < negadoAte) return false
    if (pendente) return pendente
    pendente = (async () => {
      const pergunta = perguntaPertoDoLimite(await uso(), hora(proximaRenovacao(t)), opcoes)
      if (!pergunta) return true
      const ok = Boolean(await perguntar(pergunta))
      if (ok) liberadoAte = agora() + LIBERACAO
      else negadoAte = agora() + JANELA_DO_NAO
      return ok
    })()
    try {
      return await pendente
    } finally {
      pendente = null
    }
  }
}

/* o do app: o uso real e o modal de confirmação (carregados só quando precisa) */
export const conferirAntesDeGravar = criarPortao({
  async uso() {
    const { atualizarSePreciso, usoEstimado } = await import('@/services/usoReal')
    await atualizarSePreciso().catch(() => {})
    return usoEstimado.value
  },
  async perguntar(pergunta) {
    const { useUiStore } = await import('@/stores/ui')
    return useUiStore().confirmar(pergunta)
  },
})

// só para os testes
export function _reiniciarPortao() { liberadoAte = 0; automacaoAte = 0; negadoAte = 0; pendente = null }
