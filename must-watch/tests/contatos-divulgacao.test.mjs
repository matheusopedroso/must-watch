/* Admin → Divulgação → Contatos: etapas, follow-up, redes, mensagem e validação (utils/contatosDivulgacao.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  contagemPorEtapa, contatosVisiveis, handlesDasRedes, horaDoFollowup, idDoContato, lerContato, limparHandle, linkDaPagina,
  mensagemDoContato, mudancaDeEtapa, redesDoFormulario, validarContato,
} from '@/utils/contatosDivulgacao'
import { CONTATOS_INICIAIS } from '@/dados/contatosIniciais'

const DIA = 86_400_000
const AGORA = Date.UTC(2026, 9, 19, 12)

test('follow-up: mensagem enviada há 6 dias ou mais, e só nessa etapa', () => {
  assert.equal(horaDoFollowup({ status: 'enviada', contatoEm: AGORA - 6 * DIA }, AGORA), true)
  assert.equal(horaDoFollowup({ status: 'enviada', contatoEm: AGORA - 5 * DIA }, AGORA), false)
  assert.equal(horaDoFollowup({ status: 'followup', contatoEm: AGORA - 30 * DIA }, AGORA), false)
  assert.equal(horaDoFollowup({ status: 'enviada', contatoEm: null }, AGORA), false)
})

test('etapa: mandar mensagem ou follow-up marca a data; etapa desconhecida não muda nada', () => {
  assert.deepEqual(mudancaDeEtapa('enviada', AGORA), { status: 'enviada', contatoEm: AGORA })
  assert.deepEqual(mudancaDeEtapa('followup', AGORA), { status: 'followup', contatoEm: AGORA })
  assert.deepEqual(mudancaDeEtapa('respondeu', AGORA), { status: 'respondeu' })
  assert.equal(mudancaDeEtapa('qualquer', AGORA), null)
})

test('lista: contagem por etapa, filtro, busca e ordem (follow-up primeiro, descartados no fim)', () => {
  const lista = [
    { id: 'a', nome: 'Bia', status: 'abordar', prioridade: 2, redes: [] },
    { id: 'b', nome: 'Ana', status: 'abordar', prioridade: 1, papeis: 'Eleven', redes: [] },
    { id: 'c', nome: 'Caio', status: 'enviada', contatoEm: AGORA - 7 * DIA, prioridade: 3, redes: [] },
    { id: 'd', nome: 'Duda', status: 'descartado', prioridade: 1, redes: [{ handle: '@dudinha' }] },
  ]
  assert.deepEqual(contagemPorEtapa(lista), { abordar: 2, enviada: 1, followup: 0, respondeu: 0, entrou: 0, descartado: 1 })
  assert.deepEqual(contatosVisiveis(lista, { agora: AGORA }).map((c) => c.id), ['c', 'b', 'a', 'd'])
  assert.deepEqual(contatosVisiveis(lista, { etapa: 'abordar', agora: AGORA }).map((c) => c.id), ['b', 'a'])
  assert.deepEqual(contatosVisiveis(lista, { busca: 'eleven', agora: AGORA }).map((c) => c.id), ['b'])
  assert.deepEqual(contatosVisiveis(lista, { busca: 'dudinha', agora: AGORA }).map((c) => c.id), ['d'])
})

test('redes: o @, o link ou o nome viram o perfil certo, e voltam para o formulário', () => {
  assert.equal(limparHandle('@florapaulita'), 'florapaulita')
  assert.equal(limparHandle('https://www.instagram.com/florapaulita/?hl=pt'), 'florapaulita')
  assert.equal(limparHandle('https://www.tiktok.com/@yurichesman.dub'), 'yurichesman.dub')
  assert.equal(limparHandle('https://www.youtube.com/c/BiaMenezesOficial'), 'BiaMenezesOficial')
  const redes = redesDoFormulario({ instagram: '@florapaulita', tiktok: '', x: 'florapaulita' })
  assert.deepEqual(redes, [
    { rede: 'Instagram', handle: '@florapaulita', url: 'https://www.instagram.com/florapaulita/' },
    { rede: 'X', handle: '@florapaulita', url: 'https://x.com/florapaulita' },
  ])
  assert.deepEqual(handlesDasRedes(redes), { instagram: 'florapaulita', tiktok: '', youtube: '', x: 'florapaulita' })
})

test('mensagem: com a página ligada leva o link aberto (?ref=dublador); sem ela, vai sem link', () => {
  assert.equal(linkDaPagina('9876', 'https://mustwatch.com.br'), 'https://mustwatch.com.br/ator/9876?ref=dublador')
  assert.equal(linkDaPagina(null), '')
  const comLink = mensagemDoContato({ nome: 'Flora Paulita', pessoaId: '9876' }, 'https://mustwatch.com.br')
  assert.match(comLink, /^Oi, Flora!/)
  assert.match(comLink, /Corrijo na hora/)
  assert.match(comLink, /https:\/\/mustwatch\.com\.br\/ator\/9876\?ref=dublador$/)
  assert.doesNotMatch(mensagemDoContato({ nome: 'Bia Menezes' }, 'https://mustwatch.com.br'), /https:/)
})

test('validar: nome obrigatório, limites, só links https e padrões', () => {
  assert.equal(validarContato({ nome: '  ' }).ok, false)
  const { ok, dados } = validarContato({
    nome: 'Flora Paulita', tipo: 'xpto', prioridade: 9, fonte: 'javascript:alert(1)', papeis: 'x'.repeat(500),
    redes: [{ rede: 'Instagram', handle: '@flora', url: 'https://www.instagram.com/flora/' }, { rede: 'Ruim', url: 'http://inseguro' }],
  })
  assert.equal(ok, true)
  assert.equal(dados.tipo, 'dublador')
  assert.equal(dados.prioridade, 2)
  assert.equal(dados.fonte, '')
  assert.equal(dados.papeis.length, 300)
  assert.equal(dados.redes.length, 1)
  assert.equal(idDoContato('Ítalo Luiz'), 'italo-luiz')
  assert.equal(lerContato('x', { status: 'inventado' }).status, 'abordar')
})

test('sugestões iniciais: todas válidas, sem nomes repetidos', () => {
  const ids = CONTATOS_INICIAIS.map((c) => {
    assert.equal(validarContato(c).ok, true, c.nome)
    assert.ok(c.redes.length, `${c.nome} sem rede`)
    return idDoContato(c.nome)
  })
  assert.equal(new Set(ids).size, ids.length)
})

test('regras: contatos da divulgação só para o admin', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.slice(regras.indexOf('match /contatosDivulgacao/'), regras.indexOf('match /pedidosConvite/'))
  assert.match(bloco, /allow read, write: if isAdmin\(\);/)
})
