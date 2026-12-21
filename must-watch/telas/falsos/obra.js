// O repositório da obra de verdade, com a lista "Para conferir" de mentira (telas/main.js → /auditoria?aba=conferir).
export * from '../../src/repositorios/dublagens/obra.js'

const DUBLANET = [
  { chave: 'serie:39793', tipo: 'serie', id: 39793, titulo: 'Chame a Parteira', vozes: 201, fonte: 'DubLanet', em: Date.UTC(2026, 11, 15, 11, 20) },
  { chave: 'filme:490132', tipo: 'filme', id: 490132, titulo: 'Green Book: O Guia', vozes: 49, fonte: 'DubLanet', em: Date.UTC(2026, 11, 14, 22, 5) },
]
export async function listarParaConferir(limite, { fonte = '' } = {}) {
  const itens = fonte && !/dublanet/i.test(fonte) ? [] : DUBLANET
  return { total: itens.length, itens: itens.slice(0, limite) }
}

export async function listarParaConferirPorFila(fila, limite, { fonte = '' } = {}) {
  const itens = fila.length ? (await listarParaConferir(limite, { fonte })).itens : []
  return { total: itens.length, itens, consultas: 1 }
}

export async function contarConferencia() { return { automaticas: 12000, conferidas: 900, semana: 40 } }
