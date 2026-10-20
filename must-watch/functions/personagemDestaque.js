/*
 * O personagem para destacar na prévia do link de um dublador ("Voz brasileira de …"): a mesma
 * regra de src/utils/personagem.js (analisarPersonagem / personagemDeDestaque / ordenarPorDestaque),
 * em CommonJS para a função. Sem anotações "(voice)", sem "Additional Voices", "Self", "Chorus"…,
 * no máximo 2 nomes, genérico traduzido e por último. Os testes rodam os mesmos casos nos dois.
 */
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const FIGURACAO = [
  /^(self|himself|herself|themselves|si mesmo|ele mesmo|ela mesma|eles mesmos|elas mesmas)$/,
  /\b(voices?|vozes|voz)\b/,
  /^(additional|adicionais?|outras?|outros?|others?|misc\.?|miscellaneous|various|varios|varias)\b/,
  /^(chorus|choir|coro|ensemble|crowd|multidao|extras?|figurantes?|background|uncredited|nao creditado)$/,
  /^(various|varios) (characters|personagens)$/,
]
const GENERICO = /^(narrator|narrador|narradora|host|co-host|apresentador|apresentadora|coapresentador|presenter|guest|convidad[oa]|judge|jurad[oa]|announcer|locutor|locutora|interviewer|entrevistador|entrevistadora)$/
// a tradução dos genéricos que aparecem na prévia (o app traduz mais em src/utils/personagem.js)
const TRADUCAO = {
  narrator: 'Narrador', host: 'Apresentador', 'co-host': 'Coapresentador', presenter: 'Apresentador',
  guest: 'Convidado', judge: 'Jurado', announcer: 'Locutor', interviewer: 'Entrevistador',
}
const MAX_NOMES = 2

function analisarPersonagem(texto) {
  const partes = String(texto || '')
    .replace(/\([^)]*(\)|$)/g, ' ').replace(/\[[^\]]*(\]|$)/g, ' ')
    .split(/\s*\/\s*/)
    .map((p) => p.replace(/^(self|himself|herself|themselves)\s+[-–—]\s+/i, '').replace(/\s+/g, ' ').trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim())
    .filter(Boolean)
  const uteis = partes.filter((p) => !FIGURACAO.some((r) => r.test(semAcento(p))))
  return {
    nome: uteis.slice(0, MAX_NOMES).join(' / '),
    nomes: uteis.length,
    cortados: partes.length - uteis.length,
    generico: uteis.length > 0 && uteis.every((p) => GENERICO.test(semAcento(p))),
  }
}

const personagemDeDestaque = (texto) => analisarPersonagem(texto).nome
  .split(' / ').map((p) => TRADUCAO[semAcento(p)] || p).join(' / ')

function pesoDoPersonagem(texto, vezes = 1) {
  const a = analisarPersonagem(texto)
  if (!a.nome) return -1
  return (a.generico ? 0 : 10) + Math.min(Math.max(vezes, 1), 5) * 2 - (a.nomes > 1 ? 2 : 0) - (a.cortados ? 3 : 0)
}

function ordenarPorDestaque(lista = [], { personagem = (o) => o.personagem, obra = (o) => o.chave } = {}) {
  const obrasDoNome = new Map()
  for (const o of lista) {
    const nome = semAcento(analisarPersonagem(personagem(o)).nome)
    if (!nome) continue
    if (!obrasDoNome.has(nome)) obrasDoNome.set(nome, new Set())
    obrasDoNome.get(nome).add(String(obra(o) ?? ''))
  }
  const peso = (o) => pesoDoPersonagem(personagem(o), obrasDoNome.get(semAcento(analisarPersonagem(personagem(o)).nome))?.size || 1)
  return lista.map((o, i) => ({ o, i, p: peso(o) })).sort((a, b) => b.p - a.p || a.i - b.i).map((x) => x.o)
}

module.exports = { analisarPersonagem, personagemDeDestaque, pesoDoPersonagem, ordenarPorDestaque }
