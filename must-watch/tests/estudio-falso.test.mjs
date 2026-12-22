/* Estúdio falso (utils/estudioFalso.js): rótulo, canal e o texto da wiki colado não entram como estúdio */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classeDoEstudio, pareceTitulo, versaoSemEstudioFalso } from '@/utils/estudioFalso'
import { normalizarFicha } from '@/utils/fichaDublagem'

test('estúdio falso: rótulos e canais', () => {
  for (const n of ['Temporada 7', 'Temporadas', 'Temporadas 2-3 - Battle of the Sanctuary', '1ª Fase', '2ª Fase', '19ª', 'Trailer -', 'Ep.Piloto', '1ª dub', 'Por adicionar', 'distribuído pela Netflix.']) {
    assert.equal(classeDoEstudio(n).tipo, 'rotulo', n)
  }
  for (const n of ['Netflix', 'Globo', 'SBT', 'HBO Max', 'Crunchyroll', 'Disney', 'Sony Channel', 'Telemundo África', 'Amazon Prime Televisão']) {
    assert.equal(classeDoEstudio(n).tipo, 'canal', n)
  }
  // estúdios de verdade (alguns com "Dub" ou nome de cidade) ficam
  for (const n of ['Delart', 'Video Dub', 'Mr. Dub', 'Film Dub Factory', 'Herbert Richers', 'TVE Rio', 'Input Arte Sonora', 'Universal Cinergia Dubbing']) {
    assert.equal(classeDoEstudio(n).tipo, null, n)
  }
})

test('estúdio falso: o texto da wiki colado vira o nome do estúdio', () => {
  assert.deepEqual(classeDoEstudio('Herbert RichersSabor da Paixão é um filme de 2000 protagonizado por Penélope Cruz.'), { tipo: 'colado', corrigido: 'Herbert Richers' })
  assert.deepEqual(classeDoEstudio('MGE StudiosWasp Network: Rede de Espiões é um filme da Netflix.'), { tipo: 'colado', corrigido: 'MGE Studios' })
  assert.equal(classeDoEstudio('UniDub').tipo, null)
})

test('estúdio falso: na ficha, o canal vai para a mídia; o colado é corrigido', () => {
  assert.deepEqual(versaoSemEstudioFalso({ estudio: 'Netflix', ano: '2019' }), { estudio: '', ano: '2019', midia: 'Netflix' })
  assert.deepEqual(versaoSemEstudioFalso({ estudio: 'Netflix', midia: 'Netflix' }), { estudio: '', midia: 'Netflix' })
  assert.deepEqual(versaoSemEstudioFalso({ estudio: 'Temporada 7', midia: 'TV paga' }), { estudio: '', midia: 'TV paga · Temporada 7' })
  const ficha = normalizarFicha({ versoes: [{ estudio: 'Delart' }, { estudio: 'Globo', ano: '1995' }, { estudio: 'LexxJogada de Rei é um filme norte-americano de 2013' }] })
  assert.deepEqual(ficha.versoes.map((v) => [v.estudio || '', v.midia || '']), [['Delart', ''], ['', 'Globo'], ['Lexx', '']])
})

test('estúdio falso: cara de título de filme (só para a ferramenta)', () => {
  assert.equal(pareceTitulo('Um Novato na Máfia', 1), true)
  assert.equal(pareceTitulo('Em Nome do Pai', 1), true)
  assert.equal(pareceTitulo('Input Arte Sonora', 1), false)
  assert.equal(pareceTitulo('Um Novato na Máfia', 3), false)
})

test('consertar estúdios: as sugestões, e quem tem logo fica de fora', async () => {
  const { sugestoesDeConserto } = await import('@/utils/consertarEstudios')
  const lista = [
    { id: 'herbert-richers', nome: 'Herbert Richers', obras: 900 },
    { id: 'x', nome: 'Herbert RichersSabor da Paixão é um filme de 2000.', obras: 1 },
    { id: 'netflix', nome: 'Netflix', obras: 3 },
    { id: 'temporada-7', nome: 'Temporada 7', obras: 1 },
    { id: 'um-novato', nome: 'Um Novato na Máfia', obras: 1 },
    { id: 'globo', nome: 'Globo', obras: 4, logo: 'https://logo' },
    { id: 'velho', nome: 'SBT', obras: 1, desativado: true },
  ]
  const s = sugestoesDeConserto(lista)
  assert.deepEqual(s.map((x) => [x.estudio.id, x.tipo, x.acao, x.para, x.marcado]), [
    ['x', 'colado', 'corrigir', 'Herbert Richers', true],
    ['netflix', 'canal', 'midia', '', true],
    ['temporada-7', 'rotulo', 'midia', '', true],
    ['um-novato', 'suspeito', 'tirar', '', false],
  ])
})

test('consertar estúdios: "vai para a mídia" leva qualquer nome', async () => {
  const { moverParaMidia } = await import('@/utils/estudioFalso')
  assert.deepEqual(moverParaMidia({ id: 'v1', estudio: 'Um Novato na Máfia', midia: 'DVD' }), { id: 'v1', estudio: '', midia: 'DVD · Um Novato na Máfia' })
})
