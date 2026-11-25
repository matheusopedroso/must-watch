import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gruposDePersonagem, imagensDoPersonagem, legendaDoPersonagem, pecasDoPersonagem } from '@/utils/mosaicoPersonagem'

const obra = (chave, titulo, ano, poster = null) => ({ chave, tipo: chave.split(':')[0], id: 1, titulo, ano, poster })
const resultados = [
  { personagem: 'Pato Donald', obra: obra('serie:1', 'DuckTales', '1987', 'p1.jpg'), vozes: [{ id: '10', nome: 'Marco Antônio' }] },
  { personagem: 'Pato Donald', obra: obra('serie:2', 'DuckTales', '2017', 'p2.jpg'), vozes: [{ id: '20', nome: 'Alexandre Moreno' }] },
  { personagem: 'Pato Donald', obra: obra('filme:3', 'Fantasia 2000', '1999'), vozes: [{ id: '10', nome: 'Marco Antônio' }] },
  { personagem: 'Pato Donald (jovem)', obra: obra('serie:4', 'Mickey', '2010'), vozes: [{ id: '30', nome: 'Outro' }] },
  { personagem: 'Margarida', obra: obra('serie:1', 'DuckTales', '1987'), vozes: [{ id: '40', nome: 'X' }] },
]

test('gruposDePersonagem: um grupo por personagem (nome normalizado), as obras e as vozes somadas', () => {
  const g = gruposDePersonagem(resultados)
  const donald = g.find((x) => x.id === 'pato donald')
  assert.equal(donald.obras.length, 4, '"(jovem)" é o mesmo personagem')
  assert.deepEqual([...donald.vozes].sort(), ['10', '20', '30'])
  assert.equal(g[0].id, 'pato donald', 'o de mais vozes primeiro')
})

test('pecasDoPersonagem: uma voz por quadro, com o nome e as obras; a que mais dublou primeiro', () => {
  const [donald] = gruposDePersonagem(resultados)
  const pecas = pecasDoPersonagem(donald, (id) => (id === '10' ? 'marco.jpg' : null))
  assert.deepEqual(pecas.map((p) => [p.rotulo, p.obras.length]), [['Marco Antônio', 2], ['Outro', 1], ['Alexandre Moreno', 1]], 'empate: quem dublou primeiro')
  assert.equal(pecas[0].imagem, 'marco.jpg')
  assert.equal(pecas[2].imagem, null, 'sem foto: as iniciais')
})

test('imagensDoPersonagem: o rosto do personagem (do índice das vozes) antes dos pôsteres, sem repetir', () => {
  const [donald] = gruposDePersonagem(resultados)
  const obrasDasVozes = [
    { chave: 'serie:2', titulo: 'DuckTales', personagem: 'Pato Donald', personagemImagem: 'donald.png' },
    { chave: 'serie:2', titulo: 'DuckTales', personagem: 'Tio Patinhas', personagemImagem: 'patinhas.png' },
    { chave: 'filme:99', titulo: 'Outra', personagem: 'Pato Donald', personagemImagem: 'fora.png' },
  ]
  assert.deepEqual(imagensDoPersonagem(donald, obrasDasVozes).map((i) => i.imagem), ['donald.png', 'p1.jpg', 'p2.jpg'])
})

test('legendaDoPersonagem: o personagem, as vozes com as obras, a pergunta e as hashtags', () => {
  const [donald] = gruposDePersonagem(resultados)
  const l = legendaDoPersonagem({ nome: 'Pato Donald', pecas: pecasDoPersonagem(donald) })
  assert.match(l.split('\n')[0], /^Pato Donald: as \d+ vozes brasileiras 🎙️$/, 'o título começa pelo personagem')
  assert.match(l, /Quem já deu voz a Pato Donald no Brasil/)
  assert.match(l, /• Marco Antônio \(DuckTales, 1987; Fantasia 2000, 1999\)/)
  assert.match(l, /#patodonald #ducktales #fantasia2000 #mickey #mustwatch$/)
})

test('imagensDoPersonagem: os pôsteres do título mais popular primeiro (o rosto da wiki continua na frente)', async () => {
  const { imagensDoPersonagem } = await import('@/utils/mosaicoPersonagem')
  const { rankingDosPopulares } = await import('@/utils/popularidade')
  const ranking = rankingDosPopulares({ titulos: [['f', 3, 'O popular']] })
  const grupo = { id: 'buzz', obras: [{ chave: 'filme:1', titulo: 'Velho', poster: 'p1.jpg' }, { chave: 'filme:3', titulo: 'O popular', poster: 'p3.jpg' }] }
  const rosto = [{ chave: 'filme:1', personagem: 'Buzz', personagemImagem: 'buzz.png', titulo: 'Velho' }]
  assert.deepEqual(imagensDoPersonagem(grupo, rosto, ranking).map((i) => i.imagem), ['buzz.png', 'p3.jpg', 'p1.jpg'])
})
