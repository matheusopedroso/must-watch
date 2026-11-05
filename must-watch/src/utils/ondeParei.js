/*
 * "Onde você parou": quando você volta a uma série depois de um tempo, um lembrete antes de
 * continuar — os últimos episódios que você viu (sinopse) e quem é quem (personagem, ator e a voz
 * brasileira). A tela: components/serie/OndeParei.vue. Aqui, as regras (puras, testadas).
 *
 * Tudo que aparece é do que você JÁ viu: os episódios até onde parou e o elenco daquela temporada.
 */

/* volta depois de pelo menos 3 semanas: quem vê toda semana não precisa do lembrete */
export const PAUSA_MINIMA = 21 * 86400000

/*
 * Onde você parou na série: o episódio mais adiante que você viu e quando viu pela última vez
 * (o mais recente de todos — marcar uma temporada inteira de uma vez dá a todos a mesma hora).
 *   mapa: { 'serie:1399:s1e3': quando, … } (o histórico de episódios)
 */
export function ondeParou(mapa, serieChave) {
  const prefixo = `${serieChave}:s`
  let onde = null
  let quando = 0
  for (const [chave, carimbo] of Object.entries(mapa || {})) {
    if (!chave.startsWith(prefixo) || !carimbo) continue
    const m = chave.slice(prefixo.length).match(/^(\d+)e(\d+)$/)
    if (!m) continue
    const temporada = Number(m[1])
    const episodio = Number(m[2])
    if (temporada < 1) continue // especiais (temporada 0) não contam como "onde parou"
    quando = Math.max(quando, Number(carimbo) || 0)
    if (!onde || temporada > onde.temporada || (temporada === onde.temporada && episodio > onde.episodio)) onde = { temporada, episodio }
  }
  return onde ? { ...onde, quando } : null
}

/* depois de onde parou? (o episódio da página: só lembra se você está indo adiante) */
export const depoisDe = (onde, temporada, episodio) =>
  Number(temporada) > onde.temporada || (Number(temporada) === onde.temporada && Number(episodio) > onde.episodio)

/*
 * Mostrar o lembrete? Você parou há pelo menos PAUSA_MINIMA e não dispensou este retorno
 * ("Já lembro": vale até você ver outro episódio). Na página de um episódio, só se ele vier
 * depois de onde parou (revendo um antigo, não).
 */
export function precisaLembrar(onde, { agora = Date.now(), dispensado = 0, alvo = null } = {}) {
  if (!onde?.quando) return false
  if (agora - onde.quando < PAUSA_MINIMA) return false
  if (dispensado && dispensado >= onde.quando) return false
  if (alvo && !depoisDe(onde, alvo.temporada, alvo.episodio)) return false
  return true
}

/* os últimos episódios que você viu da temporada onde parou (até 2), do mais antigo ao último; sem sinopse não entra */
export function ultimosParaLembrar(episodios, onde, vistoEp, max = 2) {
  return (episodios || [])
    .filter((e) => e.numero <= onde.episodio && vistoEp(e.numero) && e.sinopse)
    .sort((a, b) => a.numero - b.numero)
    .slice(-max)
}

/* quem é quem: os que mais aparecem na temporada, com personagem (até 6) */
export function quemEQuem(elenco, max = 6) {
  return (elenco || [])
    .filter((p) => p.personagem)
    .sort((a, b) => (b.episodios || 0) - (a.episodios || 0))
    .slice(0, max)
}

/* "Faz 3 semanas", "Faz 8 meses", "Faz mais de 1 ano" */
export function fazQuanto(quando, agora = Date.now()) {
  const dias = Math.max(0, Math.floor((agora - quando) / 86400000))
  if (dias < 60) {
    const semanas = Math.max(1, Math.floor(dias / 7))
    return `Faz ${semanas} ${semanas === 1 ? 'semana' : 'semanas'}`
  }
  if (dias < 365) return `Faz ${Math.floor(dias / 30)} meses`
  const anos = Math.floor(dias / 365)
  return `Faz mais de ${anos} ${anos === 1 ? 'ano' : 'anos'}`
}

/* a chave do "Já lembro" no aparelho: { serieChave: quando dispensou } (até 40 séries) */
const CHAVE_DISPENSADOS = 'mustwatch:onde-parei-dispensado'
export function lerDispensado(serieChave) {
  try { return Number(JSON.parse(localStorage.getItem(CHAVE_DISPENSADOS) || '{}')[serieChave]) || 0 } catch { return 0 }
}
export function dispensar(serieChave, agora = Date.now()) {
  try {
    const todos = JSON.parse(localStorage.getItem(CHAVE_DISPENSADOS) || '{}')
    delete todos[serieChave]
    todos[serieChave] = agora
    localStorage.setItem(CHAVE_DISPENSADOS, JSON.stringify(Object.fromEntries(Object.entries(todos).slice(-40))))
  } catch { /* sem armazenamento: só não lembra */ }
}
