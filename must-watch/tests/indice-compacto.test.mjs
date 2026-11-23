import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compactarIndiceDublador, entradaDoIndice, entradaParaGravar } from '../src/utils/indiceCompacto.js'
import { montarGravacoesDublagem } from '../src/utils/gravacoesDublagem.js'

const APAGAR = { apagar: true }
const apagar = () => APAGAR

test('entradaParaGravar: vazio vira apagar, a foto do dublador sai, o resto fica', () => {
  const e = entradaParaGravar({ chave: 'filme:1', titulo: 'X', personagem: null, temporadas: [], estudio: 'Delart', observacao: '', dubladorFoto: '/f.jpg', atualizadoEm: 5 }, apagar)
  assert.deepEqual(e, { chave: 'filme:1', titulo: 'X', personagem: APAGAR, temporadas: APAGAR, estudio: 'Delart', observacao: APAGAR, atualizadoEm: 5, dubladorFoto: APAGAR })
})

test('entradaDoIndice: devolve os padrões e a foto do documento', () => {
  const e = entradaDoIndice({ chave: 'filme:1', titulo: 'X' }, { foto: '/doc.jpg' })
  assert.equal(e.dubladorFoto, '/doc.jpg')
  assert.deepEqual(e.temporadas, [])
  assert.equal(e.estudios, null)
  assert.equal(entradaDoIndice({ dubladorFoto: '/antiga.jpg' }, { foto: '/doc.jpg' }).dubladorFoto, '/doc.jpg')
  assert.equal(entradaDoIndice({ dubladorFoto: '/antiga.jpg' }, {}).dubladorFoto, '/antiga.jpg') // ainda não compactado
})

test('compactarIndiceDublador: tira o vazio e a foto repetida; a mais comum vai para o documento', () => {
  const dados = {
    nome: 'Mauro Ramos',
    obras: {
      'filme:1|9': { chave: 'filme:1', titulo: 'A', dubladorFoto: '/nova.jpg', estudios: null, temporadas: [], estudio: 'Delart' },
      'filme:2|9': { chave: 'filme:2', titulo: 'B', dubladorFoto: '/nova.jpg', observacao: null },
      'filme:3|9': { chave: 'filme:3', titulo: 'C', dubladorFoto: '/velha.jpg' },
    },
  }
  const r = compactarIndiceDublador(dados)
  assert.equal(r.mudou, true)
  assert.equal(r.foto, '/nova.jpg')
  // a chave repete o nome da entrada: sai também (2ª etapa; volta na leitura)
  assert.deepEqual(r.obras['filme:1|9'], { titulo: 'A', estudio: 'Delart' })
  assert.deepEqual(r.obras['filme:3|9'], { titulo: 'C' })
  // já enxuto: nada a gravar
  assert.equal(compactarIndiceDublador({ foto: '/nova.jpg', obras: r.obras }).mudou, false)
})

test('gravação de dublagem: a obra vai enxuta e a foto do dublador vai para o documento', () => {
  const { gravacoes } = montarGravacoesDublagem('filme:1', [{ ator: { id: 5, nome: 'Ator', foto: null, personagem: 'P' }, lista: [{ id: 9, nome: 'Dub', foto: '/d.jpg' }] }],
    { tipo: 'filme', id: 1, titulo: 'T' }, {}, { apagar, agora: 1 })
  const [, doc] = gravacoes.find(([c]) => c === 'dubladores/9')
  assert.equal(doc.foto, '/d.jpg')
  const entrada = doc.obras['filme:1|5']
  assert.equal(entrada.dubladorFoto, APAGAR)
  assert.equal(entrada.atorFoto, APAGAR)
  assert.equal(entrada.temporadas, APAGAR)
  assert.equal(entrada.personagem, 'P')
  assert.equal(entrada.adicionadoEm, 1)
})

test('rotina: só regrava quem tem obra gorda, com a condição de não ter mudado; o resto da rotina já usa a enxuta', async () => {
  const { createRequire } = await import('node:module')
  const require = createRequire(import.meta.url)
  const { planoDeCompactacao, comCompactacao } = require('../functions/compactarIndices.js')
  const snap = (id, dados) => ({ id, ref: { id }, updateTime: `t-${id}`, data: () => dados })
  const docs = [
    snap('9', { nome: 'Gordo', obras: { a: { chave: 'filme:1', dubladorFoto: '/f.jpg', observacao: null } } }),
    snap('10', { nome: 'Enxuto', foto: '/g.jpg', obras: { b: { chave: 'filme:2' } } }),
  ]
  const plano = planoDeCompactacao(docs)
  assert.deepEqual(plano.map((p) => [p.id, p.updateTime]), [['9', 't-9']])
  assert.deepEqual(plano[0].dados, { obras: { a: { chave: 'filme:1' } }, foto: '/f.jpg' })
  const lidos = comCompactacao(docs, plano)
  assert.deepEqual(lidos[0].data(), { nome: 'Gordo', obras: { a: { chave: 'filme:1' } }, foto: '/f.jpg' })
  assert.equal(lidos[1], docs[1])
})

/* ── segunda etapa (nov/2026) ── */
import { dubladorExpandido, entradaExpandida, identidadeDaChave, imagemCompleta, imagemCurta, PREFIXO_IMAGEM_PERSONAGEM } from '../src/utils/indiceCompacto.js'

const URL_IMG = `${PREFIXO_IMAGEM_PERSONAGEM}e24dd1c585a7c81beead.webp?alt=media&token=e9a83c86-4865-4495-a9eb-5c9dcbbfa965&v=1794508133494`
const AGORA = 1795400000000
const DIA = 86400000

test('imagemCurta/imagemCompleta: a volta é exata; o que não é do nosso Storage fica igual', () => {
  const curta = imagemCurta(URL_IMG)
  assert.equal(curta, '@e24dd1c585a7c81beead.webp~e9a83c86-4865-4495-a9eb-5c9dcbbfa965&v=1794508133494')
  assert.equal(imagemCompleta(curta), URL_IMG)
  const wiki = 'https://static.wikia.nocookie.net/dublagem/images/d/d9/AB2.png/revision/latest?cb=1'
  assert.equal(imagemCurta(wiki), wiki)
  assert.equal(imagemCompleta(wiki), wiki)
  assert.equal(imagemCurta(`${PREFIXO_IMAGEM_PERSONAGEM}x.webp`), `${PREFIXO_IMAGEM_PERSONAGEM}x.webp`) // sem token: fica
  assert.equal(imagemCompleta(null), null)
})

test('identidadeDaChave: o que o nome da entrada diz', () => {
  assert.deepEqual(identidadeDaChave('filme:1717|14721'), { chave: 'filme:1717', tipo: 'filme', id: 1717, atorId: 14721 })
  assert.deepEqual(identidadeDaChave('serie:2|mw-ab12'), { chave: 'serie:2', tipo: 'serie', id: 2, atorId: 'mw-ab12' })
  assert.equal(identidadeDaChave('outra'), null)
})

test('compactar (2ª etapa) e expandir: tira o repetido, a imagem curta e o adicionadoEm antigo; volta igual', () => {
  const entrada = { chave: 'filme:1717', tipo: 'filme', id: 1717, atorId: 14721, titulo: 'A Grande Ilusão', personagemImagem: URL_IMG, adicionadoEm: AGORA - 40 * DIA, atualizadoEm: 5 }
  const r = compactarIndiceDublador({ foto: '/f.jpg', obras: { 'filme:1717|14721': entrada } }, AGORA)
  assert.equal(r.mudou, true)
  const enxuta = r.obras['filme:1717|14721']
  assert.deepEqual(Object.keys(enxuta).sort(), ['atualizadoEm', 'personagemImagem', 'titulo'])
  const semData = { ...entrada }
  delete semData.adicionadoEm
  assert.deepEqual(entradaExpandida('filme:1717|14721', enxuta), semData)
  // já enxuto: não muda de novo (a rotina não regrava toda semana)
  assert.equal(compactarIndiceDublador({ foto: '/f.jpg', obras: r.obras }, AGORA).mudou, false)
  // diferente do nome da entrada: fica (não perde dado)
  const torta = compactarIndiceDublador({ foto: '/f.jpg', obras: { 'filme:1|2': { chave: 'filme:9', id: '1', atorId: 2 } } }, AGORA).obras['filme:1|2']
  assert.deepEqual(torta, { chave: 'filme:9', id: '1' })
  // adicionadoEm recente fica (é o aviso de título novo)
  assert.ok(compactarIndiceDublador({ foto: '/f.jpg', obras: { 'filme:1|2': { titulo: 'x', adicionadoEm: AGORA - DIA } } }, AGORA).obras['filme:1|2'].adicionadoEm)
})

test('dubladorExpandido: as obras de volta, o resto do documento igual', () => {
  const dados = { nome: 'X', foto: '/f.jpg', obras: { 'serie:2|7': { titulo: 'S', personagemImagem: '@a.webp~t' } } }
  const e = dubladorExpandido(dados)
  assert.equal(e.nome, 'X')
  assert.deepEqual(e.obras['serie:2|7'], { chave: 'serie:2', tipo: 'serie', id: 2, atorId: 7, titulo: 'S', personagemImagem: `${PREFIXO_IMAGEM_PERSONAGEM}a.webp?alt=media&token=t` })
  assert.equal(dubladorExpandido(null), null)
  assert.deepEqual(dubladorExpandido({ nome: 'sem obras' }), { nome: 'sem obras' })
})
