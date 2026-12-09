import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { criarFonteDublanet } from '@/services/fontes/dublanet'
import * as indice from '@/utils/indiceDublanet'
import { FONTES } from '@/services/fontes/index'

/* o DubLanet de mentira: o índice, as fichas e o estado do site; anota os pedidos */
function dublanetDeMentira({ entradas = [], fichas = {}, falha = null, fora = null } = {}) {
  const pedidos = []
  const estado = { fora, marcouFora: null, marcouNoAr: false }
  const fonte = criarFonteDublanet(async () => ({
    carregarIndice: async () => entradas,
    async buscarFicha(tid, opcoes) {
      pedidos.push([tid, opcoes?.soCopia ? 'copia' : 'forum'])
      if (falha && !opcoes?.soCopia) throw new Error(falha)
      if (!fichas[tid]) throw new Error('sem cópia')
      return { titulo: `Tópico ${tid}`, ficha: fichas[tid], respostas: [], daCopia: Boolean(opcoes?.soCopia) }
    },
    indice,
    estado: {
      foraAgora: () => estado.fora,
      marcarFora: (m) => { estado.marcouFora = m },
      marcarNoAr: () => { estado.marcouNoAr = true },
    },
  }))
  return { fonte, pedidos, estado }
}

// uma entrada do índice como o GitHub Actions monta (utils/indiceDublanet.js → entradasDoIndice)
const entrada = (tid, titulo) => [tid, titulo]

test('fonte dublanet: o contrato e o registro das fontes', () => {
  const { fonte } = dublanetDeMentira()
  assert.equal(fonte.id, 'dublanet')
  assert.equal(fonte.origem, 'dublanet')
  assert.equal(fonte.nome, 'DubLanet')
  for (const f of ['procurar', 'candidatasDaObra', 'ler', 'lerDaObra']) assert.equal(typeof fonte[f], 'function')
  assert.deepEqual(Object.keys(FONTES), ['wiki', 'dublanet', 'anilist'])
})

test('fonte dublanet: ler — a ficha, o texto e o crédito com o link do tópico', async () => {
  const { fonte, pedidos } = dublanetDeMentira({ fichas: { 43616: 'Greta Lee (Nora): Samira Fernandes' } })
  const r = await fonte.ler({ tid: 43616 })
  assert.equal(r.texto, 'Greta Lee (Nora): Samira Fernandes')
  assert.equal(r.ficha, r.texto)
  assert.deepEqual(r.fonte, { nome: 'DubLanet', url: 'https://www.dublanet.com.br/comunidade/showthread.php?tid=43616', titulo: 'Tópico 43616' })
  assert.deepEqual(pedidos, [[43616, 'forum']])
})

test('fonte dublanet: lerDaObra — lê os tópicos e marca o site no ar', async () => {
  const { fonte, estado } = dublanetDeMentira({ entradas: [entrada(43616, 'Vidas Passadas (Past Lives)')], fichas: { 43616: 'A: B' } })
  const r = await fonte.lerDaObra({ titulo: 'Vidas Passadas', tituloOriginal: 'Past Lives', ano: '2023', tipo: 'filme', generoIds: [18] })
  assert.deepEqual(r.paraLer.map((t) => t.tid), [43616])
  assert.equal(r.fichas.get(43616).texto, 'A: B')
  assert.equal(estado.marcouNoAr, true)
})

test('fonte dublanet: lerDaObra — o site caiu: marca fora e lança dublanet-fora', async () => {
  const { fonte, estado } = dublanetDeMentira({ entradas: [entrada(43616, 'Vidas Passadas (Past Lives)')], falha: 'timeout' })
  await assert.rejects(fonte.lerDaObra({ titulo: 'Vidas Passadas', ano: '2023', tipo: 'filme' }), (e) => e.code === 'dublanet-fora')
  assert.equal(estado.marcouFora, 'timeout')
})

test('fonte dublanet: lerDaObra — já fora do ar: só a cópia da borda (sem pedir ao fórum)', async () => {
  const fora = { desde: Date.now() - 60_000, ate: Date.now() + 60_000 }
  const comCopia = dublanetDeMentira({ entradas: [entrada(43616, 'Vidas Passadas (Past Lives)')], fichas: { 43616: 'A: B' }, fora })
  const r = await comCopia.fonte.lerDaObra({ titulo: 'Vidas Passadas', ano: '2023', tipo: 'filme' })
  assert.equal(r.daCopia, true)
  assert.deepEqual(comCopia.pedidos, [[43616, 'copia']])
  const semCopia = dublanetDeMentira({ entradas: [entrada(43616, 'Vidas Passadas (Past Lives)')], fora })
  await assert.rejects(semCopia.fonte.lerDaObra({ titulo: 'Vidas Passadas', ano: '2023', tipo: 'filme' }), (e) => e.code === 'dublanet-fora' && /fora do ar desde/.test(e.message))
})

test('fonte dublanet: quem lia o DubLanet direto agora passa pela fonte', () => {
  const raiz = join(import.meta.dirname, '..', 'src')
  for (const arquivo of ['services/importarDublagem.js', 'services/importacaoEmLote.js', 'composables/useTopicosDublanet.js', 'components/ModalImportarDublagem.vue']) {
    const fonte = readFileSync(join(raiz, arquivo), 'utf8')
    assert.doesNotMatch(fonte, /\b(buscarFichaDublanet|carregarIndiceDublanet|lerFichasDoDublanet)\b/, `${arquivo} lê o DubLanet direto`)
    assert.match(fonte, /fonteDoDublanet/, arquivo)
  }
})
