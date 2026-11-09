/*
 * O nome do personagem na dublagem brasileira. O TMDB guarda o personagem como veio no crédito
 * original e não traduz ("Satoshi", "Musashi", "Kojiro" em Pokémon); a ficha da dublagem (Dublagem
 * Wiki, DubLanet) traz o nome que o público daqui conhece ("Ash Ketchum", "Jessie", "James").
 * A importação grava esse nome em dublagens/{obra}.atores[atorId].personagem e o app mostra ele
 * no lugar do original, que continua na dica e na busca do elenco.
 *
 *   nomeDaFicha(linha, ator)            → o nome da ficha para gravar, ou null (vazio, só
 *                                         figuração, ou o mesmo do TMDB)
 *   comPersonagemDublado(pessoa, nome)  → a pessoa com `personagem` brasileiro e `personagemOriginal`
 *   nomesParaGravar(casadas, atores)    → { atorId: nome } que faltam numa obra já importada
 *                                         (Admin → "Nomes dos personagens")
 *
 * Só regra; testes em tests/personagem-dublado.test.mjs.
 */
import { analisarPersonagem, personagemPtBr } from '@/utils/personagem'
import { paraComparar } from '@/utils/texto'
import { imagemDoPapel } from '@/utils/papelDublador'

export const MAX_PERSONAGEM_DUBLADO = 200

const limpo = (texto) => String(texto || '').replace(/\s+/g, ' ').trim()

export function nomeDaFicha(linha, ator) {
  const bruto = limpo(linha?.personagem)
  if (!bruto) return null
  // "Ash Ketchum (1ª temporada)", "Vozes adicionais": o que identifica o personagem, sem anotação
  const { nome } = analisarPersonagem(bruto)
  if (!nome) return null
  const doTmdb = paraComparar(analisarPersonagem(personagemPtBr(ator?.personagem || '')).nome)
  if (paraComparar(nome) === doTmdb) return null
  return nome.slice(0, MAX_PERSONAGEM_DUBLADO)
}

export function comPersonagemDublado(pessoa, nome) {
  if (!pessoa || !nome || nome === pessoa.personagem) return pessoa
  // papel de voz: o "(voz)" continua, como nos outros do elenco
  const voz = /\(voz\)/i.test(pessoa.personagem || '') && !/\(voz\)/i.test(nome) ? ' (voz)' : ''
  return { ...pessoa, personagem: `${nome}${voz}`, personagemOriginal: pessoa.personagem || null }
}

/*
 * Os nomes que uma obra já importada ganha ao reler a ficha: só para quem já tem dublador gravado
 * (o ator casou com a linha certa quando foi importado) e só o que é novo.
 *   casadas: [{ linha, ator }] (as linhas da ficha com o ator do elenco que casou)
 *   atores:  dublagens/{obra}.atores
 */
export function nomesParaGravar(casadas = [], atores = {}) {
  const nomes = {}
  for (const { linha, ator } of casadas) {
    const id = String(ator?.id || '')
    const gravado = atores?.[id]
    if (!id || nomes[id] || !Array.isArray(gravado?.lista) || !gravado.lista.length) continue
    const nome = nomeDaFicha(linha, ator)
    if (nome && nome !== gravado.personagem) nomes[id] = nome
  }
  return nomes
}

/*
 * As fotos dos personagens que uma obra já importada ganha ao reler a ficha (a coluna "Imagens" da
 * tabela; antes, a importação não as guardava): cada dublador gravado recebe a imagem da linha dele,
 * só quem ainda não tem. Ninguém entra nem sai; nada além de `imagem` muda.
 *   casadas: [{ linha, ator }] · atores: dublagens/{obra}.atores
 *   urls:    Map(arquivo da wiki → endereço) (services/dublagemWiki/api.js → urlsDasImagensWiki)
 * → { [atorId]: lista } só das listas que mudaram (a lista inteira, para gravar o campo dela)
 */
export function imagensParaGravar(casadas = [], atores = {}, urls = new Map()) {
  const listas = {}
  const mudaram = new Set()
  for (const { linha, ator } of casadas) {
    const id = String(ator?.id || '')
    const gravado = atores?.[id]
    if (!/^\d+$/.test(id) || !Array.isArray(gravado?.lista) || !gravado.lista.length) continue
    const lista = listas[id] || (listas[id] = gravado.lista.map((d) => ({ ...d })))
    for (const d of linha?.dubladores || []) {
      const url = imagemDoPapel(urls.get(d.imagemArquivo))
      if (!url) continue
      const alvo = lista.find((x) => !x.imagem && paraComparar(x.nome) === paraComparar(d.nome))
      if (!alvo) continue
      alvo.imagem = url
      mudaram.add(id)
    }
  }
  return Object.fromEntries([...mudaram].map((id) => [id, listas[id]]))
}

/* os arquivos de imagem das linhas casadas (para resolver em endereços de uma vez) */
export const arquivosDasLinhas = (casadas = []) =>
  [...new Set(casadas.flatMap(({ linha }) => (linha?.dubladores || []).map((d) => d.imagemArquivo)).filter(Boolean))]
