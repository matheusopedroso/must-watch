/*
 * "Não me mostre": gêneros que a pessoa não quer ver e títulos que ela escondeu um a um
 * (Perfil → Conteúdo → Não me mostre, e o "⋮ Mais" da página do título).
 *
 *   { generos: [27, 99], titulos: [{ chave, titulo }] }
 *
 * O filtro é todo no aparelho — nada de consulta nova: a lista já veio do TMDB, aqui só
 * se tira o que a pessoa não quer. Guardar o título junto da chave é de propósito: a tela
 * que lista os escondidos mostra o nome sem precisar consultar o TMDB de novo.
 *
 * Onde entra: nas telas que montam listas (grades e faixas). O que está escondido some da
 * descoberta, mas continua acessível pelo link direto e pela busca — esconder não é apagar.
 *
 * Testes em tests/nao-mostrar.test.mjs.
 */
export const NAO_MOSTRAR_PADRAO = { generos: [], titulos: [] }

export const LIMITE_TITULOS = 300 // o suficiente para uma vida de uso, e evita documento gordo

const chavesDe = (naoMostrar) => new Set((naoMostrar?.titulos || []).map((t) => t.chave))

export function estaOculto(midia, naoMostrar) {
  if (!midia || !naoMostrar) return false
  if (chavesDe(naoMostrar).has(midia.chave)) return true
  const bloqueados = naoMostrar.generos || []
  if (!bloqueados.length) return false
  return (midia.generoIds || []).some((id) => bloqueados.includes(id))
}

/* a mesma coisa para uma lista inteira, montando o Set uma vez só */
export function semOcultos(lista, naoMostrar) {
  if (!Array.isArray(lista) || !lista.length) return lista || []
  const chaves = chavesDe(naoMostrar)
  const generos = naoMostrar?.generos || []
  if (!chaves.size && !generos.length) return lista
  return lista.filter((m) => !chaves.has(m?.chave)
    && !(m?.generoIds || []).some((id) => generos.includes(id)))
}

export function alternarGenero(naoMostrar, generoId, bloquear) {
  const atuais = naoMostrar?.generos || []
  const tem = atuais.includes(generoId)
  if (bloquear === tem) return naoMostrar
  return {
    ...naoMostrar,
    generos: bloquear ? [...atuais, generoId] : atuais.filter((g) => g !== generoId),
  }
}

export function ocultarTitulo(naoMostrar, midia) {
  if (!midia?.chave) return naoMostrar
  const atuais = naoMostrar?.titulos || []
  if (atuais.some((t) => t.chave === midia.chave)) return naoMostrar
  const novo = [...atuais, { chave: midia.chave, titulo: midia.titulo || midia.chave }]
  return { ...naoMostrar, titulos: novo.slice(-LIMITE_TITULOS) }
}

export function mostrarTitulo(naoMostrar, chave) {
  const atuais = naoMostrar?.titulos || []
  if (!atuais.some((t) => t.chave === chave)) return naoMostrar
  return { ...naoMostrar, titulos: atuais.filter((t) => t.chave !== chave) }
}

export const nadaEscondido = (naoMostrar) =>
  !(naoMostrar?.generos || []).length && !(naoMostrar?.titulos || []).length
