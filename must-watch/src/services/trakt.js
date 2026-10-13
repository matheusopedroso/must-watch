/* Integração Trakt.
 *
 * As Cloud Functions do Trakt continuam sendo https.onCall. Aqui usamos o
 * protocolo HTTP oficial de callable diretamente, evitando carregar
 * firebase/functions no bundle do navegador.
 */
import { garantirUsuarioFirebase, obterUsuarioFirebase } from '@/services/firebase/base'

const FUNCTIONS_BASE_URL = 'https://southamerica-east1-filmtoday-1276.cloudfunctions.net'

function conectadoLocalmente() {
  try {
    const raw = window.localStorage.getItem('mustwatch:trakt')
    return Boolean(raw && JSON.parse(raw)?.conectado)
  } catch {
    return false
  }
}

/*
 * exigeConta: true só em quem é AÇÃO do usuário (conectar, sincronizar, desconectar) —
 * aí a conta de visitante pode nascer. Consultar o status é leitura: sem sessão,
 * responde "não conectado" sem criar nada.
 */
async function chamar(nome, dados = {}, { exigeConta = false } = {}) {
  const usuario = exigeConta ? await garantirUsuarioFirebase() : await obterUsuarioFirebase()
  if (!usuario) return { conectado: false, configurado: false }

  const token = await usuario.getIdToken()
  const resposta = await fetch(`${FUNCTIONS_BASE_URL}/${nome}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ data: dados }),
  })

  const texto = await resposta.text()
  let corpo = null
  try {
    corpo = texto ? JSON.parse(texto) : null
  } catch {
    corpo = null
  }

  if (!resposta.ok || corpo?.error) {
    const erro = corpo?.error || {}
    const mensagem = erro.message || `Não foi possível comunicar com o Trakt (HTTP ${resposta.status}).`
    const normalizado = new Error(mensagem)
    normalizado.code = String(erro.status || resposta.status || '')
    normalizado.details = erro.details
    throw normalizado
  }

  return corpo?.result ?? {}
}

export async function iniciarConexaoTrakt() {
  return chamar('traktAuthStart', {}, { exigeConta: true })
}

export async function statusTrakt() {
  return chamar('traktStatus')
}

// forcar: relê tudo do Trakt mesmo sem atividade nova (botão "Sincronizar agora")
export async function sincronizarTrakt({ forcar = false } = {}) {
  return chamar('traktSync', forcar ? { forcar: true } : {})
}

export async function definirFilmeTrakt(tmdbId, visto) {
  if (!tmdbId || !conectadoLocalmente()) return null
  return chamar('traktSetWatched', {
    tipo: 'filme',
    tmdbId: Number(tmdbId),
    visto: Boolean(visto),
    quando: Date.now(),
  })
}

export async function definirEpisodioTrakt(serieTmdbId, temporada, episodio, visto, quando = Date.now()) {
  if (!serieTmdbId || !temporada || !episodio || !conectadoLocalmente()) return null
  return chamar('traktSetWatched', {
    tipo: 'episodio',
    tmdbId: Number(serieTmdbId),
    temporada: Number(temporada),
    episodio: Number(episodio),
    visto: Boolean(visto),
    quando: Number(quando || Date.now()),
  })
}

export async function definirEpisodiosTrakt(serieTmdbId, temporada, episodios, visto, quando = Date.now()) {
  if (!serieTmdbId || !temporada || !Array.isArray(episodios) || !episodios.length || !conectadoLocalmente()) return null
  return chamar('traktSetWatched', {
    tipo: 'episodios',
    tmdbId: Number(serieTmdbId),
    temporada: Number(temporada),
    episodios: episodios.map((numero) => Number(numero)).filter(Boolean),
    visto: Boolean(visto),
    quando: Number(quando || Date.now()),
  })
}

export async function desconectarTrakt() {
  return chamar('traktDisconnect')
}
