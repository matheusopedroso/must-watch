/* Admin → Divulgação → Contatos: etapas, follow-up, redes, mensagem e validação (utils/contatosDivulgacao.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  contagemPorEtapa, contatosVisiveis, handlesDasRedes, horaDoFollowup, idDoContato, lerContato, limparHandle, linkDaPagina,
  mudancaDeEtapa, redesDoFormulario, validarContato,
} from '@/utils/contatosDivulgacao'
import {
  escreverMensagem, modeloSugerido, modelosDoTipo, personagensDaCarreira, textoDosDestaques, variaveisDoContato,
} from '@/utils/mensagensDivulgacao'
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

const ORIGEM = 'https://mustwatch.com.br'
const OBRAS = [
  { chave: 'serie:1', titulo: 'Round 6', ano: '2021', personagem: 'Young-Hee' },
  { chave: 'serie:2', titulo: 'Bridgerton', ano: '2020', personagem: 'Penelope' },
  { chave: 'serie:2', titulo: 'Bridgerton', ano: '2020', personagem: 'Narradora' }, // mesma obra: 1 entrada
  { chave: 'filme:3', titulo: 'Wicked', ano: '2024', personagem: 'Glinda' },
  { chave: 'filme:4', titulo: 'Sem personagem', ano: '2025', personagem: '' },
]

test('mensagem: carreira no app, personagens escolhidos e o link aberto (?ref=dublador)', () => {
  assert.equal(linkDaPagina('9876', ORIGEM), 'https://mustwatch.com.br/ator/9876?ref=dublador')
  assert.equal(linkDaPagina(null), '')
  const carreira = personagensDaCarreira(OBRAS)
  assert.deepEqual(carreira.map((o) => o.personagem), ['Glinda', 'Young-Hee', 'Penelope'])
  assert.equal(textoDosDestaques(carreira), 'Glinda em Wicked, Young-Hee em Round 6 e Penelope em Bridgerton')
  const v = variaveisDoContato({ nome: 'Flora Paulita', pessoaId: '9876' }, { carreira, destaques: carreira.slice(0, 2), origem: ORIGEM })
  const texto = escreverMensagem('creditos', v)
  assert.match(texto, /^Oi, Flora! Montei uma página .*: 3 títulos, com Glinda em Wicked e Young-Hee em Round 6\./)
  assert.match(texto, /Corrijo na hora/)
  assert.match(texto, /A página abre sem cadastro: https:\/\/mustwatch\.com\.br\/ator\/9876\?ref=dublador$/)
  // sem página ligada: sem link e sem personagens
  const sem = escreverMensagem('creditos', variaveisDoContato({ nome: 'Bia Menezes' }, { origem: ORIGEM }))
  assert.match(sem, /^Oi, Bia! Montei uma página com os seus trabalhos de dublagem no Must Watch, um app sobre a dublagem brasileira\./)
  assert.doesNotMatch(sem, /https:/)
})

test('mensagem: convite volta para a página do dublador; sem código, avisa no texto', () => {
  const v = variaveisDoContato({ nome: 'Flora', pessoaId: '9876' }, { convite: 'MW-ABCD-1234', origem: ORIGEM })
  assert.equal(v.convite, 'https://mustwatch.com.br/entrar?convite=MW-ABCD-1234&volta=%2Fator%2F9876')
  assert.match(escreverMensagem('convite', v), /entrar\?convite=MW-ABCD-1234/)
  assert.match(escreverMensagem('convite', variaveisDoContato({ nome: 'Flora' }, { origem: ORIGEM })), /\[gere o convite\]/)
})

test('modelos: por tipo de contato e sugeridos pela etapa', () => {
  assert.deepEqual(modelosDoTipo('dublador').map((m) => m.id), ['creditos', 'followup', 'convite', 'corrigido'])
  assert.deepEqual(modelosDoTipo('podcast').map((m) => m.id), ['pauta', 'followup', 'convite'])
  assert.equal(modeloSugerido({ tipo: 'dublador', status: 'abordar' }), 'creditos')
  assert.equal(modeloSugerido({ tipo: 'canal', status: 'abordar' }), 'pauta')
  assert.equal(modeloSugerido({ tipo: 'dublador', status: 'enviada' }), 'followup')
  assert.equal(modeloSugerido({ tipo: 'canal', status: 'respondeu' }), 'convite')
  assert.equal(modeloSugerido({ tipo: 'canal', status: 'entrou' }), 'pauta')
  assert.match(escreverMensagem('pauta', variaveisDoContato({ nome: 'Desfoque Podcast', papeis: 'entrevistas' }, { origem: ORIGEM })), /^Oi, Desfoque! .*\(entrevistas\)/)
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
