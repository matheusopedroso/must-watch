/*
 * O progresso da conferência (Auditoria → Para conferir): quanto da base já passou por olhos humanos.
 *   automaticas: revisao.status == 'automatica' (entrou sozinha e ninguém olhou)
 *   conferidas:  revisao.status == 'conferida' (marcada na aba Elenco ou vista na prévia ao importar)
 *   semana:      conferidas nos últimos 7 dias (revisao.em)
 *   total:       obras com voz (indices/obrasDubladas); as que não são nem uma nem outra foram cadastradas à mão
 * → { total, automaticas, conferidas, aMao, revisadas, porcentagem (0–100, inteiro), semana }
 * Testes em tests/progresso-conferencia.test.mjs.
 */
export const SETE_DIAS = 7 * 24 * 3600 * 1000

export function resumoDaConferencia({ total = 0, automaticas = 0, conferidas = 0, semana = 0 } = {}) {
  const n = (v) => Math.max(0, Number(v) || 0)
  const base = Math.max(n(total), n(automaticas) + n(conferidas))
  const aMao = base - n(automaticas) - n(conferidas)
  const revisadas = n(conferidas) + aMao
  return {
    total: base, automaticas: n(automaticas), conferidas: n(conferidas), aMao, revisadas,
    porcentagem: base ? Math.floor((100 * revisadas) / base) : 0,
    semana: Math.min(n(semana), n(conferidas)),
  }
}
