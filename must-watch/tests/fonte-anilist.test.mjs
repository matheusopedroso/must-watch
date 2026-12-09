import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarFonteAnilist } from '@/services/fontes/anilist'
import { FONTES } from '@/services/fontes/index'

function anilistDeMentira({ animes = [], ficha = null } = {}) {
  const pedidos = []
  const fonte = criarFonteAnilist(async () => ({
    async buscarAnimes(midia) { pedidos.push(['busca', midia.titulo]); return animes },
    async lerFicha(alvo, { aoAvancar } = {}) { pedidos.push(['ler', alvo]); aoAvancar?.(25, 1); return ficha },
  }))
  return { fonte, pedidos }
}

const anime = { titulo: 'Naruto', tituloOriginal: 'NARUTO -ナルト-', ano: '2002', tipo: 'serie', idioma: 'ja', generoIds: [16, 10759] }

test('fonte anilist: o contrato (sem candidatasDaObra: não entra na importação automática)', () => {
  const { fonte } = anilistDeMentira()
  assert.equal(fonte.id, 'anilist')
  assert.equal(fonte.origem, 'anilist')
  assert.equal(fonte.nome, 'AniList')
  assert.equal(typeof fonte.procurar, 'function')
  assert.equal(typeof fonte.ler, 'function')
  assert.equal(fonte.candidatasDaObra, undefined)
  assert.equal(FONTES.anilist.id, 'anilist')
})

test('fonte anilist: procurar só busca anime japonês', async () => {
  const { fonte, pedidos } = anilistDeMentira({ animes: [{ id: 20, titulo: 'NARUTO', provavel: true }] })
  assert.deepEqual((await fonte.procurar(anime)).map((c) => c.id), [20])
  assert.deepEqual(await fonte.procurar({ ...anime, idioma: 'en' }), []) // animação americana
  assert.deepEqual(await fonte.procurar({ ...anime, generoIds: [18] }), []) // dorama
  assert.equal(pedidos.length, 1)
})

test('fonte anilist: ler — o texto, o crédito com o link do anime e o andamento', async () => {
  const andamento = []
  const { fonte } = anilistDeMentira({ ficha: { id: 20, titulo: 'NARUTO', texto: 'Junko Takeuchi (Naruto Uzumaki): Úrsula Bezerra', linhas: 1, portugal: 0 } })
  const r = await fonte.ler({ anilist: 20 }, { aoAvancar: (n) => andamento.push(n) })
  assert.equal(r.texto, 'Junko Takeuchi (Naruto Uzumaki): Úrsula Bezerra')
  assert.deepEqual(r.fonte, { nome: 'AniList', url: 'https://anilist.co/anime/20', titulo: 'NARUTO' })
  assert.deepEqual(andamento, [25])
  assert.equal(await anilistDeMentira({ ficha: null }).fonte.ler({ mal: 999 }), null)
})

test('fonte anilist: o modal lê o AniList pela fonte', () => {
  const modal = readFileSync(join(import.meta.dirname, '..', 'src', 'components', 'ModalImportarDublagem.vue'), 'utf8')
  assert.doesNotMatch(modal, /services\/anilist'|buscarAnimesNoAnilist|lerFichaDoAnilist/)
  assert.match(modal, /fonteDoAnilist\.procurar/)
  assert.match(modal, /fonteDoAnilist\.ler/)
})
