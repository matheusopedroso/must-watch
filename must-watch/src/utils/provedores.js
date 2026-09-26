/*
  Alguns provedores do TMDB são um "canal extra" contratado dentro de outro serviço
  (ex.: Paramount+ Amazon Channel). Separa o nome do serviço do aviso de canal extra.
*/
export function analisarProvedor(nomeOriginal) {
  const m = nomeOriginal.match(
    /^(.*?)\s+(Amazon Channel|Apple TV Channel|Roku Premium Channel|Channel)$/i,
  )
  if (m) {
    const via = m[2].replace(/Channel$/i, '').trim() || 'outro app'
    return { nome: m[1].trim(), extra: `canal extra via ${via}` }
  }
  return { nome: nomeOriginal, extra: null }
}
