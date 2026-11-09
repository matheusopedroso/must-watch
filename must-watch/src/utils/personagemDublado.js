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
import { imagemDoPapel, papelDe } from '@/utils/papelDublador'

export const MAX_PERSONAGEM_DUBLADO = 200

const limpo = (texto) => String(texto || '').replace(/\s+/g, ' ').trim()

/*
 * Vários personagens na mesma célula ("Chaves, Beterraba (Chompiras), Doutor Chapatin, Napoleão
 * Bonaparte e Chespirito"): vale o primeiro, o principal. Separa por vírgula e pelo " e " final, fora dos
 * parênteses; só quando todas as partes são curtas (nome de personagem, não uma frase).
 */
function primeiroDaLista(texto) {
  const partes = []
  let atual = ''
  let nivel = 0
  for (const ch of texto) {
    if (ch === '(') nivel++
    if (ch === ')') nivel = Math.max(0, nivel - 1)
    if (ch === ',' && !nivel) { partes.push(atual); atual = ''; continue }
    atual += ch
  }
  partes.push(atual)
  const ultimo = partes.pop().split(/\s+e\s+(?![^(]*\))/)
  const todas = [...partes, ...ultimo].map((p) => p.trim()).filter(Boolean)
  if (todas.length < 2 || todas.some((p) => p.split(/\s+/).length > 5)) return texto
  return todas[0]
}

export function nomeDaFicha(linha, ator) {
  const bruto = primeiroDaLista(limpo(linha?.personagem))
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
 * O que uma obra já importada ganha ao reler a ficha, em cada dublador já gravado (nada além disso
 * muda; ninguém entra nem sai):
 *   - a foto do personagem (a coluna "Imagens" da tabela; antes, a importação não as guardava);
 *   - o papel, quando ele fez OUTRO personagem do mesmo ator original (anime: a seiyū da Nami
 *     criança também faz a Nojiko) e foi importado antes do campo existir — sem ele, as vozes da
 *     Nojiko apareciam como da Nami (o parser marca d.papel do mesmo jeito da importação).
 * Só preenche o que está vazio.
 *   casadas: [{ linha, ator }] · atores: dublagens/{obra}.atores
 *   urls:    Map(arquivo da wiki → endereço) (services/dublagemWiki/api.js → urlsDasImagensWiki)
 * → { listas: { [atorId]: lista } (só as que mudaram, inteiras), fotos, papeis }
 */
export function completarDaFicha(casadas = [], atores = {}, urls = new Map()) {
  const listas = {}
  const mudaram = new Set()
  let fotos = 0
  let papeis = 0
  for (const { linha, ator } of casadas) {
    const id = String(ator?.id || '')
    const gravado = atores?.[id]
    if (!/^\d+$/.test(id) || !Array.isArray(gravado?.lista) || !gravado.lista.length) continue
    const lista = listas[id] || (listas[id] = gravado.lista.map((d) => ({ ...d })))
    for (const d of linha?.dubladores || []) {
      const alvo = lista.find((x) => paraComparar(x.nome) === paraComparar(d.nome))
      if (!alvo) continue
      const url = imagemDoPapel(urls.get(d.imagemArquivo))
      if (url && !alvo.imagem) { alvo.imagem = url; fotos++; mudaram.add(id) }
      const papel = String(d.papel || '').trim()
      if (papel && !papelDe(alvo)) { alvo.papel = papel.slice(0, 80); papeis++; mudaram.add(id) }
    }
  }
  return { listas: Object.fromEntries([...mudaram].map((id) => [id, listas[id]])), fotos, papeis }
}

/* os arquivos de imagem das linhas casadas (para resolver em endereços de uma vez) */
export const arquivosDasLinhas = (casadas = []) =>
  [...new Set(casadas.flatMap(({ linha }) => (linha?.dubladores || []).map((d) => d.imagemArquivo)).filter(Boolean))]
