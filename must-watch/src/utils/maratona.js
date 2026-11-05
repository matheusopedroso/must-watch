/*
 * Plano de maratona: "quero terminar esta temporada até sexta". O app divide os episódios que
 * faltam pelos dias até o prazo e avisa no celular, uma vez por dia, na hora escolhida: "Hoje:
 * T2E4 e E5 (1h50)". Se você atrasar, o resto se espalha pelos dias que sobraram; se já viu a
 * parte do dia, não avisa. Regras puras (testadas) — a tela: components/serie/ModalMaratona.vue;
 * o banco: repositorios/maratonas.js (maratonas/{uid}_{serieId}); o aviso: functions/maratona.js,
 * que usa estas mesmas regras (via utils/paraServidor.js).
 *
 * Dias em "AAAA-MM-DD" no horário de Brasília (o servidor roda em UTC).
 */

export const HORARIOS = [12, 18, 20, 22]
export const HORA_PADRAO = 20
export const MAX_EPISODIOS = 200 // um plano grande demais não cabe no documento (e não é maratona)
const FUSO = 'America/Sao_Paulo'

/* o dia (AAAA-MM-DD) e a hora em Brasília de um instante (o servidor roda em UTC) */
const BRASILIA = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
const partes = (ts) => Object.fromEntries(BRASILIA.formatToParts(new Date(ts)).map((p) => [p.type, p.value]))
export const diaEm = (ts = Date.now()) => { const p = partes(ts); return `${p.year}-${p.month}-${p.day}` }
export const horaEm = (ts = Date.now()) => Number(partes(ts).hour)

/* soma dias a um "AAAA-MM-DD" (meio-dia UTC: sem tropeçar em horário de verão) */
export function somarDias(dia, n) {
  const d = new Date(`${dia}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
/* dias de hoje até o prazo, contando os dois (hoje até hoje = 1); prazo passado = 0 ou menos */
export const diasAte = (hoje, ate) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 86400000) + 1
const diaDaSemana = (dia) => new Date(`${dia}T12:00:00Z`).getUTCDay() // 0 domingo … 6 sábado

/* os prazos rápidos: amanhã, a próxima sexta, o próximo domingo, 1 e 2 semanas */
export function prazosRapidos(hoje) {
  const ate = (alvo) => somarDias(hoje, ((alvo - diaDaSemana(hoje) + 7) % 7) || 7)
  const lista = [
    { id: 'amanha', rotulo: 'Amanhã', dia: somarDias(hoje, 1) },
    { id: 'sexta', rotulo: 'Sexta', dia: ate(5) },
    { id: 'domingo', rotulo: 'Domingo', dia: ate(0) },
    { id: 'semana', rotulo: '1 semana', dia: somarDias(hoje, 7) },
    { id: 'duas', rotulo: '2 semanas', dia: somarDias(hoje, 14) },
  ]
  const vistos = new Set()
  return lista.filter((p) => !vistos.has(p.dia) && vistos.add(p.dia))
}

/*
 * O que dá para pôr no plano: as duas primeiras temporadas com episódios lançados que você não viu
 * e, com mais de uma, "ficar em dia" (todas). Especiais (temporada 0) não entram.
 *   temporadas: [{ numero, episodios: [{ numero, nome, data, duracao }] }]
 * → [{ id: 't2' | 'tudo', rotulo, episodios: [{ t, e, nome, min }] }]
 */
export function alvosDaMaratona(temporadas, vistoEp, hoje) {
  const porTemporada = (temporadas || [])
    .filter((t) => t.numero > 0)
    .sort((a, b) => a.numero - b.numero)
    .map((t) => ({
      numero: t.numero,
      episodios: (t.episodios || [])
        .filter((e) => e.data && e.data <= hoje && !vistoEp(t.numero, e.numero))
        .sort((a, b) => a.numero - b.numero)
        .map((e) => ({ t: t.numero, e: e.numero, nome: String(e.nome || '').slice(0, 80), min: Number(e.duracao) || 0 })),
    }))
    .filter((t) => t.episodios.length)
  // a temporada onde você está e a seguinte (mais que isso vira uma fileira de botões); o resto, no "ficar em dia"
  const alvos = porTemporada.slice(0, 2).map((t) => ({ id: `t${t.numero}`, rotulo: `Terminar a temporada ${t.numero}`, episodios: t.episodios.slice(0, MAX_EPISODIOS) }))
  if (porTemporada.length > 1) {
    alvos.push({ id: 'tudo', rotulo: 'Ficar em dia', episodios: porTemporada.flatMap((t) => t.episodios).slice(0, MAX_EPISODIOS) })
  }
  return alvos
}

/* a média de duração, para episódio sem duração no TMDB (senão 45 min) */
const minutosDe = (lista) => {
  const conhecidos = lista.filter((e) => e.min > 0)
  const media = conhecidos.length ? conhecidos.reduce((s, e) => s + e.min, 0) / conhecidos.length : 45
  return lista.reduce((s, e) => s + (e.min > 0 ? e.min : media), 0)
}

/*
 * A conta do plano: quantos por dia e quanto tempo.
 *   faltam  os episódios que ainda faltam, na ordem
 *   vistosHoje  quantos do plano você já viu hoje (contam na parte de hoje)
 * → { dias, porDia, hoje: [os de hoje que faltam], minutosHoje, minutosPorDia, atrasado, fim }
 */
export function contaDoPlano(faltam, hoje, ate, vistosHoje = 0) {
  const dias = diasAte(hoje, ate)
  const fim = !faltam.length
  if (dias < 1) return { dias, porDia: faltam.length, hoje: [], minutosHoje: 0, minutosPorDia: 0, atrasado: !fim, fim }
  const porDia = Math.ceil((faltam.length + vistosHoje) / dias)
  const deHoje = faltam.slice(0, Math.max(0, porDia - vistosHoje))
  return {
    dias,
    porDia,
    hoje: deHoje,
    minutosHoje: Math.round(minutosDe(deHoje)),
    minutosPorDia: Math.round(minutosDe(faltam) / dias),
    atrasado: false,
    fim,
  }
}

/* "45 min", "1h50", "2h" */
export function duracaoTexto(min) {
  const m = Math.max(0, Math.round(Number(min) || 0))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`
}

/* "T2E4", "T2E4 e E5", "T2E4, E5 e E6", "T2E10 e T3E1" */
export function rotuloEpisodios(lista) {
  const partes = lista.map((ep, i) => (i > 0 && lista[i - 1].t === ep.t ? `E${ep.e}` : `T${ep.t}E${ep.e}`))
  if (partes.length <= 1) return partes[0] || ''
  return `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`
}

/* "sexta (7/11)" para o aviso e para a tela */
export function diaTexto(dia, hoje) {
  const n = diasAte(hoje, dia)
  if (n === 1) return 'hoje'
  if (n === 2) return 'amanhã'
  const nome = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][diaDaSemana(dia)]
  return `${nome} (${Number(dia.slice(8, 10))}/${Number(dia.slice(5, 7))})`
}

/*
 * O aviso do dia (functions/maratona.js), ou null quando não há o que avisar (a parte de hoje
 * já foi vista). acao: 'avisar' | 'terminou' | 'venceu' (os dois últimos encerram o plano).
 *   plano: { nome, serieId, ate }
 */
export function avisoDoDia(plano, faltam, hoje, vistosHoje = 0) {
  const base = { serieId: plano.serieId }
  if (!faltam.length) {
    return { ...base, acao: 'terminou', titulo: `${plano.nome}: plano cumprido!`, corpo: 'Você terminou a maratona dentro do prazo. Bom demais.', link: `/titulo/serie/${plano.serieId}` }
  }
  const conta = contaDoPlano(faltam, hoje, plano.ate, vistosHoje)
  if (conta.atrasado) {
    return { ...base, acao: 'venceu', titulo: `${plano.nome}: o prazo acabou`, corpo: `Ficaram ${faltam.length} ${faltam.length === 1 ? 'episódio' : 'episódios'}. Quer fazer um plano novo?`, link: `/titulo/serie/${plano.serieId}` }
  }
  if (!conta.hoje.length) return null
  const primeiro = conta.hoje[0]
  const resto = faltam.length - conta.hoje.length
  return {
    ...base,
    acao: 'avisar',
    titulo: `${plano.nome} · hoje: ${rotuloEpisodios(conta.hoje)}`,
    corpo: `${duracaoTexto(conta.minutosHoje)} hoje.${resto ? ` Depois, faltam ${resto} até ${diaTexto(plano.ate, hoje)}.` : ' É o último dia do plano!'}`,
    link: `/episodio/${plano.serieId}/${primeiro.t}/${primeiro.e}`,
  }
}
