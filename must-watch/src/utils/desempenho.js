/*
 * Desempenho real (Web Vitals) — as regras puras. A coleta no aparelho é a
 * services/desempenho.js; o envio, services/firebase/desempenho.js; a leitura, Admin → Desempenho.
 *
 * Duas espécies de amostra:
 *   carga   a abertura do app (só uma por carga): ttfb, fcp, lcp — da tela em que abriu
 *   visita  cada passagem por uma tela: inp (resposta ao toque) e cls (o quanto a tela pula)
 * Amostra compacta (vai num array dentro de um documento por aparelho e por dia):
 *   { k: 'carga' | 'visita', t: tela, v: build (AAAA-MM-DD), ttfb?, fcp?, lcp?, inp?, cls?, em }
 * O aparelho vai uma vez no documento: { d: 'cel' | 'pc', r: rede, m: memória, i: instalado }
 * (o build fica em cada amostra: a fila pode atravessar um deploy)
 *
 * Limites do Google (bom ≤ a, ruim > b): https://web.dev/articles/vitals
 * Testes em tests/desempenho.test.mjs.
 */

export const METRICAS = {
  lcp: { rotulo: 'Maior conteúdo (LCP)', dica: 'quando o principal da tela aparece', unidade: 'ms', bom: 2500, ruim: 4000, de: 'carga' },
  inp: { rotulo: 'Resposta ao toque (INP)', dica: 'o atraso entre tocar e a tela reagir', unidade: 'ms', bom: 200, ruim: 500, de: 'visita' },
  cls: { rotulo: 'Estabilidade (CLS)', dica: 'o quanto a tela pula enquanto carrega', unidade: '', bom: 0.1, ruim: 0.25, de: 'visita' },
  fcp: { rotulo: 'Primeiro desenho (FCP)', dica: 'quando algo aparece na tela', unidade: 'ms', bom: 1800, ruim: 3000, de: 'carga' },
  ttfb: { rotulo: 'Resposta do servidor (TTFB)', dica: 'até chegar o primeiro byte', unidade: 'ms', bom: 800, ruim: 1800, de: 'carga' },
}
export const CHAVES_METRICAS = Object.keys(METRICAS)

export const MAX_AMOSTRAS = 60 // por aparelho, entre um envio e outro
export const INTERVALO_ENVIO = 20 * 60 * 60 * 1000 // ~1 envio por dia
export const VALIDADE_DIAS = 45 // depois disso o documento expira (política de TTL no campo expiraEm)

/* o nome da tela (nome da rota) como aparece no painel */
const NOMES_TELAS = {
  home: 'Início', detalhes: 'Título', temporada: 'Temporada', episodio: 'Episódio', busca: 'Busca',
  descobrir: 'Descobrir', sessao: 'Sessão do dia', ator: 'Pessoa', diretor: 'Direção', dubladores: 'Dubladores',
  estudios: 'Estúdios', estudio: 'Estúdio', listas: 'Listas', lista: 'Lista', 'lista-publica': 'Lista pública',
  ajustes: 'Perfil', vozes: 'Vozes seguidas', retrospectiva: 'Retrospectiva', planos: 'Planos', sobre: 'Sobre',
  entrar: 'Entrar', 'boas-vindas': 'Boas-vindas',
}
export const nomeDaTela = (t) => NOMES_TELAS[t] || String(t || 'outra')

/* 'bom' | 'melhorar' | 'ruim' */
export function classificar(metrica, valor) {
  const m = METRICAS[metrica]
  if (!m || !Number.isFinite(valor)) return null
  return valor <= m.bom ? 'bom' : valor <= m.ruim ? 'melhorar' : 'ruim'
}

/* para mostrar: 1,8 s · 120 ms · 0,05 */
export function formatarMetrica(metrica, valor) {
  if (!Number.isFinite(valor)) return '—'
  if (metrica === 'cls') return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (valor >= 1000) return `${(valor / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`
  return `${Math.round(valor)} ms`
}

/* percentil pelo posto mais próximo (o p75 é o que o Google usa) */
export function percentil(valores, p = 75) {
  const ok = valores.filter(Number.isFinite).sort((a, b) => a - b)
  if (!ok.length) return null
  return ok[Math.min(ok.length - 1, Math.max(0, Math.ceil((p / 100) * ok.length) - 1))]
}

/*
 * CLS: a maior "janela" de deslocamentos — os que vêm a menos de 1 s um do outro, numa janela de
 * até 5 s. Deslocamento logo depois de um toque (hadRecentInput) é esperado e não conta.
 *   entradas: [{ startTime, value, hadRecentInput }]
 */
export function clsDe(entradas = []) {
  let maior = 0
  let janela = 0
  let inicio = 0
  let ultimo = 0
  for (const e of entradas) {
    if (!e || e.hadRecentInput || !Number.isFinite(e.value)) continue
    if (janela && e.startTime - ultimo < 1000 && e.startTime - inicio < 5000) {
      janela += e.value
    } else {
      janela = e.value
      inicio = e.startTime
    }
    ultimo = e.startTime
    maior = Math.max(maior, janela)
  }
  return Math.round(maior * 10000) / 10000
}

/*
 * INP: a pior interação, desconsiderando 1 a cada 50 (numa visita longa, um engasgo isolado
 * não define a tela). duracoes: a duração de cada interação (a maior entre os eventos dela).
 */
export function inpDe(duracoes = []) {
  const ok = duracoes.filter(Number.isFinite).sort((a, b) => b - a)
  if (!ok.length) return null
  return Math.round(ok[Math.min(ok.length - 1, Math.floor(ok.length / 50))])
}

/* o aparelho, em poucas letras */
export function aparelhoDaAmostra({ largura = 0, rede = '', memoria = null, instalado = false } = {}) {
  return {
    d: largura && largura < 760 ? 'cel' : 'pc',
    r: String(rede || '').slice(0, 8) || null,
    m: Number.isFinite(memoria) ? memoria : null,
    i: Boolean(instalado),
  }
}

const redondo = (v) => (Number.isFinite(v) && v >= 0 ? Math.round(v) : undefined)
const tela = (t) => String(t || 'outra').slice(0, 40)
const build = (v) => String(v || '').slice(0, 20) || 'sem versão'

/* a amostra da abertura (sem nenhum valor, não vale) */
export function amostraDeCarga({ tela: t, versao, ttfb, fcp, lcp, em = Date.now() }) {
  const valores = { ttfb: redondo(ttfb), fcp: redondo(fcp), lcp: redondo(lcp) }
  if (Object.values(valores).every((v) => v === undefined)) return null
  return { k: 'carga', t: tela(t), v: build(versao), ...Object.fromEntries(Object.entries(valores).filter(([, v]) => v !== undefined)), em }
}

/* a amostra de uma passagem pela tela (sem interação e sem deslocamento medido, não vale) */
export function amostraDeVisita({ tela: t, versao, inp, cls, em = Date.now() }) {
  const temInp = Number.isFinite(inp)
  const temCls = Number.isFinite(cls)
  if (!temInp && !temCls) return null
  return { k: 'visita', t: tela(t), v: build(versao), ...(temInp ? { inp: Math.round(inp) } : {}), ...(temCls ? { cls: Math.round(cls * 10000) / 10000 } : {}), em }
}

/* junta na fila do aparelho, sem passar do teto (as mais novas ficam) */
export const juntarAmostras = (fila = [], nova) => (nova ? [...fila, nova].slice(-MAX_AMOSTRAS) : fila)

/* hora de enviar: tem amostra e nunca enviou, passou o intervalo, ou a fila encheu */
export const horaDeEnviar = ({ fila = [], ultimoEnvio = 0, agora = Date.now() } = {}) =>
  fila.length > 0 && (!ultimoEnvio || fila.length >= MAX_AMOSTRAS || agora - ultimoEnvio >= INTERVALO_ENVIO)

/*
 * O painel: dos documentos ({ aparelhoId, aparelho: { d… }, amostras: [] }) ao p75 de cada métrica,
 *   geral, por tipo de aparelho, por tela e por versão.
 * → { total, geral: { lcp: { p75, n, nota } … }, porAparelho: { cel, pc }, porTela: [{ tela, n, metricas }], porVersao: [...] }
 */
function resumir(amostras) {
  const metricas = {}
  for (const chave of CHAVES_METRICAS) {
    const valores = amostras.filter((a) => a.k === METRICAS[chave].de).map((a) => a[chave]).filter(Number.isFinite)
    const p75 = percentil(valores)
    metricas[chave] = { p75, n: valores.length, nota: classificar(chave, p75) }
  }
  return metricas
}

function agrupar(lista, chaveDe, minimo) {
  const grupos = new Map()
  for (const a of lista) {
    const k = chaveDe(a)
    if (!k) continue
    if (!grupos.has(k)) grupos.set(k, [])
    grupos.get(k).push(a)
  }
  return [...grupos.entries()]
    .map(([nome, amostras]) => ({ nome, n: amostras.length, metricas: resumir(amostras) }))
    .filter((g) => g.n >= minimo)
    .sort((a, b) => b.n - a.n)
}

export function painelDeDesempenho(documentos = [], { aparelho = '', minimo = 3 } = {}) {
  const amostras = documentos.flatMap((doc) => (Array.isArray(doc?.amostras) ? doc.amostras : [])
    .filter((a) => a && (a.k === 'carga' || a.k === 'visita'))
    .map((a) => ({ ...a, d: doc.aparelho?.d || 'pc', v: a.v || 'sem versão' })))
  const filtradas = aparelho ? amostras.filter((a) => a.d === aparelho) : amostras
  return {
    total: filtradas.length,
    aparelhos: new Set(documentos.filter((d) => !aparelho || d.aparelho?.d === aparelho).map((d) => d.aparelhoId || d.id)).size,
    geral: resumir(filtradas),
    porAparelho: { cel: resumir(amostras.filter((a) => a.d === 'cel')), pc: resumir(amostras.filter((a) => a.d === 'pc')) },
    porTela: agrupar(filtradas, (a) => a.t, minimo),
    // o build mais novo primeiro (a versão é a data do build, AAAA-MM-DD: compara antes/depois de um deploy)
    porVersao: agrupar(filtradas, (a) => a.v, minimo).sort((a, b) => String(b.nome).localeCompare(String(a.nome))),
  }
}
