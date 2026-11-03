/* Admin → Divulgação → Contatos: etapas, follow-up, redes, mensagem e validação (utils/contatosDivulgacao.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  contagemPorEtapa, contatosVisiveis, handlesDasRedes, horaDoFollowup, idDoContato, lerContato, limparHandle, linkDaPagina,
  mudancaDeEtapa, redesDoFormulario, validarContato, comEvento, MAX_HISTORICO, textoDoEvento, respostasPorModelo, porcentagem,
  paginasParaLigar, entraramPeloConvite,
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
  assert.match(texto, /^Oi, Flora! Tudo bem\?/)
  assert.match(texto, /montei uma página .*: 3 títulos, com Glinda em Wicked e Young-Hee em Round 6\./)
  assert.match(texto, /em desenvolvimento/)
  assert.match(texto, /corrijo na hora/)
  assert.match(texto, /A página abre sem cadastro: https:\/\/mustwatch\.com\.br\/ator\/9876\?ref=dublador\n\nSe preferir, é só escrever para contato@mustwatch\.com\.br\.\n\nUm abraço!$/)
  // sem página ligada: sem link e sem personagens
  const sem = escreverMensagem('creditos', variaveisDoContato({ nome: 'Bia Menezes' }, { origem: ORIGEM }))
  assert.match(sem, /montei uma página com os seus trabalhos por lá\./)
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

test('histórico: guarda os eventos com a data, só os 40 mais novos, e vira texto', () => {
  const h = comEvento([], { tipo: 'etapa', etapa: 'enviada', modelo: 'creditos' }, AGORA)
  assert.deepEqual(h, [{ em: AGORA, tipo: 'etapa', etapa: 'enviada', modelo: 'creditos' }])
  let longo = []
  for (let i = 0; i < 50; i++) longo = comEvento(longo, { tipo: 'etapa', etapa: 'abordar' }, i)
  assert.equal(longo.length, MAX_HISTORICO)
  assert.equal(longo[0].em, 10)
  const rotulo = (id) => ({ creditos: 'Primeiro contato' }[id] || id)
  assert.equal(textoDoEvento(h[0], rotulo), 'Mensagem enviada · mensagem "Primeiro contato"')
  assert.equal(textoDoEvento({ tipo: 'convite', codigo: 'MW-AAAA-BBBB' }), 'Convite MW-AAAA-BBBB criado')
  assert.equal(textoDoEvento({ tipo: 'etapa', etapa: 'entrou', automatico: true }), 'Entrou no app com o convite')
})

test('respostas: pela primeira mensagem enviada; quem nunca recebeu não conta', () => {
  const ev = (etapa, modelo) => ({ tipo: 'etapa', etapa, ...(modelo ? { modelo } : {}), em: 1 })
  const lista = [
    { status: 'respondeu', historico: [ev('enviada', 'creditos'), ev('followup', 'followup'), ev('respondeu')] },
    { status: 'followup', historico: [ev('enviada', 'creditos'), ev('followup', 'followup')] },
    { status: 'entrou', historico: [ev('enviada', 'pauta'), ev('entrou')] },
    { status: 'descartado', historico: [ev('enviada', 'creditos'), ev('respondeu'), ev('descartado')] }, // respondeu um dia
    { status: 'enviada', historico: [] }, // marcado antes do histórico existir
    { status: 'abordar', historico: [] },
  ]
  const r = respostasPorModelo(lista)
  assert.equal(r.enviados, 5)
  assert.equal(r.responderam, 3)
  assert.deepEqual(r.porModelo, [
    { modelo: 'creditos', enviados: 3, responderam: 2 },
    { modelo: 'pauta', enviados: 1, responderam: 1 },
    { modelo: 'outra', enviados: 1, responderam: 0 },
  ])
  assert.equal(porcentagem(2, 3), '67%')
  assert.equal(porcentagem(0, 0), '—')
})

test('ligar páginas: mesmo nome de um só dublador do app; homônimo e quem já tem página ficam de fora', () => {
  const contatos = [
    { id: 'a', nome: 'Flora Paulita', tipo: 'dublador' },
    { id: 'b', nome: 'Ítalo Luiz', tipo: 'dublador' },
    { id: 'c', nome: 'Duda', tipo: 'dublador' },
    { id: 'd', nome: 'Glauco Marques', tipo: 'dublador', pessoaId: '9' },
    { id: 'e', nome: 'Storicast', tipo: 'podcast' },
  ]
  const dubladores = [{ id: 1, nome: 'Flora Paulita' }, { id: 2, nome: 'Italo Luiz' }, { id: 3, nome: 'Duda' }, { id: 4, nome: 'duda' }, { id: 5, nome: 'Glauco Marques' }, { id: 6, nome: 'Storicast' }]
  assert.deepEqual(paginasParaLigar(contatos, dubladores).map((p) => [p.contato.id, p.dublador.id]), [['a', 1], ['b', 2]])
})

test('convite usado: vai para "Entrou no app" (só quem ainda não está lá)', () => {
  const contatos = [{ id: 'a', convite: 'MW-1', status: 'respondeu' }, { id: 'b', convite: 'MW-2', status: 'respondeu' }, { id: 'c', convite: 'MW-3', status: 'entrou' }, { id: 'd', status: 'respondeu' }]
  assert.deepEqual(entraramPeloConvite(contatos, { 'MW-1': 1, 'MW-2': 0, 'MW-3': 1 }).map((c) => c.id), ['a'])
})

test('hoje: follow-up (o mais antigo primeiro), convite para quem respondeu, e a fila "Começar por aqui"', async () => {
  const { agendaDoDia } = await import('@/utils/contatosDivulgacao')
  const lista = [
    { id: 'a', nome: 'Ana', status: 'enviada', contatoEm: AGORA - 7 * DIA, prioridade: 1 },
    { id: 'b', nome: 'Bia', status: 'enviada', contatoEm: AGORA - 9 * DIA, prioridade: 2 },
    { id: 'c', nome: 'Caio', status: 'enviada', contatoEm: AGORA - 2 * DIA, prioridade: 1 },
    { id: 'd', nome: 'Duda', status: 'respondeu', prioridade: 2 },
    { id: 'e', nome: 'Eva', status: 'respondeu', convite: 'MW-1', prioridade: 2 },
    { id: 'f', nome: 'Fabi', status: 'abordar', prioridade: 1 },
    { id: 'g', nome: 'Gabi', status: 'abordar', prioridade: 1, pessoaId: '7' },
    { id: 'h', nome: 'Hugo', status: 'abordar', prioridade: 2 },
  ]
  const hoje = agendaDoDia(lista, { agora: AGORA })
  assert.deepEqual(hoje.followup.map((c) => c.id), ['b', 'a'])
  assert.deepEqual(hoje.convite.map((c) => c.id), ['d'])
  assert.deepEqual(hoje.comecar.map((c) => c.id), ['g', 'f']) // com página ligada primeiro
  assert.equal(hoje.total, 5)
  assert.equal(agendaDoDia([]).total, 0)
})

test('sugestões do app: mais títulos primeiro, sem quem já está na lista (página ou nome) nem os dispensados', async () => {
  const { vozesSugeridas, contatoDaSugestao } = await import('@/utils/contatosDivulgacao')
  const contatos = [{ nome: 'Flora Paulita', pessoaId: '1' }, { nome: 'Ítalo Luiz' }]
  const dubladores = [
    { id: '1', nome: 'Flora Paulita', obras: 90 },
    { id: '2', nome: 'Italo Luiz', obras: 80 },
    { id: '3', nome: 'Ana', obras: 10 },
    { id: '4', nome: 'Bruno', obras: 50, titulos: ['A', 'B', 'C', 'D'], estudio: 'Delart' },
    { id: '5', nome: 'Caio', obras: 70 },
  ]
  assert.deepEqual(vozesSugeridas(contatos, dubladores, { dispensados: ['5'] }).map((d) => d.id), ['4', '3'])
  assert.deepEqual(vozesSugeridas(contatos, dubladores, { max: 1 }).map((d) => d.id), ['5'])
  const novo = contatoDaSugestao(dubladores[3])
  assert.equal(novo.pessoaId, '4')
  assert.equal(novo.papeis, 'A, B, C')
  assert.match(novo.motivo, /^50 títulos no app · Delart\./)
  assert.equal(validarContato(novo).ok, true)
})

test('link à parte: o texto avisa que o link vem embaixo, e os links saem sozinhos (convite antes da página)', async () => {
  const { mensagemEmPartes, separarLinksPorPadrao } = await import('@/utils/mensagensDivulgacao')
  const v = variaveisDoContato({ nome: 'Flora Paulita', pessoaId: '9876' }, { convite: 'MW-ABCD-1234', origem: ORIGEM })
  const creditos = mensagemEmPartes('creditos', v, { separarLinks: true })
  assert.doesNotMatch(creditos.texto, /https:/)
  assert.match(creditos.texto, /link da página logo abaixo/)
  assert.deepEqual(creditos.links, [{ id: 'pagina', rotulo: 'Link da página', url: 'https://mustwatch.com.br/ator/9876?ref=dublador' }])
  const convite = mensagemEmPartes('convite', v, { separarLinks: true })
  assert.doesNotMatch(convite.texto, /https:|\[gere o convite\]/)
  assert.deepEqual(convite.links.map((l) => l.id), ['convite', 'pagina'])
  // sem separar: igual ao de sempre
  assert.equal(mensagemEmPartes('creditos', v).texto, escreverMensagem('creditos', v))
  assert.deepEqual(mensagemEmPartes('creditos', v).links, [])
  // sem página ligada: nada a separar, o follow-up oferece o material
  const semPagina = mensagemEmPartes('followup', variaveisDoContato({ nome: 'Canal X' }, { origem: ORIGEM }), { separarLinks: true })
  assert.deepEqual(semPagina.links, [])
  assert.match(semPagina.texto, /mando o material/)
  assert.equal(separarLinksPorPadrao({ redes: [{ rede: 'Instagram', url: 'https://instagram.com/x' }] }), true)
  assert.equal(separarLinksPorPadrao({ redes: [{ rede: 'YouTube' }] }), false)
})

test('a busca dos Contatos procura no app: só quem ainda não é contato, com os dispensados e o começo do nome primeiro', async () => {
  const { vozesDaBusca } = await import('@/utils/contatosDivulgacao')
  const contatos = [{ nome: 'Guilherme Marques', pessoaId: '7' }, { nome: 'Guilherme Lopes' }]
  const dubladores = [
    { id: '7', nome: 'Guilherme Marques', obras: 40 },
    { id: '8', nome: 'Guilherme Lopes', obras: 30 },
    { id: '1', nome: 'Guilherme Briggs', obras: 900 },
    { id: '2', nome: 'Ana Guilherme', obras: 950 },
    { id: '3', nome: 'Guilherme Conradi', obras: 120 },
  ]
  assert.deepEqual(vozesDaBusca(contatos, dubladores, 'guilherme').map((d) => d.id), ['1', '3', '2'])
  assert.deepEqual(vozesDaBusca(contatos, dubladores, 'Briggs').map((d) => d.id), ['1'])
  assert.deepEqual(vozesDaBusca(contatos, dubladores, 'g'), []) // 2 letras ou mais
  assert.deepEqual(vozesDaBusca(contatos, dubladores, 'guilherme', 1).map((d) => d.id), ['1'])
  assert.deepEqual(vozesDaBusca([], [], 'guilherme'), [])
})

test('o "Abordar" da página do dublador: o contato dele (página ou nome), senão o nome para a busca', async () => {
  const { alvoDaVoz } = await import('@/utils/contatosDivulgacao')
  const contatos = [{ id: 'a', nome: 'Flora Paulita', pessoaId: '1' }, { id: 'b', nome: 'Ítalo Luiz' }]
  const dubladores = [{ id: '1', nome: 'Flora Paulita' }, { id: '2', nome: 'Italo Luiz' }, { id: '3', nome: 'Guilherme Briggs' }]
  assert.equal(alvoDaVoz(contatos, dubladores, '1').contato.id, 'a')
  assert.equal(alvoDaVoz(contatos, dubladores, 2).contato.id, 'b') // pelo nome, sem acento
  assert.deepEqual(alvoDaVoz(contatos, dubladores, '3'), { busca: 'Guilherme Briggs' })
  assert.equal(alvoDaVoz(contatos, dubladores, '99'), null)
  assert.equal(alvoDaVoz(contatos, dubladores, ''), null)
})
