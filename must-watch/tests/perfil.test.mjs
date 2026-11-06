import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CAMPOS_DO_PERFIL,
  IDADE_MAXIMA,
  LIMITE_NOME,
  PERFIL_PADRAO,
  fotoDeExibicao,
  idadeEm,
  limparPerfil,
  nascimentoValido,
  nomeDeExibicao,
  preenchidos,
  tituloEscolhido,
} from '../src/utils/perfil.js'

const HOJE = Date.UTC(2026, 9, 11) // 11/10/2026

test('idade: conta anos completos, não a diferença de anos', () => {
  assert.equal(idadeEm('1990-10-11', HOJE), 36, 'aniversário é hoje: já fez')
  assert.equal(idadeEm('1990-10-12', HOJE), 35, 'faz amanhã: ainda não fez')
  assert.equal(idadeEm('1990-01-01', HOJE), 36)
  assert.equal(idadeEm('1990-12-31', HOJE), 35)
})

test('idade: sem data ou com lixo, devolve null', () => {
  for (const v of ['', null, undefined, '1990', '11/10/1990', 'ontem']) {
    assert.equal(idadeEm(v, HOJE), null, String(v))
  }
})

test('data de nascimento: recusa data inexistente, futura e vida impossível', () => {
  assert.equal(nascimentoValido('1990-10-11', HOJE), true)
  assert.equal(nascimentoValido('2026-10-11', HOJE), true, 'hoje vale (recém-nascido)')
  assert.equal(nascimentoValido('2026-10-12', HOJE), false, 'amanhã não')
  assert.equal(nascimentoValido('2030-01-01', HOJE), false)
  assert.equal(nascimentoValido('1990-02-30', HOJE), false, '30 de fevereiro não existe')
  assert.equal(nascimentoValido('1990-13-01', HOJE), false)
  assert.equal(nascimentoValido(`${2026 - IDADE_MAXIMA - 1}-01-01`, HOJE), false)
  assert.equal(nascimentoValido('1990-2-1', HOJE), false, 'formato tem de ser AAAA-MM-DD')
})

test('limpar: corta tamanho, junta espaços e joga fora o que não serve', () => {
  const p = limparPerfil({
    nome: '   Matheus   da   ',
    sobrenome: 'Silva',
    nascimento: '1990-02-30',
    foto: 'https://exemplo.com/foto.jpg',
    generoFavorito: '28',
    filmeDaVida: { titulo: 'sem chave' },
  }, HOJE)

  assert.equal(p.nome, 'Matheus da', 'espaços repetidos viram um só')
  assert.equal(p.nascimento, '', 'data inválida não entra')
  assert.equal(p.foto, '', 'só data URL de imagem entra — nada de link de fora')
  assert.equal(p.generoFavorito, null, 'gênero tem de ser número')
  assert.equal(p.filmeDaVida, null, 'título sem chave não é título')
  assert.equal(p.serieDaVida, null)
})

test('limpar: nome comprido é cortado no limite', () => {
  const p = limparPerfil({ nome: 'a'.repeat(200) }, HOJE)
  assert.equal(p.nome.length, LIMITE_NOME)
})

test('limpar: nunca devolve undefined (o Firestore recusa)', () => {
  const p = limparPerfil({}, HOJE)
  for (const [campo, valor] of Object.entries(p)) {
    assert.notEqual(valor, undefined, campo)
  }
  assert.deepEqual(Object.keys(p).sort(), Object.keys(PERFIL_PADRAO).sort())
})

test('limpar: foto em data URL passa', () => {
  const foto = 'data:image/webp;base64,AAAA'
  assert.equal(limparPerfil({ foto }, HOJE).foto, foto)
})

test('título escolhido guarda só o que o cartão usa', () => {
  const t = tituloEscolhido({
    chave: 'filme:238', tipo: 'filme', id: 238, titulo: 'O Poderoso Chefão', ano: '1972',
    poster: '/p.jpg', sinopse: 'texto longo', generoIds: [18, 80], nota: 8.7,
  })
  assert.deepEqual(t, { chave: 'filme:238', tipo: 'filme', id: 238, titulo: 'O Poderoso Chefão', ano: '1972', poster: '/p.jpg' })
  assert.equal(tituloEscolhido(null), null)
  assert.equal(tituloEscolhido({ chave: 'serie:1', tipo: 'qualquer', id: 1 }).tipo, 'filme', 'tipo estranho vira filme')
})

test('nome que aparece: o escrito vence o do Google', () => {
  const google = { nome: 'Matheus Pedroso' }
  assert.equal(nomeDeExibicao({ nome: 'Matheus', sobrenome: 'P.' }, google), 'Matheus P.')
  assert.equal(nomeDeExibicao({ nome: 'Matheus' }, google), 'Matheus', 'só o primeiro nome também vale')
  assert.equal(nomeDeExibicao({}, google), 'Matheus Pedroso')
  assert.equal(nomeDeExibicao({}, {}), 'Conta Google')
  assert.equal(nomeDeExibicao({}, {}, false), 'Visitante')
})

test('foto que aparece: a escolhida vence a do Google', () => {
  assert.equal(fotoDeExibicao({ foto: 'data:image/webp;base64,x' }, { foto: 'g.jpg' }), 'data:image/webp;base64,x')
  assert.equal(fotoDeExibicao({}, { foto: 'g.jpg' }), 'g.jpg')
  assert.equal(fotoDeExibicao(null, null), '')
})

test('quanto está preenchido: zero vazio, cheio completo', () => {
  assert.equal(preenchidos(PERFIL_PADRAO), 0)
  assert.equal(preenchidos({
    nome: 'M', sobrenome: 'P', nascimento: '1990-01-01', foto: 'data:image/webp;base64,x',
    generoFavorito: 18, filmeDaVida: { chave: 'filme:1' }, serieDaVida: { chave: 'serie:1' },
  }), CAMPOS_DO_PERFIL.length, 'sobrenome não conta sozinho: vai junto do nome')
  assert.equal(preenchidos({ nome: 'M' }), 1)
  assert.equal(preenchidos(null), 0)
})

/* ── o corte da foto (utils/fotoPerfil.js) ─────────────────────────────── */
const { recorteQuadrado } = await import('../src/utils/fotoPerfil.js')

test('corte: imagem quadrada entra inteira', () => {
  assert.deepEqual(recorteQuadrado(500, 500), { x: 0, y: 0, lado: 500 })
})

test('corte: imagem deitada corta pelo centro', () => {
  assert.deepEqual(recorteQuadrado(1000, 400), { x: 300, y: 0, lado: 400 })
})

test('corte: imagem em pé pega acima do meio (onde está o rosto, não a barriga)', () => {
  const r = recorteQuadrado(400, 1000)
  assert.equal(r.lado, 400)
  assert.equal(r.x, 0)
  assert.equal(r.y, 150, 'um quarto da sobra, não metade')
  assert.ok(r.y < (1000 - 400) / 2, 'fica acima do corte central')
})

test('corte: 1 px de diferença não quebra a conta', () => {
  assert.deepEqual(recorteQuadrado(401, 400), { x: 1, y: 0, lado: 400 })
  assert.equal(recorteQuadrado(400, 401).lado, 400)
})

/* ── as listas: gêneros, filmes e séries da vida ───────────────────────── */
const { MAX_FILMES_DA_VIDA, MAX_GENEROS, listasDoPerfil } = await import('../src/utils/perfil.js')

test('listas: perfil antigo (um de cada) vira lista de um', () => {
  const l = listasDoPerfil({ generoFavorito: 28, filmeDaVida: { chave: 'filme:1', tipo: 'filme', id: 1 }, serieDaVida: null })
  assert.deepEqual(l.generos, [28])
  assert.deepEqual(l.filmes.map((t) => t.chave), ['filme:1'])
  assert.deepEqual(l.series, [])
})

test('listas: sem repetir, só o que vale e no limite', () => {
  const filmes = Array.from({ length: 8 }, (_, i) => ({ chave: `filme:${i % 6}`, tipo: 'filme', id: i % 6 }))
  const l = listasDoPerfil({ generos: [28, 28, '12', 35, 18, 99], filmes })
  assert.deepEqual(l.generos, [28, 35, 18].slice(0, MAX_GENEROS))
  assert.equal(l.filmes.length, MAX_FILMES_DA_VIDA)
  assert.equal(new Set(l.filmes.map((t) => t.chave)).size, l.filmes.length)
})

test('limpar: grava as listas e o 1º de cada no campo antigo', () => {
  const p = limparPerfil({ generos: [35, 28], filmes: [{ chave: 'filme:2', tipo: 'filme', id: 2 }, { chave: 'filme:3', tipo: 'filme', id: 3 }] }, HOJE)
  assert.deepEqual(p.generos, [35, 28])
  assert.equal(p.generoFavorito, 35)
  assert.equal(p.filmeDaVida.chave, 'filme:2')
  assert.equal(p.serieDaVida, null)
  assert.equal(preenchidos(p), 2)
})
