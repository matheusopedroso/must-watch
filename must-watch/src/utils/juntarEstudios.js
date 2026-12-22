/*
 * "Juntar estúdios" (admin → Estúdios, 21/12/2026): os grupos que o app SUGERE; o admin confirma cada um.
 *   grafia:   o mesmo nome escrito diferente ("Iyuno Brasil/Brazil", "Scriptus Comunicação/Comunicações", o
 *             "Delart|direção_de_dublagem=…" que sobrou da wiki) — vem marcado
 *   parecido: um nome é o começo do outro ("Universal Cinergia" / "Universal Cinergia Dubbing") — vem desmarcado,
 *             porque pode ser outra empresa
 * Nomes diferentes ("Audio Corp" e "Audio News") e dois estúdios num nome ("Delart/Wan Marc") nunca viram grupo. Fica o de mais obras (o admin pode trocar).
 * Juntar = a transferência que já existe (stores/estudios → transferir, desativando a origem), que agora deixa o
 * apelido (utils/indiceEstudios.js): a próxima importação com o nome antigo grava o atual.
 * Testes em tests/juntar-estudios.test.mjs.
 */
import { semLixoDeModelo } from '@/utils/nomeEstudio'
import { semAcentoMinusculo } from '@/utils/texto'

const TROCAS = [[/\bbrazil\b/g, 'brasil'], [/\bcomunicacoes\b/g, 'comunicacao'], [/\bproducoes\b/g, 'producao'], [/\bstudios\b/g, 'studio'], [/\bestudios\b/g, 'estudio']]
const palavras = (nome) => {
  let t = semAcentoMinusculo(semLixoDeModelo(nome) || '').replace(/[^a-z0-9]+/g, ' ').trim()
  for (const [de, para] of TROCAS) t = t.replace(de, para)
  return t.split(' ').filter(Boolean)
}
/* o nome sem acento, maiúscula, pontuação, "Brazil/Brasil" e plural: igual = a mesma grafia */
export const chaveDeGrafia = (nome) => palavras(nome).join('')

const maisObras = (a, b) => (Number(b.obras) || 0) - (Number(a.obras) || 0) || a.nome.localeCompare(b.nome, 'pt-BR')
const grupo = (tipo, membros) => {
  const [ficar, ...sair] = [...membros].sort(maisObras)
  return { tipo, marcado: tipo === 'grafia', ficar, sair, obrasQueMudam: sair.reduce((n, x) => n + (Number(x.obras) || 0), 0) }
}

// dois estúdios num nome ("Delart/Wan Marc", "Rivaton e Tecnisom"): nunca entra num grupo
const doisNumNome = (nome) => /\/|\s+e\s+|\s+&\s+/i.test(String(semLixoDeModelo(nome) || ''))

export function gruposParaJuntar(estudios = []) {
  const porChave = new Map()
  for (const e of estudios) {
    if (doisNumNome(e?.nome)) continue
    const chave = chaveDeGrafia(e?.nome)
    if (!chave) continue
    if (!porChave.has(chave)) porChave.set(chave, [])
    porChave.get(chave).push(e)
  }
  const grafia = [...porChave.values()].filter((g) => g.length > 1).map((g) => grupo('grafia', g))

  // parecido: entre os que sobraram (um por grafia), um nome é o começo do outro, com a 1ª palavra de 3+ letras
  const representantes = [...porChave.values()].map((g) => [...g].sort(maisObras)[0])
  const ja = new Set()
  const parecido = []
  for (const curto of representantes) {
    const pc = palavras(curto.nome)
    if (!pc.length || pc[0].length < 3 || ja.has(curto.id)) continue
    const longos = representantes.filter((longo) => {
      const pl = palavras(longo.nome)
      return longo.id !== curto.id && !ja.has(longo.id) && pl.length > pc.length && pc.every((p, i) => p === pl[i])
    })
    if (!longos.length) continue
    ;[curto, ...longos].forEach((x) => ja.add(x.id))
    parecido.push(grupo('parecido', [curto, ...longos]))
  }
  const porTamanho = (a, b) => b.obrasQueMudam - a.obrasQueMudam
  return [...grafia.sort(porTamanho), ...parecido.sort(porTamanho)]
}
