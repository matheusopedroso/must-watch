/*
 * Cópia de segurança (services/firebase/copiaSeguranca.js): os arquivos do Storage agrupados por
 * data e os textos da tela. Só regra; testes em tests/copia-seguranca.test.mjs.
 */
const DATA = /(\d{4})-(\d{2})-(\d{2})\.(json|csv)$/

/* [{ caminho, bytes, resumo }] → [{ data, rotulo, json?, csv? }], a mais nova primeiro */
export function copiasPorData(arquivos = []) {
  const porData = new Map()
  for (const a of arquivos) {
    const m = String(a?.caminho || '').match(DATA)
    if (!m) continue
    const data = `${m[1]}-${m[2]}-${m[3]}`
    const copia = porData.get(data) || { data, rotulo: `${m[3]}/${m[2]}/${m[1]}` }
    copia[m[4]] = { caminho: a.caminho, bytes: a.bytes || 0, resumo: a.resumo || null }
    porData.set(data, copia)
  }
  return [...porData.values()].sort((a, b) => b.data.localeCompare(a.data))
}

/* resumo gravado no arquivo ({ dublagens: "6012", … }) → "6.012 dublagens · 3.491 dubladores · …" */
export function textoDoResumo(resumo) {
  if (!resumo) return ''
  const n = (v) => Number(v || 0).toLocaleString('pt-BR')
  return [
    `${n(resumo.dublagens)} dublagens`,
    `${n(resumo.dubladores)} dubladores`,
    `${n(resumo.vinculos)} vínculos`,
    `${n(resumo.pessoas)} pessoas`,
    `${n(resumo.estudios)} estúdios`,
  ].join(' · ')
}

/* tamanho comprimido no Storage → "1,2 MB" / "640 KB" */
export function tamanhoDoArquivo(bytes = 0) {
  const kb = Number(bytes || 0) / 1024
  return kb >= 1024 ? `${(kb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(kb))} KB`
}
