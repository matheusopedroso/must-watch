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
 */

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
  const { FieldValue } = require('firebase-admin/firestore')
  const { encontrarOrfaos } = require('./indices')
  const { prepararReparo } = require('./repararIndice')
  const { entradaParaGravar } = require('./gerado/dublagem.cjs')

  exports.restaurarIndiceDubladores = onCall({ ...REGION_OPTIONS, timeoutSeconds: 540, memory: '2GiB' }, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin.')
    const gravar = request.data?.gravar === true
    try {
      const [snapDubladores, snapObras] = await Promise.all([db.collection('dubladores').get(), db.collection('dublagens').get()])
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
        for (const id of ids) {
          const { nome, foto, obras } = porDublador[id]
          const valor = { obras: Object.fromEntries(Object.entries(obras).map(([k, e]) => [k, entradaParaGravar(e, apagar)])) }
          if (!nomes[id] && nome) valor.nome = nome // documento que nem existia mais
          if (foto) valor.foto = foto
          escritor.set(db.collection('dubladores').doc(id), valor, { merge: true }).catch(() => { falhas++ })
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
}

module.exports = { registrar, agruparPorDublador }
