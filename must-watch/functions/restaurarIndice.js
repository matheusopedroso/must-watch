/*
 * Restaurar o índice dos dubladores (dubladores/{id}.obras) a partir da cópia de segurança.
 *
 * Por que existe: em 27/10, a importação com vozes adicionais gravava `obras: {}` no dublador que
 * entrava só como voz adicional — e, no Firestore, set com merge troca o campo inteiro pelo mapa
 * vazio. ~330 dubladores perderam o índice (a página deles ficou sem os títulos). As obras
 * (dublagens/{obra}, a fonte de verdade) e atoresDublados/ não foram tocadas.
 *
 * Como restaura, sem trazer de volta nada que tenha mudado depois:
 *   - de cada dublador da cópia (backups/dublagem/AAAA-MM-DD.json, rotina de domingo), as entradas
 *     do índice que NÃO estão no documento de agora;
 *   - só as que a obra AINDA confirma: dublagens/{obra}.atores[ator].lista tem esse dublador hoje
 *     (quem foi tirado ou transferido depois de domingo não volta);
 *   - uma gravação por dublador (set com merge, entrada por entrada: não apaga nada de hoje).
 * A função espelharVinculos (vinculos.js) refaz sozinha os vínculos e as páginas dos estúdios.
 *
 * Admin → Base de dados → "Restaurar índice dos dubladores": "Conferir" só calcula (custo: lê as
 * coleções dublagens/ e dubladores/ uma vez); "Restaurar" grava.
 */
const PASTA = 'backups/dublagem'

/*
 * O que voltar, sem gravar nada.
 *   copia:   { [dubladorId]: dados } (a coleção dubladores da cópia)
 *   atuais:  { [dubladorId]: dados } (os documentos de agora)
 *   obras:   { [chave da obra]: dados } (dublagens/ de agora)
 *   chaveDe: (dublador da lista da obra) → id do documento do dublador
 * → { porDublador: { [id]: { [chaveIndice]: entrada } }, entradas, descartadas }
 */
function planoDeRestauracao(copia = {}, atuais = {}, obras = {}, chaveDe) {
  const porDublador = {}
  let entradas = 0
  let descartadas = 0
  for (const [id, dados] of Object.entries(copia || {})) {
    const agora = atuais[id]?.obras && typeof atuais[id].obras === 'object' ? atuais[id].obras : {}
    for (const [chaveIndice, entrada] of Object.entries(dados?.obras && typeof dados.obras === 'object' ? dados.obras : {})) {
      if (chaveIndice in agora) continue
      const [chave, atorId] = String(chaveIndice).split('|')
      const lista = obras[chave]?.atores?.[String(atorId)]?.lista
      const confirma = Array.isArray(lista) && lista.some((d) => chaveDe(d) === id)
      if (!confirma) { descartadas++; continue }
      ;(porDublador[id] ||= {})[chaveIndice] = entrada
      entradas++
    }
  }
  return { porDublador, entradas, descartadas }
}

async function lerCopia(bucket, data) {
  let arquivo = data ? `${PASTA}/${data}.json` : null
  if (!arquivo) {
    const [arquivos] = await bucket.getFiles({ prefix: `${PASTA}/` })
    arquivo = arquivos.map((f) => f.name).filter((n) => n.endsWith('.json')).sort().at(-1) || null
  }
  if (!arquivo) throw new Error('Nenhuma cópia de segurança encontrada.')
  const [bytes] = await bucket.file(arquivo).download()
  return { arquivo, copia: JSON.parse(bytes.toString('utf8')) }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { getStorage } = require('firebase-admin/storage')
  const { chaveDoDublador } = require('./indices')

  exports.restaurarIndiceDubladores = onCall({ ...REGION_OPTIONS, timeoutSeconds: 540, memory: '2GiB' }, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin.')
    const gravar = request.data?.gravar === true
    const data = /^\d{4}-\d{2}-\d{2}$/.test(String(request.data?.data || '')) ? String(request.data.data) : null
    try {
      const { arquivo, copia } = await lerCopia(getStorage().bucket(), data)
      const [snapDubladores, snapObras] = await Promise.all([db.collection('dubladores').get(), db.collection('dublagens').get()])
      const atuais = Object.fromEntries(snapDubladores.docs.map((d) => [d.id, d.data()]))
      const obras = Object.fromEntries(snapObras.docs.map((d) => [d.id, d.data()]))
      const plano = planoDeRestauracao(copia?.colecoes?.dubladores, atuais, obras, chaveDoDublador)
      const ids = Object.keys(plano.porDublador)
      const exemplos = ids
        .map((id) => ({ id, nome: atuais[id]?.nome || copia.colecoes.dubladores[id]?.nome || id, entradas: Object.keys(plano.porDublador[id]).length }))
        .sort((a, b) => b.entradas - a.entradas)
      let falhas = 0
      if (gravar && ids.length) {
        const escritor = db.bulkWriter()
        for (const id of ids) {
          // set com merge, entrada por entrada: o que o dublador ganhou hoje continua
          escritor.set(db.collection('dubladores').doc(id), { obras: plano.porDublador[id] }, { merge: true }).catch(() => { falhas++ })
        }
        await escritor.close()
      }
      return {
        arquivo, gravado: gravar, dubladores: ids.length, entradas: plano.entradas, descartadas: plano.descartadas, falhas,
        leituras: snapDubladores.size + snapObras.size, exemplos: exemplos.slice(0, 15),
      }
    } catch (erro) {
      throw new HttpsError('internal', erro.message)
    }
  })
}

module.exports = { registrar, planoDeRestauracao }
