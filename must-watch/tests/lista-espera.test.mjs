/* Lista de espera e convites por canal (utils/listaEspera.js, functions/convites.js, regras) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import {
  canalDaOrigem, canalDoPedido, destinoDoConvite, guardarOrigem, lerOrigem, linkDeEntrar, linkDoConvite, mailtoDaAprovacao, mailtoDoConvite,
  marcarRepetidos, mensagemDeAprovacao, mensagemDoConvite, origemDaVisita, pedidoComGoogle, resumoPorCanal, rotuloDoCanal, slugCanal, validarPedido,
} from '@/utils/listaEspera'

const require = createRequire(import.meta.url)
const servidor = require('../functions/convites.js')
const aprovacao = require('../functions/listaEspera.js')

const memoria = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } }

test('origem da visita: ?ref= ou utm_source, limpa; a primeira fica por 30 dias', () => {
  assert.equal(origemDaVisita('?ref=Instagram'), 'instagram')
  assert.equal(origemDaVisita('?utm_source=TikTok%20Ads&x=1'), 'tiktok-ads')
  assert.equal(origemDaVisita('?ref=Grupo Dublagem Brasil!'), 'grupo-dublagem-brasil')
  assert.equal(origemDaVisita(''), null)
  const a = memoria()
  guardarOrigem('?ref=instagram', 1000, a)
  guardarOrigem('?ref=tiktok', 2000, a) // a primeira vale
  assert.equal(lerOrigem(3000, a), 'instagram')
  assert.equal(lerOrigem(1000 + 31 * 24 * 3600 * 1000, a), null)
  assert.equal(canalDaOrigem('instagram'), 'instagram')
  assert.equal(canalDaOrigem('grupo-dublagem-brasil'), '')
})

test('/convite curto: canal vira a origem e a rota (aberta) leva ao Google', () => {
  assert.deepEqual(destinoDoConvite('tiktok'), { convite: null, ref: 'tiktok' })
  assert.deepEqual(destinoDoConvite('Instagram Stories'), { convite: null, ref: 'instagram-stories' })
  assert.deepEqual(destinoDoConvite(''), { convite: null, ref: null })
  assert.deepEqual(destinoDoConvite(undefined), { convite: null, ref: null })
  assert.deepEqual(destinoDoConvite('mw-abcd-efgh'), { convite: 'MW-ABCD-EFGH', ref: null })
  assert.deepEqual(destinoDoConvite('MWABCDEFGH'), { convite: 'MW-ABCD-EFGH', ref: null })
  const router = readFileSync(new URL('../src/router/index.js', import.meta.url), 'utf8')
  assert.match(router, /path: '\/convite\/:trecho\?', name: 'convite', meta: \{ publica: true \}/)
  assert.match(router, /const \{ ref \} = destinoDoConvite[\s\S]*?return \{ name: 'entrar' \}/)
})

test('validarPedido: nome e e-mail; canal desconhecido vira "outro"', () => {
  assert.deepEqual(validarPedido({ nome: '  Ana   Lima ', email: ' Ana@Email.COM ', canal: 'instagram' }),
    { ok: true, erro: '', dados: { nome: 'Ana Lima', email: 'ana@email.com', canal: 'instagram' } })
  assert.equal(validarPedido({ nome: 'Ana', email: 'ana@', canal: 'x' }).ok, false)
  assert.equal(validarPedido({ nome: '', email: 'ana@email.com' }).ok, false)
  assert.equal(validarPedido({ nome: 'Ana', email: 'ana@email.com', canal: 'hacker' }).dados.canal, 'outro')
})

test('canal do pedido, repetidos, link e mensagem do convite', () => {
  assert.equal(canalDoPedido({ origem: 'instagram', canal: 'amigo' }), 'instagram')
  assert.equal(canalDoPedido({ origem: null, canal: 'amigo' }), 'amigo')
  assert.equal(rotuloDoCanal('grupo'), 'Grupo ou comunidade de dublagem')
  assert.equal(rotuloDoCanal('festival-x'), 'festival-x')
  const lista = marcarRepetidos([
    { id: 'b', email: 'ana@x.com', criadoEm: 2 }, { id: 'a', email: 'ANA@x.com', criadoEm: 1 }, { id: 'c', email: 'bia@x.com', criadoEm: 3 },
  ])
  assert.deepEqual(lista.map((p) => [p.id, p.repetido]), [['b', true], ['a', false], ['c', false]])
  assert.equal(linkDoConvite('MW-ABCD-EFGH', { origem: 'https://mustwatch.com.br' }), 'https://mustwatch.com.br/entrar?convite=MW-ABCD-EFGH')
  assert.equal(linkDoConvite('MW-ABCD-EFGH', { origem: 'https://mustwatch.com.br', volta: '/ator/1' }), 'https://mustwatch.com.br/entrar?convite=MW-ABCD-EFGH&volta=%2Fator%2F1')
  const msg = mensagemDoConvite({ nome: 'Ana Lima', codigo: 'MW-ABCD-EFGH', link: 'https://mustwatch.com.br/entrar?convite=MW-ABCD-EFGH' })
  assert.match(msg, /^Oi, Ana! /)
  assert.match(msg, /MW-ABCD-EFGH/)
  assert.match(mailtoDoConvite({ email: 'ana@x.com', nome: 'Ana', codigo: 'C', link: 'L' }), /^mailto:ana%40x\.com\?subject=Seu%20convite/)
})

test('resumoPorCanal: pedidos, convidados, códigos, resgates e atividade', () => {
  const linhas = resumoPorCanal({
    pedidos: [
      { origem: 'instagram', canal: 'amigo', status: 'convidado' },
      { origem: null, canal: 'instagram', status: 'pendente' },
      { origem: null, canal: 'amigo', status: 'pendente' },
      { origem: null, canal: 'amigo', status: 'aprovado' }, // aprovado pela conta Google: também conta
    ],
    convites: [{ canal: 'instagram', usos: 1 }, { canal: 'instagram', usos: 0 }, { canal: '', usos: 5 }],
    atividade: { instagram: { ativos7: 1, voltaram: 1 } },
  })
  assert.deepEqual(linhas.map((l) => [l.canal, l.pedidos, l.convidados, l.codigos, l.resgates, l.ativos7]), [
    ['sem-canal', 0, 0, 1, 5, null],
    ['instagram', 2, 1, 2, 1, 1],
    ['amigo', 2, 1, 0, 0, null],
  ])
})

test('servidor: resgates por conta (o primeiro convite vale) e atividade por canal', () => {
  const doc = (dados) => ({ data: () => dados })
  const DIA = 24 * 3600 * 1000
  const resgates = servidor.resgatesDosConvites([
    doc({ canal: 'Instagram', usadoPor: { u1: 10 * DIA, u2: 12 * DIA } }),
    doc({ canal: 'amigo', usadoPor: { u1: 11 * DIA } }),
    doc({ usadoPor: { u3: 1 * DIA } }),
  ])
  assert.deepEqual(resgates.map((r) => [r.uid, r.canal]).sort(), [['u1', 'instagram'], ['u2', 'instagram'], ['u3', 'sem-canal']])
  const agora = 30 * DIA
  const ultimo = new Map([['u1', 29 * DIA], ['u2', 13 * DIA], ['u3', 2 * DIA]])
  assert.deepEqual(servidor.atividadePorCanal(resgates, ultimo, agora), {
    instagram: { resgates: 2, ativos7: 1, voltaram: 1 },
    'sem-canal': { resgates: 1, ativos7: 0, voltaram: 0 },
  })
  // o mesmo slug dos dois lados
  assert.equal(slugCanal('Instagram'), 'instagram')
})

test('regras: pedidosConvite só cria o próprio, pendente; só o admin lista', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.slice(regras.indexOf('match /pedidosConvite/{uid}'), regras.indexOf('match /convitesTentativas'))
  assert.match(bloco, /request\.auth\.uid == uid/)
  assert.match(bloco, /status == 'pendente'/)
  assert.match(bloco, /allow get: if request\.auth != null && request\.auth\.uid == uid;/)
  assert.match(bloco, /allow read, update, delete: if isAdmin\(\);/)
  const index = readFileSync(new URL('../functions/index.js', import.meta.url), 'utf8')
  assert.match(index, /require\('\.\/convites'\)\.registrar\(exports/)
})

test('situacaoDoConvite: ativo, esgotado, expirado, desativado e inexistente', async () => {
  const { situacaoDoConvite, AVISO_DO_CONVITE } = await import('@/utils/listaEspera')
  assert.equal(situacaoDoConvite({ ativo: true, usos: 0, limite: 1 }, 10), 'ativo')
  assert.equal(situacaoDoConvite({ ativo: true, usos: 1, limite: 1 }, 10), 'esgotado')
  assert.equal(situacaoDoConvite({ ativo: true, usos: 0, limite: 1, expiraEm: 5 }, 10), 'expirado')
  assert.equal(situacaoDoConvite({ ativo: false, usos: 0, limite: 1 }, 10), 'desativado')
  assert.equal(situacaoDoConvite(null), 'inexistente')
  assert.ok(AVISO_DO_CONVITE.esgotado.includes('já foi usado'))
})

test('aprovação pela conta Google: aviso pronto e o que o servidor grava', async () => {
  assert.equal(pedidoComGoogle({ google: true }), true)
  assert.equal(pedidoComGoogle({}), false)
  assert.equal(linkDeEntrar({ origem: 'https://mustwatch.com.br' }), 'https://mustwatch.com.br/entrar')
  const msg = mensagemDeAprovacao({ nome: 'Ana Lima', link: 'https://mustwatch.com.br/entrar' })
  assert.match(msg, /^Oi, Ana! Seu acesso/)
  assert.match(msg, /mesma conta Google/)
  assert.doesNotMatch(msg, /MW-/) // sem código
  assert.match(mailtoDaAprovacao({ email: 'ana@x.com', nome: 'Ana', link: 'L' }), /^mailto:ana%40x\.com\?subject=Voc%C3%AA%20entrou/)

  assert.match(aprovacao.gerarCodigo(), /^MW-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  const { convite, pedido } = aprovacao.dadosDaAprovacao({ nome: 'Ana', email: 'ana@x.com', origem: 'Instagram', canal: 'amigo' }, 'u1', 'MW-AAAA-BBBB', 50)
  // um convite só de registro, já usado pela conta: conta em Testadores e no resumo por canal
  assert.deepEqual(convite, { limite: 1, usos: 1, usadoPor: { u1: 50 }, expiraEm: null, ativo: false, nota: 'Lista: Ana <ana@x.com>', canal: 'instagram', origem: 'lista', criadoEm: 50 })
  assert.deepEqual(servidor.resgatesDosConvites([{ data: () => convite }]).map((r) => [r.uid, r.canal]), [['u1', 'instagram']])
  assert.deepEqual(pedido, { status: 'aprovado', codigo: 'MW-AAAA-BBBB', aprovadoEm: 50, atualizadoEm: 50 })
  assert.equal(await aprovacao.avisarAprovacao({}), 'pendente') // sem e-mail ainda: fica para avisar
  const index = readFileSync(new URL('../functions/index.js', import.meta.url), 'utf8')
  assert.match(index, /require\('\.\/listaEspera'\)\.registrar\(exports/)
})

test('regras: pedido com a conta Google só com o e-mail da própria conta', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.slice(regras.indexOf('match /pedidosConvite/{uid}'), regras.indexOf('match /convitesTentativas'))
  assert.match(bloco, /hasOnly\(\['nome', 'email', 'canal', 'origem', 'status', 'criadoEm', 'foto', 'google'\]\)/)
  assert.match(bloco, /'google\.com' in request\.auth\.token\.firebase\.identities/)
  assert.match(bloco, /request\.resource\.data\.email == request\.auth\.token\.email\.lower\(\)/)
})

test('páginas abertas: só o login e o convite ficam sem o menu do app para quem tem acesso', () => {
  const router = readFileSync(new URL('../src/router/index.js', import.meta.url), 'utf8')
  const semMenu = [...router.matchAll(/name: '([\w-]+)', meta: \{ ([^}]*)\}/g)]
    .filter(([, , meta]) => /publica: true/.test(meta) && !/menuComConta: true/.test(meta))
    .map(([, nome]) => nome)
  assert.deepEqual(semMenu.sort(), ['convite', 'entrar'])
})
