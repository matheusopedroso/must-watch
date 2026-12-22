/*
 * O foco da pessoa no app: organizar o que assiste, a dublagem ou os dois.
 *
 * Não é um modo que esconde coisas: é uma predefinição que arruma o que já existe —
 *   - a ordem das seções da Início (config.home, utils/secoesInicio.js);
 *   - a aba em que o título e o episódio abrem (Detalhes ou Elenco, que traz a dublagem);
 *   - a ordem dos passos das boas-vindas (utils/boasVindas.js).
 * Escolher de novo reorganiza a Início; mexer na ordem à mão depois continua valendo.
 * Fica em config.foco e vai com a conta: '' = ainda não escolheu (o app age como "os dois"), para
 * a métrica do admin separar quem escolheu "os dois" de quem nunca escolheu.
 * Testes em tests/foco.test.mjs.
 */

export const FOCOS = [
  {
    id: 'organizar',
    curto: 'Organizar',
    rotulo: 'Organizar meus filmes e séries',
    descricao: 'O que você viu, o que falta e o próximo episódio em primeiro lugar.',
    icone: 'lista',
  },
  {
    id: 'dublagem',
    curto: 'Dublagem',
    rotulo: 'A dublagem',
    descricao: 'Quem dublou cada personagem e as vozes que você gosta em primeiro lugar.',
    icone: 'microfone',
  },
  {
    id: 'ambos',
    curto: 'Os dois',
    rotulo: 'Os dois',
    descricao: 'Organizar e dublagem, lado a lado.',
    icone: 'estrela',
  },
]
export const FOCO_PADRAO = 'ambos'
export const focoValido = (foco) => (FOCOS.some((f) => f.id === foco) ? foco : FOCO_PADRAO)
/* o que a pessoa escolheu, ou '' se ainda não escolheu (é o que vai para a conta) */
export const focoEscolhido = (foco) => (FOCOS.some((f) => f.id === foco) ? foco : '')
export const focoPorId = (foco) => FOCOS.find((f) => f.id === focoValido(foco))

/*
 * A ordem da Início de cada foco (só os ids do app; as listas promovidas seguem no fim).
 * "ambos" é a ordem padrão do app (ordem vazia = padrão).
 */
const ORDEM_DO_FOCO = {
  organizar: ['continuar', 'estreias', 'saindo', 'hoje', 'sugestoes', 'porque', 'colecoes', 'gratis', 'pluto', 'classicos', 'emAlta', 'dublagem'],
  dublagem: ['dublagem', 'emAlta', 'continuar', 'sugestoes', 'estreias', 'saindo', 'hoje', 'porque', 'colecoes', 'pluto', 'gratis', 'classicos'],
  ambos: [],
}

/*
 * A Início arrumada para o foco, mantendo o que é da pessoa: as seções que ela desligou e as
 * listas que promoveu (que voltam para o fim, na ordem em que estavam).
 */
export function homeDoFoco(foco, home = {}) {
  const listasNaOrdem = (home?.ordem || []).filter((id) => String(id).startsWith('lista:'))
  const ordem = ORDEM_DO_FOCO[focoValido(foco)]
  return {
    ...home,
    ordem: ordem.length ? [...ordem, ...listasNaOrdem] : listasNaOrdem,
    ocultas: Array.isArray(home?.ocultas) ? home.ocultas : [],
    listas: Array.isArray(home?.listas) ? home.listas : [],
  }
}

/* a aba em que o título e o episódio abrem: quem veio pela dublagem cai nas vozes — a aba Dubladores no título
   (22/12/2026; comDubladores), o Elenco no episódio */
export const abaInicialDoTitulo = (foco, { comDubladores = false } = {}) => (focoValido(foco) === 'dublagem' ? (comDubladores ? 'dubladores' : 'elenco') : 'detalhes')

/*
 * Os passos das boas-vindas depois do foco: quem veio pela dublagem traz o histórico antes das
 * vozes (as vozes sugeridas saem do que viu) e deixa os streamings para o fim.
 */
export const passosDoFoco = (foco) => (focoValido(foco) === 'dublagem'
  ? ['historico', 'vozes', 'streamings']
  : ['streamings', 'historico', 'vozes'])

/* o aviso depois de trocar */
export const avisoDoFoco = (foco) => ({
  organizar: 'Pronto: a Início começa pelo que você está vendo ✓',
  dublagem: 'Pronto: a dublagem vem primeiro na Início e nos títulos ✓',
  ambos: 'Pronto: a Início volta ao equilíbrio de sempre ✓',
}[focoValido(foco)])

/*
 * Admin → Uso: quantos escolheram cada foco (função resumoDoFoco, que só conta).
 *   contagens { organizar, dublagem, ambos, semEscolha } → { linhas, escolheram, total }
 *   linhas: um por foco, com o número e a fatia entre quem escolheu (em %, arredondada)
 */
export function distribuicaoDoFoco(contagens = {}) {
  const n = (v) => Math.max(0, Number(v) || 0)
  const escolheram = FOCOS.reduce((soma, f) => soma + n(contagens[f.id]), 0)
  const linhas = FOCOS.map((f) => ({
    id: f.id,
    rotulo: f.curto,
    n: n(contagens[f.id]),
    pct: escolheram ? Math.round((n(contagens[f.id]) / escolheram) * 100) : 0,
  }))
  return { linhas, escolheram, semEscolha: n(contagens.semEscolha), total: escolheram + n(contagens.semEscolha) }
}
