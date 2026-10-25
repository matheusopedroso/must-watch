/*
 * Descobrir (DescobrirView), na parte que é só REGRA: as linhas de cada dia (uma por
 * streaming, ou por loja no VOD), o rótulo do dia, os streamings que aparecem na semana e o
 * filtro por um streaming só. Nada aqui consulta: os dados chegam prontos do TMDB.
 * Testes em tests/descobrir.test.mjs.
 *
 * Linha: { chave, nome, logo, meu?, itens: [mídia] }
 * Dia:   { chave, rotulo, estado, linhas }
 */
import { analisarProvedor } from '@/utils/provedores'

export const NOME_LOJA = 'VOD · alugar ou comprar'

/* "Netflix Standard with Ads" e "Netflix" são o mesmo serviço; "Max Amazon Channel" é o Max */
export const nomeBase = (nome) => analisarProvedor(nome).nome.replace(/\s+(standard|basic)?\s*with ads$/i, '').trim()

/* data local (não UTC), para "hoje" ser o hoje de quem está usando */
export const dataLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/* n dias antes de `hoje`, ao meio-dia (longe da troca de dia em qualquer fuso) */
export function diaAnterior(n, hoje = new Date()) {
  const d = new Date(hoje)
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - n)
  return d
}

/* "Hoje", "Ontem", "Sexta-feira, 9 de out" */
export function rotuloDia(d, hoje = new Date()) {
  const diferenca = Math.round((diaAnterior(0, hoje) - d) / 86400000)
  if (diferenca === 0) return 'Hoje'
  if (diferenca === 1) return 'Ontem'
  const texto = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/* filme só em loja (sem assinatura/grátis/anúncios): o cartão mostra "VOD" */
export const soEmLoja = (p) => Boolean(p && !p.assinatura.length && !p.gratis.length && !p.anuncios.length
  && (p.aluguel.length || p.compra.length))

/* VOD: uma linha por loja (aluguel e compra juntos; o mesmo título pode estar em várias); sem loja, fica de fora */
export function linhasDeLojas(itens) {
  const porLoja = new Map()
  for (const m of itens) {
    const p = m.lojas
    if (!p) continue
    const vistos = new Set()
    for (const s of [...p.aluguel, ...p.compra]) {
      const nome = nomeBase(s.nome).replace(/\s+(store|channel)$/i, '')
      if (vistos.has(nome)) continue
      vistos.add(nome)
      const linha = porLoja.get(nome) || { chave: `loja-${nome}`, nome, logo: s.logo, itens: [] }
      linha.itens.push(m)
      porLoja.set(nome, linha)
    }
  }
  return [...porLoja.values()].sort((a, b) => b.itens.length - a.itens.length)
}

/*
 * As linhas de um dia: uma por streaming (o mesmo serviço com ids diferentes junta pelo nome).
 * Com "Meus streamings" (`meus`: ids), só as linhas deles; sem, quem só está em loja vai para
 * a linha "alugar ou comprar". Ordem: os meus primeiro, depois quem tem mais títulos.
 */
export function linhasDoDia(itens, { vod = false, meus = [] } = {}) {
  if (vod) return linhasDeLojas(itens)
  const meusIds = new Set(meus)
  const porServico = new Map()
  const loja = []
  for (const m of itens) {
    const p = m.provedores
    const streaming = p ? [...p.assinatura, ...p.gratis, ...p.anuncios] : []
    const nomesDoTitulo = new Set()
    for (const s of streaming) {
      if (meusIds.size && !meusIds.has(s.id)) continue
      const nome = nomeBase(s.nome)
      if (nomesDoTitulo.has(nome)) continue
      nomesDoTitulo.add(nome)
      const linha = porServico.get(nome) || { chave: nome, nome, logo: s.logo, meu: false, itens: [] }
      linha.meu ||= meusIds.has(s.id)
      linha.itens.push(m)
      porServico.set(nome, linha)
    }
    if (!nomesDoTitulo.size && !meusIds.size && p && (p.aluguel.length || p.compra.length)) loja.push(m)
  }
  const linhas = [...porServico.values()].sort((a, b) => Number(b.meu) - Number(a.meu) || b.itens.length - a.itens.length)
  if (loja.length) linhas.push({ chave: 'loja', nome: NOME_LOJA, logo: null, itens: loja })
  return linhas
}

/* ─── um streaming só ──────────────────────────────────────────────────────── */

/*
 * Os streamings (ou lojas) que aparecem nos dias já carregados, para os botões do filtro:
 * [{ nome, logo, total, meu }] — total = títulos no período. Ordem: os meus, depois os com mais títulos.
 */
export function servicosDosDias(dias) {
  const porNome = new Map()
  for (const dia of dias || []) {
    for (const linha of dia.linhas || []) {
      const s = porNome.get(linha.nome) || { nome: linha.nome, logo: linha.logo, total: 0, meu: false }
      s.total += linha.itens.length
      s.meu ||= Boolean(linha.meu)
      s.logo ||= linha.logo
      porNome.set(linha.nome, s)
    }
  }
  return [...porNome.values()].sort((a, b) => Number(b.meu) - Number(a.meu) || b.total - a.total
    || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/* só a linha do streaming escolhido em cada dia (o dia sem ela fica sem linhas); sem escolha, tudo */
export function soDoServico(dias, nome) {
  if (!nome) return dias
  return dias.map((dia) => (dia.linhas ? { ...dia, linhas: dia.linhas.filter((l) => l.nome === nome) } : dia))
}

/*
 * Os títulos de um dia numa grade só (a tela mostra o dia, não a linha de cada streaming): junta
 * as linhas sem repetir quem está em dois serviços e põe os mais populares na frente. Com o filtro
 * de um streaming (soDoServico), as linhas já chegam só com ele.
 */
export function itensDasLinhas(linhas) {
  const vistos = new Set()
  const itens = []
  for (const linha of linhas || []) {
    for (const m of linha.itens || []) {
      const chave = m.chave ?? `${m.tipo}-${m.id}`
      if (vistos.has(chave)) continue
      vistos.add(chave)
      itens.push(m)
    }
  }
  return itens.sort((a, b) => (b.popularidade || 0) - (a.popularidade || 0))
}
