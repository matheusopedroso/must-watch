import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BLOCO_DA_FOTO, FORMATOS_MOSAICO, MARGEM_MOSAICO, escolhaInicialDoMosaico, gradeDoMosaico, nomeDoArquivoDoMosaico, pecasDoMosaico,
} from '@/utils/mosaicoVoz'

test('pecasDoMosaico: o rosto do personagem primeiro, depois o ator, depois o pôster; sem repetir', () => {
  const obras = [
    { chave: 'filme:1', titulo: 'X-Men', personagem: 'Magneto', atorFoto: 'ator1.jpg', poster: 'p1.jpg' },
    { chave: 'serie:2', titulo: 'Dinossauros', personagem: 'Dino da Silva Sauro', personagemImagem: 'dino.png', poster: 'p2.jpg' },
    { chave: 'filme:3', titulo: 'Toy Story 2', personagem: 'Mineiro', poster: 'p3.jpg' },
    { chave: 'filme:1', titulo: 'X-Men', personagem: 'Magneto', atorFoto: 'ator1.jpg' }, // repetido
    { chave: 'filme:4', titulo: 'Sem imagem', personagem: 'Fulano' },
    { chave: 'filme:5', titulo: 'Self', personagem: 'Self' },
  ]
  const pecas = pecasDoMosaico(obras)
  assert.deepEqual(pecas.map((p) => [p.personagem, p.tipo]), [['Dino da Silva Sauro', 'personagem'], ['Magneto', 'ator'], ['Mineiro', 'poster']])
  assert.equal(pecas[0].imagem, 'dino.png')
})

test('gradeDoMosaico: o bloco da foto no canto, os quadros sem sobrepor e dentro da imagem', () => {
  for (const [formato, f] of Object.entries(FORMATOS_MOSAICO)) {
    const g = gradeDoMosaico(formato)
    assert.ok(g.capacidade > 20, `${formato}: ${g.capacidade} quadros`)
    const todos = gradeDoMosaico(formato, 999)
    assert.equal(todos.quadros.length, g.capacidade)
    const fim = (q) => [q.x + g.celula, q.y + g.celula]
    for (const q of todos.quadros) {
      const [xf, yf] = fim(q)
      assert.ok(q.x >= MARGEM_MOSAICO - 1 && xf <= f.largura - MARGEM_MOSAICO + 1, `${formato}: x dentro`)
      assert.ok(yf <= f.altura, `${formato}: y dentro`)
      const dentroDaFoto = q.x < todos.foto.x + todos.foto.largura && q.y < todos.foto.y + todos.foto.altura
      assert.ok(!dentroDaFoto, `${formato}: quadro fora do bloco da foto`)
    }
    assert.equal(new Set(todos.quadros.map((q) => `${q.x},${q.y}`)).size, todos.quadros.length, 'sem repetir casa')
  }
})

test('gradeDoMosaico: poucos quadros encolhem a grade (mínimo o bloco da foto) e centram a última linha', () => {
  const g = gradeDoMosaico('quadrado', 12)
  assert.equal(g.quadros.length, 12)
  assert.ok(g.celula > gradeDoMosaico('quadrado').celula, 'com menos quadros, quadros maiores')
  const cheia = gradeDoMosaico('quadrado', 17) // 16 ao lado da foto (4 colunas × 4 linhas) + 1 na linha de baixo
  assert.equal(cheia.linhas, BLOCO_DA_FOTO.linhas + 1)
  const ultima = cheia.quadros.at(-1)
  assert.ok(ultima.x > cheia.foto.x + cheia.foto.largura / 3, 'o único da última linha fica centrado')
})

test('escolhaInicialDoMosaico e nome do arquivo', () => {
  const pecas = Array.from({ length: 60 }, (_, i) => ({ id: `p${i}` }))
  assert.equal(escolhaInicialDoMosaico(pecas, 'quadrado').length, gradeDoMosaico('quadrado').capacidade)
  assert.equal(nomeDoArquivoDoMosaico('José Santa Cruz', 'feed'), 'mosaico-jose-santa-cruz-feed')
})

test('pecasDoMosaico: um quadro por personagem, com a melhor imagem entre as obras (Hagrid dos 8 filmes)', () => {
  const obras = [
    { chave: 'filme:1', titulo: 'Harry Potter 1', personagem: 'Rubeus Hagrid', atorFoto: 'coltrane.jpg' },
    { chave: 'filme:2', titulo: 'Harry Potter 2', personagem: 'Rubeus Hagrid', atorFoto: 'coltrane.jpg' },
    { chave: 'filme:3', titulo: 'Harry Potter 3', personagem: 'Rubeus Hagrid', personagemImagem: 'hagrid.png' },
    { chave: 'filme:4', titulo: 'X-Men', personagem: 'Magneto', atorFoto: 'mckellen.jpg' },
    { chave: 'filme:5', titulo: 'X-Men 2', personagem: 'Magneto', atorFoto: 'mckellen-2.jpg' },
  ]
  const pecas = pecasDoMosaico(obras)
  assert.deepEqual(pecas.map((p) => [p.personagem, p.imagem]), [['Rubeus Hagrid', 'hagrid.png'], ['Magneto', 'mckellen.jpg']])
})

test('legendaDoMosaico: a voz, alguns personagens, a pergunta, a chamada e as hashtags', async () => {
  const { legendaDoMosaico, MAX_LEGENDA } = await import('@/utils/mosaicoVoz')
  const pecas = [
    { personagem: 'Dino da Silva Sauro', titulo: 'Família Dinossauros' },
    { personagem: 'Magneto', titulo: 'X-Men' },
    { personagem: 'Mineiro', titulo: 'Toy Story 2' },
    { personagem: 'Rafiki', titulo: 'X-Men' },
  ]
  const l = legendaDoMosaico({ nome: 'José Santa Cruz', pecas })
  assert.equal(l.split('\n')[0], 'Dino da Silva Sauro, Magneto e Mineiro têm a mesma voz no Brasil 🎙️', 'o título começa pelos personagens')
  assert.match(l, /As vozes de José Santa Cruz/)
  assert.match(l, /Dino da Silva Sauro \(Família Dinossauros\), Magneto \(X-Men\)/)
  assert.match(l, /#dublagembrasileira/)
  assert.match(l, /#josesantacruz #familiadinossauros #xmen #toystory2 #mustwatch$/, 'a voz e as obras, sem repetir')
  assert.ok(legendaDoMosaico({ nome: 'X', pecas: Array.from({ length: 400 }, () => ({ personagem: 'P'.repeat(40), titulo: 'T' })) }).length <= MAX_LEGENDA)
})

test('gradeDoMosaico compacta (até 8): o destaque em retrato à esquerda e as vozes em até 2 colunas', () => {
  for (const [n, colunas, linhas] of [[8, 2, 4], [4, 2, 2], [2, 1, 2], [6, 2, 3], [5, 2, 3], [1, 1, 1]]) {
    for (const formato of ['quadrado', 'feed', 'story']) {
      const f = FORMATOS_MOSAICO[formato]
      const g = gradeDoMosaico(formato, n)
      assert.equal(g.quadros.length, n)
      const xs = new Set(g.quadros.map((q) => q.x))
      const ys = new Set(g.quadros.map((q) => q.y))
      assert.equal(ys.size, linhas, `${formato} ${n}: ${linhas} linhas`)
      assert.ok(xs.size <= colunas + (n % 2 && colunas === 2 ? 1 : 0), `${formato} ${n}: até ${colunas} colunas`)
      // o destaque: em retrato, da altura das linhas, à esquerda de todos
      assert.ok(Math.abs(g.foto.largura / g.foto.altura - 0.75) < 0.01, 'retrato 3:4')
      assert.equal(g.foto.altura, linhas * g.celula + (linhas - 1) * 12)
      for (const q of g.quadros) {
        assert.ok(q.x >= g.foto.x + g.foto.largura, 'à direita do destaque')
        assert.ok(q.x + g.celula <= f.largura - MARGEM_MOSAICO + 1 && q.y + g.celula <= f.altura, 'dentro da imagem')
      }
    }
  }
})

test('pecasDoMosaico: com o ranking, os personagens dos títulos mais populares primeiro (vale a obra mais popular)', async () => {
  const { rankingDosPopulares } = await import('@/utils/popularidade')
  const ranking = rankingDosPopulares({ titulos: [['f', 671, 'Harry Potter 1'], ['f', 2, 'X-Men']] })
  const obras = [
    { chave: 'filme:9', titulo: 'Obscuro', personagem: 'Fulano', personagemImagem: 'fulano.png' },
    { chave: 'filme:2', titulo: 'X-Men', personagem: 'Magneto', atorFoto: 'mckellen.jpg' },
    { chave: 'filme:5', titulo: 'Toy Story 2', personagem: 'Mineiro', poster: 'p.jpg' },
    { chave: 'filme:8', titulo: 'Spin-off', personagem: 'Rubeus Hagrid', personagemImagem: 'hagrid.png' },
    { chave: 'filme:671', titulo: 'Harry Potter 1', personagem: 'Rubeus Hagrid', atorFoto: 'coltrane.jpg' },
  ]
  const pecas = pecasDoMosaico(obras, ranking)
  assert.deepEqual(pecas.map((p) => p.personagem), ['Rubeus Hagrid', 'Magneto', 'Fulano', 'Mineiro'])
  assert.equal(pecas[0].imagem, 'hagrid.png', 'a melhor imagem continua sendo a do rosto')
  assert.deepEqual(pecasDoMosaico(obras).map((p) => p.personagem), ['Fulano', 'Rubeus Hagrid', 'Magneto', 'Mineiro'], 'sem ranking, como era')
})

test('mosaico da voz: os personagens em destaque da página do dublador vêm primeiro', async () => {
  const { pecasComDestaques } = await import('@/utils/mosaicoVoz')
  const pecas = [{ id: 'charles magnussen' }, { id: 'quico' }, { id: 'buzz lightyear' }]
  assert.deepEqual(pecasComDestaques(pecas, ['buzz-lightyear', 'quico']).map((p) => p.id), ['buzz lightyear', 'quico', 'charles magnussen'])
  assert.equal(pecasComDestaques(pecas, []), pecas)
})

test('nomesQueCabem: "A, B e C" até o limite, sem repetir e sem o "(voz)"', async () => {
  const { nomesQueCabem } = await import('@/utils/mosaicoVoz')
  assert.equal(nomesQueCabem(['Woody', 'Buzz (voz)', 'Woody', 'Jessie', 'Rex']), 'Woody, Buzz e Jessie')
  assert.equal(nomesQueCabem(['Woody', 'Buzz Lightyear'], 10), 'Woody')
  assert.equal(nomesQueCabem(['Um nome comprido demais'], 5), '')
  // uma voz com um personagem só: o título continua "As vozes de…"
  const { legendaDoMosaico } = await import('@/utils/mosaicoVoz')
  assert.equal(legendaDoMosaico({ nome: 'Fulano', pecas: [{ personagem: 'Zé' }] }).split('\n')[0], '🎙️ As vozes de Fulano')
})
