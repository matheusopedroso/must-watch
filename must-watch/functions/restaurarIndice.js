/*
 * Restaurar o índice dos dubladores (dubladores/{id}.obras) a partir das OBRAS.
 *
 * Por que existe: em 27/10, a importação com vozes adicionais gravava `obras: {}` no dublador que
 * entrava só como voz adicional — e, no Firestore, set com merge troca o campo inteiro pelo mapa
 * vazio. ~330 dubladores perderam o índice (a página deles ficou sem os títulos). As obras
 * (dublagens/{obra}, a fonte de verdade) e atoresDublados/ não foram tocadas.
 *
 * Como restaura: o mesmo "faltando" da rotina de domingo (indices.js → encontrarOrfaos e
 * repararIndice.js → prepararReparo), sem esperar o domingo e sem apagar nada:
 *   - cada par obra + ator + dublador que está em dublagens/ e não está no índice do dublador;
 *   - a entrada sai dos dados que existem (a obra e o personagem de atoresDublados/{ator}, o
 *     estúdio e as temporadas da lista da obra);
 *   - UMA gravação por dublador (set com merge, entrada por entrada: o que ele tem hoje fica).
 * A função espelharVinculos (vinculos.js) refaz sozinha os vínculos e as páginas dos estúdios.
 *
 * Admin → Base de dados → "Restaurar índice dos dubladores": "Conferir" só calcula; "Restaurar"
 * grava. Cada um lê dublagens/ e dubladores/ inteiras, mais os atores das entradas que faltam.
 *
 * As FOTOS DOS ATORES (restaurarFotosAtores): a foto do ator só existia na entrada do índice
 * (vinha do elenco do TMDB na importação; atoresDublados/ não guarda foto), então as entradas
 * refeitas voltaram sem ela ("Quem mais dublou" sem rosto). Cada entrada sem foto ganha:
 *   1. a foto que o mesmo ator tem no índice de outro dublador (sem leitura nem consulta);
 *   2. senão, a do TMDB (/person/{id}: profile_path), uma consulta por ator.
 * Ator que o TMDB não tem foto fica anotado (indices/atoresSemFotoTmdb, 1 leitura + 1 gravação por
 * rodada): as rodadas seguintes não gastam a vez com ele, senão a fila andaria cada vez menos.
 * A gravação só põe a foto (obras.{entrada}.atorFoto, set com merge): nada mais é tocado.
 */
const TMDB_API = 'https://api.themoviedb.org/3'
const MAX_TMDB = 4000      // atores por vez (o resto fica para rodar de novo)
const PARALELO_TMDB = 8

/* as entradas com ator do TMDB e sem foto → [{ dubladorId, chaveIndice, atorId }] */
function entradasSemFoto(docsDubladores = []) {
  const saida = []
  for (const d of docsDubladores) {
    const obras = (typeof d.data === 'function' ? d.data() : d.dados)?.obras || {}
    for (const [chaveIndice, e] of Object.entries(obras)) {
      if (e && !e.atorFoto && /^\d+$/.test(String(e.atorId ?? ''))) saida.push({ dubladorId: d.id, chaveIndice, atorId: String(e.atorId) })
    }
  }
  return saida
}

/* as fotos achadas → { [dubladorId]: { obras: { [chaveIndice]: { atorFoto } } } } (só quem ganhou foto) */
function gravacoesDeFotos(semFoto = [], fotos = new Map()) {
  const porDublador = {}
  for (const s of semFoto) {
    const foto = fotos.get(s.atorId)
    if (!foto) continue
    ;((porDublador[s.dubladorId] ||= { obras: {} }).obras[s.chaveIndice] = { atorFoto: String(foto).slice(0, 300) })
  }
  return porDublador
}

async function fotoNoTmdb(id, chave) {
  const url = new URL(`${TMDB_API}/person/${id}`)
  url.searchParams.set('api_key', chave)
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`TMDB ${r.status}`)
  return (await r.json())?.profile_path || null
}

/* as fotos de vários atores no TMDB, PARALELO_TMDB por vez → { fotos: Map, falhas, semFoto: [id] } */
async function fotosNoTmdb(ids, chave) {
  const fotos = new Map()
  const semFoto = [] // respondeu, mas sem foto (ou o ator não existe mais no TMDB)
  let falhas = 0
  let i = 0
  const trabalhar = async () => {
    while (i < ids.length) {
      const id = ids[i++]
      try {
        const foto = await fotoNoTmdb(id, chave)
        if (foto) fotos.set(id, foto)
        else semFoto.push(id)
      } catch {
        falhas++
      }
    }
  }
  await Promise.all(Array.from({ length: PARALELO_TMDB }, trabalhar))
  return { fotos, falhas, semFoto }
}

/* as entradas prontas → { [dubladorId]: { nome?, foto?, obras: { [chaveIndice]: entrada } } } */
function agruparPorDublador(prontas = []) {
  const porDublador = {}
  for (const p of prontas) {
    const alvo = (porDublador[p.dubladorId] ||= { obras: {} })
    alvo.obras[p.chaveIndice] = p.entrada
    if (p.nome && !alvo.nome) alvo.nome = p.nome
    if (p.entrada?.dubladorFoto && !alvo.foto) alvo.foto = p.entrada.dubladorFoto
  }
  return porDublador
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { adminRequired } = require('./comum')
  const { defineSecret } = require('firebase-functions/params')
  const TMDB_KEY = defineSecret('TMDB_KEY')
  const { FieldValue } = require('firebase-admin/firestore')
  const { encontrarOrfaos } = require('./indices')
  const { prepararReparo } = require('./repararIndice')
  const { entradaParaGravar, partesDosDocs, rotearGravacoesDoDublador } = require('./gerado/dublagem.cjs')

  exports.restaurarIndiceDubladores = onCall({ ...REGION_OPTIONS, timeoutSeconds: 540, memory: '2GiB' }, async (request) => {
    adminRequired(request)
    const gravar = request.data?.gravar === true
    try {
      const [lidos, snapObras] = await Promise.all([db.collection('dubladores').get(), db.collection('dublagens').get()])
      const { docsExpandidos, comPartes } = require('./indiceDublador')
      const snapDubladores = { docs: docsExpandidos(await comPartes(db, lidos.docs)), size: lidos.size }
      const { ausentes } = encontrarOrfaos(snapDubladores.docs, snapObras.docs)
      // só cria: nenhuma entrada é apagada aqui (revisar: [])
      const reparo = await prepararReparo(db, snapDubladores.docs, { revisar: [], ausentes })
      const porDublador = agruparPorDublador(reparo.prontas)
      const nomes = Object.fromEntries(snapDubladores.docs.map((d) => [d.id, d.data()?.nome]))
      const ids = Object.keys(porDublador)
      const exemplos = ids
        .map((id) => ({ id, nome: nomes[id] || porDublador[id].nome || id, entradas: Object.keys(porDublador[id].obras).length }))
        .sort((a, b) => b.entradas - a.entradas)
      let falhas = 0
      if (gravar && ids.length) {
        const apagar = () => FieldValue.delete()
        const escritor = db.bulkWriter()
        const partesDe = partesDosDocs(snapDubladores.docs)
        for (const id of ids) {
          const { nome, foto, obras } = porDublador[id]
          const valor = { obras: Object.fromEntries(Object.entries(obras).map(([k, e]) => [k, entradaParaGravar(e, apagar)])) }
          if (!nomes[id] && nome) valor.nome = nome // documento que nem existia mais
          if (foto) valor.foto = foto
          // o dividido em partes: cada entrada no documento onde mora (src/utils/indiceCompacto.js)
          for (const [caminho, v] of rotearGravacoesDoDublador([[`dubladores/${id}`, valor]], partesDe)) {
            escritor.set(db.doc(caminho), v, { merge: true }).catch(() => { falhas++ })
          }
        }
        await escritor.close()
      }
      return {
        gravado: gravar, dubladores: ids.length, entradas: reparo.criadas, semDados: reparo.semDados, falhas,
        leituras: snapDubladores.size + snapObras.size + reparo.leituras, exemplos: exemplos.slice(0, 15),
      }
    } catch (erro) {
      throw new HttpsError('internal', erro.message)
    }
  })

  exports.restaurarFotosAtores = onCall({ ...REGION_OPTIONS, secrets: [TMDB_KEY], timeoutSeconds: 540, memory: '1GiB' }, async (request) => {
    adminRequired(request)
    const gravar = request.data?.gravar === true
    try {
      const { fotosDosAtores } = require('./repararIndice')
      const lidos = await db.collection('dubladores').get()
      const { docsExpandidos, comPartes } = require('./indiceDublador')
      const snap = { docs: docsExpandidos(await comPartes(db, lidos.docs)), size: lidos.size }
      const semFoto = entradasSemFoto(snap.docs)
      const doIndice = fotosDosAtores(snap.docs)
      const refSemFoto = db.doc('indices/atoresSemFotoTmdb')
      const jaSemFoto = new Set(((await refSemFoto.get()).data()?.ids || []).map(String))
      const atores = [...new Set(semFoto.map((s) => s.atorId))]
      const paraTmdb = atores.filter((id) => !doIndice.has(id) && !jaSemFoto.has(id))
      const resumo = {
        gravado: false, entradas: semFoto.length, atores: atores.length,
        doIndice: atores.filter((id) => doIndice.has(id)).length, paraTmdb: paraTmdb.length,
        semFotoNoTmdbAntes: atores.filter((id) => !doIndice.has(id) && jaSemFoto.has(id)).length, leituras: snap.size + 1,
      }
      if (!gravar) return resumo
      const lote = paraTmdb.slice(0, MAX_TMDB)
      const { fotos: doTmdb, falhas: falhasTmdb, semFoto: semFotoTmdb } = await fotosNoTmdb(lote, TMDB_KEY.value())
      // os que o TMDB respondeu sem foto: anotados para a próxima rodada pular (só cresce; ids numéricos)
      if (semFotoTmdb.length) {
        const ids = [...new Set([...jaSemFoto, ...semFotoTmdb])].map(Number).filter(Number.isFinite).slice(-60000)
        await refSemFoto.set({ ids, atualizadoEm: Date.now() })
      }
      const fotos = new Map([...doIndice, ...doTmdb])
      const porDublador = gravacoesDeFotos(semFoto, fotos)
      let falhas = 0
      const escritor = db.bulkWriter()
      const partesDe = partesDosDocs(snap.docs) // o dividido em partes: cada entrada onde mora
      for (const [id, valor] of Object.entries(porDublador)) {
        for (const [caminho, v] of rotearGravacoesDoDublador([[`dubladores/${id}`, valor]], partesDe)) {
          escritor.set(db.doc(caminho), v, { merge: true }).catch(() => { falhas++ })
        }
      }
      await escritor.close()
      const comFoto = semFoto.filter((s) => fotos.has(s.atorId)).length
      return {
        ...resumo, gravado: true, dubladores: Object.keys(porDublador).length, comFoto,
        achadasTmdb: doTmdb.size, semFotoNoTmdb: semFotoTmdb.length,
        falhasTmdb, restamTmdb: Math.max(0, paraTmdb.length - lote.length), falhas,
      }
    } catch (erro) {
      throw new HttpsError('internal', erro.message)
    }
  })
}

module.exports = { registrar, agruparPorDublador, entradasSemFoto, gravacoesDeFotos }
