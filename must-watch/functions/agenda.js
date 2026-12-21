/*
 * O relógio das rotinas (21/12/2026): no lugar de 14 tarefas no Cloud Scheduler (US$ 0,10 por tarefa por mês, 3
 * grátis por conta), 2 — o `relogio` (a cada 15 min) e a `rotinaDeDomingo` (functions/index.js).
 * Cada módulo registra a rotina com agendar('nome', opcoes, executar) — as mesmas opções do onSchedule
 * (schedule, timeZone, secrets, memory…) — e esta lista decide quem roda em cada quarto de hora.
 *   leves:   rodam no relógio quando o horário cai no quarto de hora atual ([hh:mm, hh:mm+15)); horário fora
 *            da grade roda no começo do quarto (vigia :17 → :15). As de 512 MiB ou mais (MEMORIA_EM_FILA: antes cada
 *            uma tinha a própria instância) vão EM FILA, uma por vez, e as outras EM PARALELO com a fila — o
 *            relógio tem 1 GiB (09:00: episódios + Pluto + bolão juntos passariam disso)
 *   pesadas: memory 2GiB; rodam na rotinaDeDomingo, EM SEQUÊNCIA, na ordem do horário (todas de domingo)
 * Por que não Pub/Sub nem Cloud Tasks: a conta do CI não cria tópicos (functions/freioDeCusto.js).
 * Design: docs/superpowers/specs/2026-12-21-relogio-das-rotinas-design.md · Testes: tests/relogio-das-rotinas.test.mjs
 */
const FUSO = 'America/Sao_Paulo'
const GRUPO_PESADO = '2GiB'
const MEMORIA_EM_FILA = new Set(['512MiB', '1GiB'])
const DIAS = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }

/* o horário do onSchedule → { minutos, horas, diasSemana } (campos de cron); dia do mês e mês: só '*' */
function camposDoAgendamento(texto) {
  const s = String(texto || '').trim()
  let m = /^every (\d+) minutes$/.exec(s)
  if (m && 60 % Number(m[1]) === 0) return { minutos: `*/${m[1]}`, horas: '*', diasSemana: '*' }
  m = /^every (\d+) hours$/.exec(s)
  if (m && 24 % Number(m[1]) === 0) return { minutos: '0', horas: `*/${m[1]}`, diasSemana: '*' }
  m = /^every (sunday|monday|tuesday|wednesday|thursday|friday|saturday) (\d{1,2}):(\d{2})$/.exec(s)
  if (m) return { minutos: String(Number(m[3])), horas: String(Number(m[2])), diasSemana: String(DIAS[m[1]]) }
  const partes = s.split(/\s+/)
  if (partes.length === 5 && partes[2] === '*' && partes[3] === '*') return { minutos: partes[0], horas: partes[1], diasSemana: partes[4] }
  throw new Error(`horário que o relógio não entende: "${texto}"`)
}

/* um campo de cron ('*', '*\/N', 'N', 'a,b', 'a-b') aceita o valor? */
function aceita(campo, valor) {
  return String(campo).split(',').some((parte) => {
    if (parte === '*') return true
    const passo = /^\*\/(\d+)$/.exec(parte)
    if (passo) return valor % Number(passo[1]) === 0
    const faixa = /^(\d+)-(\d+)$/.exec(parte)
    if (faixa) return valor >= Number(faixa[1]) && valor <= Number(faixa[2])
    return /^\d+$/.test(parte) && Number(parte) === valor
  })
}

/* o quarto de hora de uma data, no horário de Brasília → { dia (0 = domingo), hora, minuto (0/15/30/45) } */
function quartoDeHora(data = new Date(), fuso = FUSO) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: fuso, weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  }).formatToParts(data).map((p) => [p.type, p.value]))
  const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(partes.weekday)
  return { dia, hora: Number(partes.hour), minuto: Math.floor(Number(partes.minute) / 15) * 15 }
}

/* as rotinas cujo horário cai no quarto de hora da data */
function devidasNoQuarto(rotinas = [], data = new Date()) {
  const q = quartoDeHora(data)
  return rotinas.filter((r) => {
    const c = r.campos
    if (!aceita(c.diasSemana, q.dia) || !aceita(c.horas, q.hora)) return false
    for (let m = q.minuto; m < q.minuto + 15; m++) if (aceita(c.minutos, m)) return true
    return false
  })
}

// a hora em minutos do dia (para a ordem das pesadas): o primeiro valor fixo de cada campo
const minutoDoDia = (c) => (Number(String(c.horas).split(/[,-]/)[0]) || 0) * 60 + (Number(String(c.minutos).split(/[,-]/)[0]) || 0)

function criarAgenda() {
  const rotinas = []
  const nomes = new Set()
  return {
    agendar(nome, opcoes, executar) {
      if (nomes.has(nome)) throw new Error(`rotina repetida: ${nome}`)
      nomes.add(nome)
      rotinas.push({ nome, opcoes: opcoes || {}, executar, campos: camposDoAgendamento(opcoes?.schedule) })
    },
    leves: () => rotinas.filter((r) => r.opcoes.memory !== GRUPO_PESADO),
    pesadas: () => rotinas.filter((r) => r.opcoes.memory === GRUPO_PESADO).sort((a, b) => minutoDoDia(a.campos) - minutoDoDia(b.campos)),
    // os segredos de um grupo, sem repetir (o defineSecret de cada módulo; o nome identifica)
    segredos(lista) {
      const vistos = new Map()
      for (const r of lista) for (const s of r.opcoes.secrets || []) if (s && !vistos.has(s.name)) vistos.set(s.name, s)
      return [...vistos.values()]
    },
    // → [{ nome, ok, ms, erro? }] na ordem da lista; o erro de uma não para as outras
    async rodar(lista, { emParalelo = true, log = null } = {}) {
      const uma = async (r) => {
        const inicio = Date.now()
        try {
          await r.executar()
          return { nome: r.nome, ok: true, ms: Date.now() - inicio }
        } catch (erro) {
          log?.error?.(`[relógio] ${r.nome} falhou: ${erro?.message || erro}`)
          return { nome: r.nome, ok: false, ms: Date.now() - inicio, erro: String(erro?.message || erro) }
        }
      }
      if (emParalelo) {
        // as de memória grande em fila (uma por vez); as outras em paralelo com a fila. A saída segue a lista.
        const fila = lista.filter((r) => MEMORIA_EM_FILA.has(r.opcoes.memory))
        const resultados = new Map()
        const emFila = (async () => { for (const r of fila) resultados.set(r, await uma(r)) })()
        await Promise.all([emFila, ...lista.filter((r) => !fila.includes(r)).map(async (r) => { resultados.set(r, await uma(r)) })])
        return lista.map((r) => resultados.get(r))
      }
      const saida = []
      for (const r of lista) saida.push(await uma(r))
      return saida
    },
  }
}

module.exports = { FUSO, GRUPO_PESADO, MEMORIA_EM_FILA, camposDoAgendamento, quartoDeHora, devidasNoQuarto, criarAgenda }
