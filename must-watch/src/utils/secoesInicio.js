/*
 * Seções da Início que a pessoa organiza (Ajustes → Conteúdo → Seções da Início): ordem e quais
 * aparecem. O padrão é a ordem abaixo, tudo ligado. Guarda só o que mudou (config.home):
 *   { ordem: ['estreias', 'sugestoes', …], ocultas: ['pluto'] }
 * Seção nova (que não está na ordem salva) entra sozinha na posição padrão; id que deixou de
 * existir é ignorado. Seção desligada nem é montada: não busca nada (TMDB/Firestore).
 * "sugestoes" (o carrossel) é fixa: muda de lugar, mas não desliga.
 * Testes em tests/secoes-inicio.test.mjs.
 */
export const SECOES_INICIO = [
  { id: 'continuar', rotulo: 'Continuar assistindo', descricao: 'O que você começou a ver (com conta).' },
  { id: 'estreias', rotulo: 'Suas estreias', descricao: 'Episódios novos e estreias do que você acompanha.' },
  { id: 'sugestoes', rotulo: 'Sugestões para você', descricao: 'Os títulos sorteados do dia.', fixa: true },
  { id: 'porque', rotulo: 'Porque você viu…', descricao: 'Parecidos com algo que você assistiu.' },
  { id: 'dublagem', rotulo: 'Com a voz de…', descricao: 'Títulos de um dublador em destaque na semana.' },
  { id: 'pluto', rotulo: 'Agora na Pluto TV', descricao: 'Filmes passando agora, de graça.' },
  { id: 'gratis', rotulo: 'Filmes grátis nos streamings', descricao: 'Filmes de graça (com anúncios).' },
]
export const HOME_PADRAO = { ordem: [], ocultas: [] }
const PADRAO = SECOES_INICIO.map((s) => s.id)

/* → [{ ...seção, ligada }] na ordem escolhida (com as novas encaixadas na posição padrão) */
export function secoesOrdenadas(home = HOME_PADRAO) {
  const salvas = (home?.ordem || []).filter((id, i, a) => PADRAO.includes(id) && a.indexOf(id) === i)
  const ordem = [...salvas]
  for (const id of PADRAO) {
    if (ordem.includes(id)) continue
    // entra logo depois de todas as que vêm antes dela no padrão (ou no começo)
    const posicoes = PADRAO.slice(0, PADRAO.indexOf(id)).map((a) => ordem.indexOf(a)).filter((i) => i >= 0)
    ordem.splice(posicoes.length ? Math.max(...posicoes) + 1 : 0, 0, id)
  }
  const ocultas = new Set(home?.ocultas || [])
  return ordem.map((id) => {
    const s = SECOES_INICIO.find((x) => x.id === id)
    return { ...s, ligada: s.fixa || !ocultas.has(id) }
  })
}

/* ids que a Início mostra, em ordem */
export const secoesVisiveis = (home) => secoesOrdenadas(home).filter((s) => s.ligada).map((s) => s.id)

/* sobe (-1) ou desce (+1) uma seção → novo config.home */
export function moverSecao(home, id, passo) {
  const ordem = secoesOrdenadas(home).map((s) => s.id)
  const i = ordem.indexOf(id)
  const j = i + passo
  if (i < 0 || j < 0 || j >= ordem.length) return home
  ;[ordem[i], ordem[j]] = [ordem[j], ordem[i]]
  return { ...home, ordem: igualAoPadrao(ordem) ? [] : ordem }
}

/* liga/desliga (a fixa não desliga) → novo config.home */
export function alternarSecao(home, id, ligada) {
  if (SECOES_INICIO.find((s) => s.id === id)?.fixa) return home
  const ocultas = new Set(home?.ocultas || [])
  if (ligada) ocultas.delete(id)
  else ocultas.add(id)
  return { ...home, ocultas: [...ocultas] }
}

export const ehPadrao = (home) => !(home?.ocultas || []).length && igualAoPadrao(secoesOrdenadas(home).map((s) => s.id))
const igualAoPadrao = (ordem) => ordem.every((id, i) => id === PADRAO[i])
