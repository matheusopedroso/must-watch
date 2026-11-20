/*
 * As contas da Admin → Análise além do Firestore: as funções (tempo de resposta, tempo cobrado,
 * erros) e o Storage (espaço e download contra a referência grátis). Os dados vêm de
 * functions/analiseProjeto.js. Testes em tests/analise-projeto.test.mjs.
 */
import { decimal, numero } from '@/utils/numeros'

const GB = 1024 ** 3
/*
 * A referência grátis do Cloud Storage (o "Always Free" do Google Cloud para os buckets nos EUA):
 * 5 GB guardados e 100 GB baixados por mês. Aproximada: a fatura é que manda.
 */
export const COTA_STORAGE = { bytes: 5 * GB, downloadMes: 100 * GB }
export const P95_LENTO = 10_000 // ms: a função que demora mais que isso em 5% das vezes merece olhar

/* 850 → "850 ms"; 1234 → "1,2 s"; 95000 → "1,6 min" */
export function duracao(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '–'
  const n = Number(ms)
  if (n < 1000) return `${numero(Math.round(n))} ms`
  if (n < 60_000) return `${decimal(n / 1000, 1)} s`
  return `${decimal(n / 60_000, 1)} min`
}

/* o tempo de instância cobrado: 45 → "45 s"; 600 → "10 min"; 7200 → "2,0 h" */
export function tempoCobrado(segundos) {
  const s = Math.max(0, Number(segundos) || 0)
  if (s < 60) return `${numero(Math.round(s))} s`
  if (s < 3600) return `${numero(Math.round(s / 60))} min`
  return `${decimal(s / 3600, 1)} h`
}

/* a fração das chamadas que deu erro (0 a 1) */
export const taxaDeErro = (f) => (f?.chamadas ? (Number(f.erros) || 0) / f.chamadas : 0)

/* as funções com algo a olhar primeiro (erro, depois lentidão), depois as mais chamadas */
export function funcoesEmOrdem(lista = []) {
  const peso = (f) => (f.erros > 0 ? 2 : 0) + (f.p95 >= P95_LENTO ? 1 : 0)
  return [...lista].sort((a, b) => peso(b) - peso(a) || b.chamadas - a.chamadas)
}

/*
 * O Storage: { bytes, objetos, baixados: [[fimDoDia, bytes]] } →
 *   { bytes, objetos, fracaoEspaco, porDia: [{ fim, bytes }], mes (o baixado nos últimos 30 dias), fracaoDownload }
 */
export function resumoDoStorage(s = {}) {
  const porDia = (s?.baixados || []).map(([fim, bytes]) => ({ fim: Number(fim), bytes: Number(bytes) || 0 }))
  const mes = porDia.reduce((t, d) => t + d.bytes, 0)
  const bytes = Number(s?.bytes) || 0
  return {
    bytes,
    objetos: s?.objetos === null || s?.objetos === undefined ? null : Number(s.objetos),
    fracaoEspaco: bytes / COTA_STORAGE.bytes,
    porDia,
    mes,
    fracaoDownload: mes / COTA_STORAGE.downloadMes,
  }
}
