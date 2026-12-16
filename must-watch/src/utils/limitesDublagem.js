/*
 * Os limites que o firestore.rules põe nos documentos de uma dublagem. Quando o lote é recusado
 * (403), o Firestore não diz qual documento passou do limite: services/firebase/dublagens/obra.js
 * lê os documentos do lote e esta regra diz qual foi. Só regra; testes em tests/limites-dublagem.test.mjs.
 * Mudou o número no firestore.rules? Mude aqui também.
 * Índices de pessoa: ~280 bytes por obra enxuta depois de domingo (utils/indiceCompacto.js, 2ª etapa);
 * o dublador vai até 2600 obras ≈ 750 KB; o ator (sem a compactação) fica em 2000 ≈ 600 KB.
 * (o Firestore aceita até 1 MB por documento; o aviso de 50% chega pouco antes desta trava).
 */
export const LIMITES_DUBLAGEM = {
  dublagens: { campo: 'atores', max: 1000, rotulo: 'atores no título' }, // a trava de segurança (o limite de verdade é 1 MB: utils/limiteAtores.js)
  dubladores: { campo: 'obras', max: 2600, rotulo: 'obras no índice do dublador' },
  atoresDublados: { campo: 'obras', max: 2000, rotulo: 'obras no índice do ator' },
}

/* as gravações [[caminho, valor]] que têm limite (são as que vale ler quando o lote falha) */
export const gravacoesComLimite = (gravacoes = []) => gravacoes.filter(([caminho]) => LIMITES_DUBLAGEM[String(caminho).split('/')[0]])

/*
 * gravacoes: [[caminho, valor]] (com merge) · atuais: { [caminho]: dados do documento | null }
 * ehApagar(valor): o valor é o "apagar este campo"
 * → [{ caminho, nome, total, max, rotulo }] dos que ficariam acima do limite depois da gravação
 */
export function conferirLimites(gravacoes = [], atuais = {}, ehApagar = () => false) {
  const excedidos = []
  for (const [caminho, valor] of gravacoesComLimite(gravacoes)) {
    const { campo, max, rotulo } = LIMITES_DUBLAGEM[String(caminho).split('/')[0]]
    const atual = atuais[caminho] || {}
    const chaves = new Set(Object.keys(atual[campo] && typeof atual[campo] === 'object' ? atual[campo] : {}))
    for (const [k, v] of Object.entries(valor?.[campo] || {})) {
      if (ehApagar(v)) chaves.delete(k)
      else chaves.add(k)
    }
    if (chaves.size > max) excedidos.push({ caminho, nome: valor?.nome || atual.nome || String(caminho).split('/')[1], total: chaves.size, max, rotulo })
  }
  return excedidos.sort((a, b) => b.total - a.total)
}

/* → a frase do aviso (null: nenhum limite explica a recusa) */
export function avisoDosLimites(excedidos = []) {
  if (!excedidos.length) return null
  const [primeiro] = excedidos
  const mais = excedidos.length > 1 ? ` (e mais ${excedidos.length - 1})` : ''
  return `Não salvou: ${primeiro.nome} passaria de ${primeiro.max} ${primeiro.rotulo} (${primeiro.total})${mais}.`
}
