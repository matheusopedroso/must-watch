/* Aba Detalhes da página de pessoa: as regras (utils/detalhesPessoa.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  anoDe, tituloMaisRecente, conhecidoPor, contarObras, dublagensRecentes, estudiosFrequentes, fichaDaPessoa,
  periodoDosAnos, resumoDaDublagem, resumoDasObras, textoDoPeriodo,
} from '@/utils/detalhesPessoa'

const obra = (id, extra = {}) => ({ chave: `filme:${id}`, tipo: 'filme', id, titulo: `F${id}`, poster: `/p${id}.jpg`, popularidade: 0, ...extra })
const serie = (id, extra = {}) => obra(id, { chave: `serie:${id}`, tipo: 'serie', ...extra })

test('anoDe e período: só anos de verdade; um ano só não vira intervalo', () => {
  assert.equal(anoDe('1999-05-02'), 1999)
  assert.equal(anoDe(2004), 2004)
  assert.equal(anoDe(''), null)
  assert.equal(anoDe('abc'), null)
  assert.deepEqual(periodoDosAnos(['2010', null, '1995-01-01', 2026]), { de: 1995, ate: 2026 })
  assert.equal(periodoDosAnos([null, '']), null)
  assert.equal(textoDoPeriodo({ de: 1995, ate: 2026 }), '1995 – 2026')
  assert.equal(textoDoPeriodo({ de: 2020, ate: 2020 }), '2020')
  assert.equal(textoDoPeriodo(null), '')
})

test('conhecidoPor: mais populares, sem adulto/sem pôster, e participação pontual só completa', () => {
  const creditos = {
    atuacao: [
      serie(1, { popularidade: 90, episodios: 1 }),  // participação: vai para o fim
      obra(2, { popularidade: 50 }),
      obra(3, { popularidade: 70, adulto: true }),
      obra(4, { popularidade: 60, poster: null }),
      serie(5, { popularidade: 40, episodios: 30 }),
    ],
    producao: [obra(2, { popularidade: 50 }), obra(6, { popularidade: 80 })], // a 2 não repete
  }
  assert.deepEqual(conhecidoPor(creditos).map((o) => o.chave), ['filme:6', 'filme:2', 'serie:5', 'serie:1'])
  assert.deepEqual(conhecidoPor(creditos, { limite: 2 }).map((o) => o.chave), ['filme:6', 'filme:2'])
  assert.deepEqual(conhecidoPor({}), [])
  assert.deepEqual(conhecidoPor(null), [])
})

test('conhecidoPor: talk show e aparição como ele mesmo vão para o fim, depois até da participação pontual', () => {
  const creditos = {
    atuacao: [
      obra(1, { popularidade: 10 }),
      serie(2, { popularidade: 95, episodios: 40, generoIds: [10767] }), // talk show creditado como ator
      serie(3, { popularidade: 60, episodios: 1 }), // participação pontual
    ],
    eleMesmo: [serie(4, { popularidade: 99, episodios: 12 }), obra(1, { popularidade: 10 })], // "Convidado"
  }
  assert.deepEqual(conhecidoPor(creditos).map((o) => o.chave), ['filme:1', 'serie:3', 'serie:4', 'serie:2'])
})

test('contarObras: cada obra conta uma vez, mesmo em duas categorias', () => {
  assert.deepEqual(contarObras({ atuacao: [obra(1), serie(2)], direcao: [obra(1), obra(3)] }), { filmes: 2, series: 1 })
  assert.deepEqual(contarObras(undefined), { filmes: 0, series: 0 })
})

test('resumoDaDublagem: títulos, atores e personagens diferentes', () => {
  const dublagens = [
    { chave: 'filme:1', atorId: 10, personagem: 'Batman / Bruce Wayne' },
    { chave: 'filme:1', atorId: 11, personagem: 'Coringa' },
    { chave: 'serie:2', atorId: 10, personagem: 'batman' },
    { chave: 'serie:3', atorNome: 'Sem id', personagem: '' },
  ]
  assert.deepEqual(resumoDaDublagem(dublagens), { titulos: 3, atores: 3, personagens: 3 })
  assert.deepEqual(resumoDaDublagem(), { titulos: 0, atores: 0, personagens: 0 })
})

test('estudiosFrequentes: títulos diferentes por estúdio, a lista por temporada conta cada um', () => {
  const dublagens = [
    { chave: 'filme:1', estudio: 'Delart' },
    { chave: 'filme:1', estudio: 'Delart' },            // o mesmo título não conta duas vezes
    { chave: 'filme:2', estudio: 'Delart' },
    { chave: 'serie:3', estudio: 'Delart', estudios: ['Herbert Richers', { nome: 'Delart' }] },
    { chave: 'serie:4', estudio: '  ' },
    { chave: 'filme:5', estudio: 'Alcateia' },
  ]
  assert.deepEqual(estudiosFrequentes(dublagens), [
    { nome: 'Delart', total: 3 },
    { nome: 'Alcateia', total: 1 },
    { nome: 'Herbert Richers', total: 1 },
  ])
  assert.equal(estudiosFrequentes(dublagens, 1).length, 1)
})

test('dublagensRecentes: lançamento mais novo primeiro, sem ano no fim, só com pôster', () => {
  const titulos = [
    { chave: 'a', ano: '2001', poster: '/a' },
    { chave: 'b', ano: null, poster: '/b' },
    { chave: 'c', ano: '2024', poster: '/c' },
    { chave: 'd', ano: '2030', poster: null },
    { chave: 'e', ano: '2024', poster: '/e' },
  ]
  assert.deepEqual(dublagensRecentes(titulos).map((t) => t.chave), ['c', 'e', 'a', 'b'])
  assert.deepEqual(dublagensRecentes(titulos, 2).map((t) => t.chave), ['c', 'e'])
})

test('fichaDaPessoa: área, carreira, cinema e TV e dublagem — só o que existir', () => {
  const pessoa = { departamento: 'Acting' }
  const creditos = { atuacao: [obra(1, { ano: '1995' }), serie(2, { ano: '2019' })], direcao: [obra(3, { ano: '2026' })] }
  const dublagens = [{ chave: 'filme:9', atorId: 1, personagem: 'X' }]
  assert.deepEqual(fichaDaPessoa({ pessoa, creditos, dublagens }), [
    { rotulo: 'Área', valor: 'Atuação' },
    { rotulo: 'Carreira', valor: '1995 – 2026' },
    { rotulo: 'Cinema e TV', valor: '2 filmes · 1 série' },
    { rotulo: 'Na dublagem', valor: '1 título · 1 ator · 1 personagem' },
  ])
  // pessoa só do app (sem TMDB): a área "Acting" padrão não diz nada
  assert.deepEqual(fichaDaPessoa({ pessoa: { local: true, departamento: 'Acting' }, creditos: {}, dublagens: [] }), [])
  assert.deepEqual(fichaDaPessoa({ pessoa: { departamento: 'Outra' }, creditos: { atuacao: [serie(1)] } }), [
    { rotulo: 'Cinema e TV', valor: '1 série' },
  ])
})

test('resumoDasObras: três títulos, a observação entre parênteses e o resto em "+N"', () => {
  const grupo = { obras: [{ titulo: 'A' }, { titulo: 'B', observacao: 'Versão Estendida' }, { titulo: 'C' }, { titulo: 'D' }, { titulo: 'E' }] }
  assert.equal(resumoDasObras(grupo), 'A, B (Versão Estendida), C +2')
  assert.equal(resumoDasObras(grupo, 5), 'A, B (Versão Estendida), C, D, E')
  assert.equal(resumoDasObras(null), '')
})

test('vozPrincipal: a voz que mais dublou o ator, empate de duas, um título só', async () => {
  const { vozPrincipal } = await import('@/utils/detalhesPessoa')
  const voz = (id, nome, n) => ({ id, nome, obras: Array.from({ length: n }, (_, i) => ({ chave: `filme:${i}` })) })
  assert.deepEqual(vozPrincipal([voz(1, 'Briggs', 12), voz(2, 'Mauro', 3)], 15), { vozes: [{ id: 1, nome: 'Briggs' }], rotulo: 'Voz oficial no Brasil', texto: 'em 12 de 15 títulos' })
  // menos da maioria (ou poucos títulos): só a mais frequente
  assert.equal(vozPrincipal([voz(1, 'Briggs', 5), voz(2, 'Mauro', 4)], 15).rotulo, 'Voz mais frequente no Brasil')
  assert.equal(vozPrincipal([voz(1, 'Briggs', 2)], 2).rotulo, 'Voz no Brasil')
  assert.equal(vozPrincipal([voz(1, 'Briggs', 4)], 4).rotulo, 'Voz oficial no Brasil')
  assert.equal(vozPrincipal([voz(1, 'Briggs', 4)], 4).texto, 'em todos os 4 títulos')
  assert.deepEqual(vozPrincipal([voz(1, 'Briggs', 1)], 1), { vozes: [{ id: 1, nome: 'Briggs' }], rotulo: 'Voz no Brasil', texto: '' })
  const empate = vozPrincipal([voz(1, 'A', 3), voz(2, 'B', 3), voz(3, 'C', 1)], 7)
  assert.deepEqual(empate.vozes.map((v) => v.nome), ['A', 'B'])
  assert.equal(empate.texto, '3 títulos cada')
  assert.equal(vozPrincipal([voz(1, 'A', 1), voz(2, 'B', 1), voz(3, 'C', 1)], 3), null)
  assert.equal(vozPrincipal([], 0), null)
  // a própria pessoa não é a "Voz no Brasil" dela (voz original em português): só ela → nada; com outra, a outra
  const mauro = { id: 1996790, nome: 'Mauro Ramos' }
  assert.equal(vozPrincipal([voz(1996790, 'Mauro Ramos', 2)], 2, mauro), null)
  assert.equal(vozPrincipal([voz('mw-mauro-ramos', 'Mauro Ramos', 2)], 2, mauro), null) // cadastro local, mesmo nome
  assert.deepEqual(vozPrincipal([voz(1996790, 'Mauro Ramos', 4), voz(7, 'Guilherme Briggs', 2)], 6, mauro).vozes, [{ id: 7, nome: 'Guilherme Briggs' }])
  // sem a pessoa (como antes): conta todo mundo
  assert.equal(vozPrincipal([voz(1996790, 'Mauro Ramos', 2)], 2).rotulo, 'Voz no Brasil')
})

test('ficha: o perfil profissional vira linha que abre o modal; admin sem perfil vê "Buscar"', () => {
  const agora = new Date('2026-10-27T12:00:00').getTime()
  const base = { pessoa: { departamento: 'Acting' }, creditos: {}, agora }
  const linha = (f) => f.find((l) => l.acao === 'perfil-dublagem')
  assert.deepEqual(linha(fichaDaPessoa({ ...base, perfilDublagem: { inicio: [{ a: 1989 }], status: 'Ativo' } })),
    { rotulo: 'Perfil profissional', valor: 'Desde 1989 · 37 anos', acao: 'perfil-dublagem' })
  assert.equal(linha(fichaDaPessoa(base)), undefined)
  assert.equal(linha(fichaDaPessoa({ ...base, buscarPerfil: true })).valor, 'Buscar na wiki')
})

test('estudiosFrequentes: nome sujo de importação antiga junta com o limpo', () => {
  const dublagens = [
    { chave: 'filme:1', estudio: 'Scriptus Comunicações' },
    { chave: 'filme:2', estudio: 'Scriptus Comunicações|direção_de_dublagem=Paula Amorim' },
    { chave: 'filme:3', estudios: ['[[Scriptus Comunicações]', 'Doxa Way'] },
  ]
  assert.deepEqual(estudiosFrequentes(dublagens), [{ nome: 'Scriptus Comunicações', total: 3 }, { nome: 'Doxa Way', total: 1 }])
})

test('os rostos dos personagens no pôster: só com foto, sem repetir, até 3', async () => {
  const { personagensDoTitulo } = await import('@/utils/detalhesPessoa')
  const t = { atores: [
    { personagem: 'Gonbe', personagemImagem: 'g' },
    { personagem: 'Sem foto' },
    { personagem: 'Gonbe (outro ator)', personagemImagem: 'g' },
    { personagem: 'Seto (voz)', personagemImagem: 's' },
    { personagem: 'Nami', personagemImagem: 'n' },
    { personagem: 'Luffy', personagemImagem: 'l' },
  ] }
  assert.deepEqual(personagensDoTitulo(t), [{ nome: 'Gonbe', imagem: 'g' }, { nome: 'Seto', imagem: 's' }, { nome: 'Nami', imagem: 'n' }])
  assert.deepEqual(personagensDoTitulo({ atores: [{ personagem: 'X' }] }), [])
  assert.deepEqual(personagensDoTitulo(null), [])
})

test('dublagensRecentes com destaque: os com rostos entram mesmo antigos, logo depois dos mais novos', () => {
  const titulos = Array.from({ length: 10 }, (_, i) => ({ chave: `n${i}`, ano: String(2026 - i), poster: '/p' }))
    .concat([{ chave: 'anime', ano: '1999', poster: '/p', rostos: true }, { chave: 'anime2', ano: '1990', poster: '/p', rostos: true }])
  const r = dublagensRecentes(titulos, 6, { destaque: (t) => t.rostos, reservados: 4, depoisDe: 2 })
  assert.deepEqual(r.map((t) => t.chave), ['n0', 'n1', 'anime', 'anime2', 'n2', 'n3'])
  // sem destaque: como antes
  assert.deepEqual(dublagensRecentes(titulos, 3).map((t) => t.chave), ['n0', 'n1', 'n2'])
  // com destaque entre os mais novos: fica no lugar
  const t2 = [{ chave: 'a', ano: '2026', poster: '/p', rostos: true }, { chave: 'b', ano: '2025', poster: '/p' }]
  assert.deepEqual(dublagensRecentes(t2, 5, { destaque: (t) => t.rostos }).map((t) => t.chave), ['a', 'b'])
})

test('ficha: "Na dublagem" conta os mesmos títulos do "Ver tudo" (com as vozes adicionais)', async () => {
  const { fichaDaPessoa } = await import('@/utils/detalhesPessoa')
  const dublagens = Array.from({ length: 12 }, (_, i) => ({ chave: `filme:${i}`, atorId: i + 1, personagem: `P${i}` }))
  const linha = (ficha) => ficha.find((f) => f.rotulo === 'Na dublagem')?.valor || ''
  assert.match(linha(fichaDaPessoa({ pessoa: {}, creditos: {}, dublagens })), /^12 títulos/)
  assert.match(linha(fichaDaPessoa({ pessoa: {}, creditos: {}, dublagens, totalTitulos: 14 })), /^14 títulos · 12 atores/)
  // nunca menos que os da própria lista
  assert.match(linha(fichaDaPessoa({ pessoa: {}, creditos: {}, dublagens, totalTitulos: 3 })), /^12 títulos/)
})

test('o título mais recente (pelo ano de lançamento): sem vozes adicionais nem sem ano; o rótulo muda para quem faleceu', () => {
  const t = (chave, ano, atores = [{ id: 1 }]) => ({ chave, tipo: 'filme', id: Number(chave.slice(1)), titulo: `T${chave}`, ano, atores })
  const titulos = [t('f1', '2019'), t('f2', '2025-03-01'), t('f3', '2025-11-20'), t('f4', null), t('f5', '2026', [])]
  // f5 (2026) é só vozes adicionais; f4 sem ano; no mesmo ano, a data mais nova
  assert.equal(tituloMaisRecente(titulos).chave, 'f3')
  assert.equal(tituloMaisRecente([t('f4', null)]), null)
  assert.equal(tituloMaisRecente([]), null)

  const linha = (pessoa) => fichaDaPessoa({ pessoa, creditos: {}, dublagens: [], titulos, totalTitulos: 5 }).find((l) => l.acao === 'titulo-recente')
  assert.deepEqual(linha({}), { rotulo: 'Mais recente', valor: 'Tf3 (2025)', acao: 'titulo-recente' })
  assert.equal(linha({ falecimento: '2020-05-01' }).rotulo, 'Último lançamento com a voz')
})
