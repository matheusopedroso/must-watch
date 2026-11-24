/*
 * O rosto da página do personagem (/personagem/:tipo/:id/:slug): a melhor imagem do mesmo personagem
 * entre as obras dos dubladores dele que o app já tem na sessão (o índice de cada dublador, aberto
 * antes na página dele: nenhuma leitura a mais). A regra é a do card do dublador (utils/melhorImagem.js):
 * a escolhida à mão ganha da wiki, e a da wiki de filme que ainda não lançou fica por último.
 * Só conta o mesmo papel do mesmo ator original (o Knuckles do Idris Elba no Sonic 3 e no Sonic 4),
 * para um nome comum ("Policial") não puxar o rosto de outro personagem.
 *   nome   o personagem desta página
 *   atual  { imagem, ano } desta obra
 *   atores ids dos atores originais do papel nesta obra
 *   obras  as entradas do índice dos dubladores ({ personagem, personagemImagem, imagensPorPapel, atorId, ano })
 * Testes em tests/imagem-personagem.test.mjs.
 */
import { chaveDoPersonagem } from './personagensDaObra.js'
import { imagemDoPapelNoCredito } from './papelDublador.js'
import { obraLancada, pesoDaImagem } from './melhorImagem.js'

export function melhorRosto(nome, atual = {}, atores = [], obras = []) {
  const alvo = chaveDoPersonagem(nome)
  const dosAtores = new Set((atores || []).map(String))
  let melhor = { imagem: atual?.imagem || null, peso: pesoDaImagem(atual?.imagem, { lancada: obraLancada(atual?.ano) }) }
  if (!alvo) return melhor.imagem
  for (const o of obras || []) {
    if (!o || !dosAtores.has(String(o.atorId))) continue
    const papeis = String(o.personagem || '').split(/\s+\/\s+/).map((p) => p.trim()).filter(Boolean)
    papeis.forEach((papel, i) => {
      if (chaveDoPersonagem(papel) !== alvo) return
      const imagem = imagemDoPapelNoCredito(o, papel, i, papeis.length)
      const peso = pesoDaImagem(imagem, { lancada: obraLancada(o.ano) })
      if (peso > melhor.peso) melhor = { imagem, peso }
    })
  }
  return melhor.imagem
}
