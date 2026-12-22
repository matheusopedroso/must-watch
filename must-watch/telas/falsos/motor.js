// a prévia de mentira do Importar dublagem: o motor (services/importarDublagem.js), o DubLanet e as escolhas guardadas
const dub = (nome, extra = {}) => ({ id: null, nome, estudio: 'Álamo', ...extra })
const linhas = () => [
  { id: 'a', situacao: 'novo', marcada: true, como: 'nome', ator: { id: 1, nome: 'Junko Takeuchi' }, linha: { original: 'Junko Takeuchi', personagem: 'Naruto Uzumaki' }, dubladores: [dub('Úrsula Bezerra', { sugestao: { id: 7, nome: 'Ursula Bezerra', obras: 41 } })] },
  { id: 'b', situacao: 'soma', marcada: true, como: 'personagem', jeito: 'parecido', noTmdb: 'Sasuke', ator: { id: 2, nome: 'Noriaki Sugiyama' }, linha: { original: 'Noriaki Sugiyama', personagem: 'Sasuke Uchiha' }, dubladores: [dub('Yuri Chesman')], existentes: [dub('Wendel Bezerra')], desativados: [{ nome: 'Taxista', motivo: 'parece papel ou crédito técnico, não pessoa' }] },
  { id: 'c', situacao: 'sem-ator', marcada: false, ator: null, linha: { original: 'Kazuhiko Inoue', personagem: 'Kakashi Hatake' }, dubladores: [dub('Márcio Araújo')] },
  // "Locução": sem ator e sem nome de pessoa — continua para escolher (o Kazuhiko Inoue vira "Só LOCAL automático")
  { id: 'e', situacao: 'sem-ator', marcada: false, ator: null, linha: { original: 'Locução', personagem: '' }, dubladores: [dub('Cido Tavares')] },
  // a wiki só diz o personagem e a voz (Digimon): o motor já devolve "Só personagem automático", sem ator
  { id: 'f', situacao: 'novo', marcada: true, como: 'escolha', jeito: 'personagem', personagemAutomatico: true, ator: { id: 'mw-personagem-tokomon', nome: '', personagem: 'Tokomon', soNoApp: true, soPersonagem: true }, linha: { original: 'Tokomon', personagem: 'Tokomon' }, dubladores: [dub('Miriam Ficher')] },
  { id: 'd', situacao: 'igual', marcada: false, como: 'nome', ator: { id: 4, nome: 'Chie Nakamura' }, linha: { original: 'Chie Nakamura', personagem: 'Sakura Haruno' }, dubladores: [dub('Tatiane Keplmair')] },
]
export async function montarLinhas() {
  return { linhas: linhas(), adicionais: ['Fábio Lucindo', 'Gilberto Baroli'], estudios: ['Álamo', 'Unidub'], ficha: null, porIdentificar: [] }
}
export const elencoParaEscolher = () => [{ id: 3, nome: 'Kazuhiko Inoue', personagem: 'Kakashi Hatake' }, { id: 5, nome: 'Хидэо Исикава', personagem: 'Itachi Uchiha' }]
export const vozesDaPrevia = async (nomes) => Object.assign(nomes.map((nome, i) => ({ id: i ? null : 9, nome })), { fora: [{ nome: 'Locução', motivo: 'parece papel ou crédito técnico, não pessoa' }] })
export const dubladorNoTmdb = async ({ nome }) => ({ id: null, local: null, nome, foto: null })
export const escolherAtor = async (l, ator) => ({ ...l, como: 'escolha', jeito: 'manual', situacao: 'novo', marcada: true, ator: ator === 'local' ? { id: 'local', soNoApp: true, nome: l.linha.original }
  : ator === 'personagem' ? { id: 'mw-personagem-x', soNoApp: true, soPersonagem: true, nome: '', personagem: l.linha.personagem } : ator })
export const entradasDaImportacao = () => ({ entradas: [], ficha: null, vozesAdicionais: null })
export const estudiosUsados = () => []
export const listaDaPendencia = async () => []
// pendências e escolhas (repositorios/dublagens/pendencias)
export const lerEscolhas = async () => ({})
export const lembrarEscolhas = async () => {}
export const guardarPendencias = async () => {}
// DubLanet (services/fontes/dublanet)
export const fonteDoDublanet = {
  id: 'dublanet',
  async ler({ tid }) {
    return { texto: 'Naruto: Úrsula Bezerra', fonte: { nome: 'DubLanet', url: '#', titulo: `Tópico ${tid}` }, respostas: [{ autor: 'fã', texto: 'O Kakashi é o Márcio Araújo\nna fase clássica.' }] }
  },
}

// a prévia única (22/12/2026): ao abrir (admin), a wiki e o DubLanet achados juntos — só no caso ?juntas
const juntas = () => new URLSearchParams(location.search).has('juntas')
const daFonte = (lista, ficha = null) => ({ linhas: lista, adicionais: [], estudios: ['Álamo'], ficha, porIdentificar: [] })
const junko = { id: 'a', situacao: 'novo', marcada: true, como: 'nome', ator: { id: 1, nome: 'Junko Takeuchi' }, linha: { original: 'Junko Takeuchi', personagem: 'Naruto Uzumaki' }, dubladores: [dub('Úrsula Bezerra')], novos: [dub('Úrsula Bezerra')], existentes: [] }
const noriaki = (voz) => ({ id: 'b', situacao: 'novo', marcada: true, como: 'nome', ator: { id: 2, nome: 'Noriaki Sugiyama' }, linha: { original: 'Noriaki Sugiyama', personagem: 'Sasuke Uchiha' }, dubladores: [dub(voz)], novos: [dub(voz)], existentes: [] })
export async function encontrarPaginaAutomatica() {
  return juntas() ? { pagina: { nome: 'Dublagem Wiki', url: '#', titulo: 'Naruto' }, texto: 'wiki', resultado: daFonte([{ ...junko }, noriaki('Yuri Chesman')], { versoes: [{ id: 'v1', estudio: 'Álamo', ano: '2007' }] }) } : null
}
export async function encontrarTopicoAutomatico() {
  return juntas() ? { fonte: { nome: 'DubLanet', url: '#', titulo: 'Tópico 1' }, texto: 'dublanet', respostas: [], seguras: [junko], resultado: daFonte([{ ...junko }, noriaki('Fábio Lucindo')], { versoes: [{ id: 'v1', estudio: 'Unidub' }] }) } : { motivo: 'sem-topico' }
}
