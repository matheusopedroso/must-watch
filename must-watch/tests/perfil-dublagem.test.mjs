/* Perfil profissional do dublador: leitura do quadro da Dublagem Wiki e as regras (utils/perfilDublagem.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lerPerfilDublagemWiki, lerPerfilDubladorWiki } from '@/services/dublagemWiki/perfis'
import {
  anosNaDublagem, familiaPorGrupo, limparPerfilDublagem, linhasDoPerfil, mesmoPerfil, redesDoPerfil,
  resumoDoPerfil, textoDoStatus, tituloNoApp, vincularFamilia,
} from '@/utils/perfilDublagem'

// trechos reais dos quadros (27/10/2026)
const MAURO = `{{Infobox de dublador
|nome=Mauro Ramos
|nome_completo=Mauro Sérgio Arantes Ramos
|filhos=[[Fernanda Ramos]]<hr>Guilherme Ramos
|lugar_onde_exerce_dublagem=Rio de Janeiro, RJ {{Bandeira|RJ}}<br><small>(1989-2016; ocasionalmente desde então)</small>{{traço}}São Paulo, SP {{Bandeira|SP}}<br><small>(2015-atualmente)</small>
|ocupação=Ator<br>Dublador<br>Ex-Diretor de Dublagem<br>Locutor
|primeiro_trabalho=[[Crepúsculo de uma Raça]]
|último_trabalho=
|entrada_dublagem=15 de março de 1989<ref>{{YouTube|#=watch?v=x|título=Podcast}}</ref><ref>{{Instagram|reels/y}}</ref>
|saída_dublagem=
|status=Ativo em Dublagem
|Empresas relacionadas=
|instagram=mauroramosdublagem
|twitter=
|youtube=@mauroramos5290
|demo_voz_natural=Doc (mp3cut.net).mp3
}}'''Mauro Sérgio Arantes Ramos''' é um ator.`

const WENDEL = `{{Infobox de dublador
|nome=Wendel Bezerra
|família=[[Ulisses Bezerra]] (Irmão)<br>[[Úrsula Bezerra]] (Irmã)<br>Wellington Bezerra (Irmão)<br>
|conjuge=[[Angélica Santos]] (Ex)<br>[[Aline Lacerda]] (Atual)<br>
|lugar_onde_exerce_dublagem=São Paulo, SP {{Bandeira|SP}}<hr>Rio de Janeiro, RJ {{Bandeira|RJ}}
|ocupação=Ator<br>Dublador<br>''YouTuber''<br>
|entrada_dublagem=1979
|status=Ativo em dublagem
|Empresas relacionadas=[[UniDub]]
|tiktok=@tiowendel
|anos ativo={{Idade|0|0|1978}}|demo_voz_natural=Wendel.mp3|threads=wendel_bezerra}}
Texto.`

const BRIGGS = `{{Infobox de dublador
|nome=Guilherme Briggs
|primeiro_trabalho=[[Hooperman]]
|último_trabalho=[[Liga da Justiça (2017)]]<br><small>(direção de dublagem)</small>
|entrada_dublagem=1991<br><small>(dublagem)</small><br>{{Traço}}2003<br><small>(direção de dublagem)</small>
|saída_dublagem=2017<br><small>(direção de dublagem)</small>
|lugar_onde_exerce_dublagem=Rio de Janeiro, RJ {{Bandeira|RJ}}<br><small>(1991-2022; presencial)</small><br><small>(2022-Presente; remoto)</small>{{Traço}}Teresópolis, RJ<br><small>(Remoto)</small>
|status=Ativo em dublagem
}}`

const OUT_2026 = new Date('2026-10-27T12:00:00').getTime()

test('quadro da wiki: notas, datas, referências e o "}}" do último campo', () => {
  const p = lerPerfilDublagemWiki(MAURO)
  assert.equal(p.nomeCompleto, 'Mauro Sérgio Arantes Ramos')
  assert.deepEqual(p.ocupacoes, ['Ator', 'Dublador', 'Ex-Diretor de Dublagem', 'Locutor'])
  assert.deepEqual(p.inicio, [{ a: 1989, d: '1989-03-15' }])
  assert.equal(p.saida, undefined)
  assert.deepEqual(p.primeiro, [{ t: 'Crepúsculo de uma Raça' }])
  assert.deepEqual(p.locais, [
    { t: 'Rio de Janeiro, RJ', n: '1989-2016; ocasionalmente desde então' },
    { t: 'São Paulo, SP', n: '2015-atualmente' },
  ])
  assert.equal(p.status, 'Ativo em Dublagem')
  assert.equal(p.empresas, undefined)
  // só quem tem página na wiki entra na família
  assert.deepEqual(p.familia, [{ nome: 'Fernanda Ramos', g: 'filhos' }])
  assert.deepEqual(p.redes, { instagram: 'mauroramosdublagem', youtube: '@mauroramos5290' })
})

test('quadro da wiki: família com parentesco, empresa ligada, campos na mesma linha', () => {
  const p = lerPerfilDublagemWiki(WENDEL)
  assert.deepEqual(p.familia, [
    { nome: 'Ulisses Bezerra', g: 'familia', n: 'Irmão' },
    { nome: 'Úrsula Bezerra', g: 'familia', n: 'Irmã' },
    { nome: 'Angélica Santos', g: 'conjuge', n: 'Ex' },
    { nome: 'Aline Lacerda', g: 'conjuge', n: 'Atual' },
  ])
  assert.deepEqual(p.ocupacoes, ['Ator', 'Dublador', 'YouTuber'])
  assert.deepEqual(p.empresas, ['UniDub'])
  assert.deepEqual(p.locais, [{ t: 'São Paulo, SP' }, { t: 'Rio de Janeiro, RJ' }])
  assert.deepEqual(p.redes, { tiktok: '@tiowendel', threads: 'wendel_bezerra' })
})

test('quadro da wiki: vários inícios, saída com nota, título com ano fica inteiro, duas notas juntas', () => {
  const p = lerPerfilDublagemWiki(BRIGGS)
  assert.deepEqual(p.inicio, [{ a: 1991, n: 'dublagem' }, { a: 2003, n: 'direção de dublagem' }])
  assert.deepEqual(p.saida, [{ a: 2017, n: 'direção de dublagem' }])
  assert.deepEqual(p.ultimo, [{ t: 'Liga da Justiça (2017)', n: 'direção de dublagem' }])
  assert.deepEqual(p.locais, [
    { t: 'Rio de Janeiro, RJ', n: '1991-2022; presencial · 2022-Presente; remoto' },
    { t: 'Teresópolis, RJ', n: 'Remoto' },
  ])
})

test('perfil do dublador inteiro traz o perfil profissional; quadro vazio → null', () => {
  assert.equal(lerPerfilDubladorWiki(MAURO).perfilDublagem.nomeCompleto, 'Mauro Sérgio Arantes Ramos')
  assert.equal(lerPerfilDublagemWiki('{{Infobox de dublador\n|nome=X\n|status=\n}}'), null)
})

test('limpar: campos desconhecidos, rede inválida, id estranho e fonte de outro site saem', () => {
  const p = limparPerfilDublagem({
    status: 'Ativo', hackeado: 'x', redes: { instagram: 'ok_1', youtube: 'javascript:alert(1)', orkut: 'a' },
    familia: [{ nome: 'A', g: 'familia', id: '../x' }, { nome: 'B', g: 'primo' }, { nome: 'C', g: 'filhos', id: 'mw-c-1' }],
    inicio: [{ a: 1800 }, { a: 1990, d: '1991-01-01' }], fonte: 'https://outro.site/x',
  })
  assert.deepEqual(p, {
    inicio: [{ a: 1990 }], status: 'Ativo', redes: { instagram: 'ok_1' },
    familia: [{ nome: 'A', g: 'familia' }, { nome: 'C', g: 'filhos', id: 'mw-c-1' }],
  })
  assert.equal(limparPerfilDublagem({ fonte: 'https://dublagem.fandom.com/wiki/X' }), null)
  assert.equal(limparPerfilDublagem(null), null)
  assert.ok(mesmoPerfil({ status: 'A', lixo: 1 }, { status: 'A' }))
  assert.ok(!mesmoPerfil({ status: 'A' }, { status: 'B' }))
})

test('anos na dublagem: aniversário com a data completa, saída geral, quem parou', () => {
  assert.equal(anosNaDublagem({ inicio: [{ a: 1989, d: '1989-03-15' }] }, OUT_2026), 37)
  assert.equal(anosNaDublagem({ inicio: [{ a: 1989, d: '1989-11-15' }] }, OUT_2026), 36)
  assert.equal(anosNaDublagem({ inicio: [{ a: 1958 }], saida: [{ a: 2010 }] }, OUT_2026), 52)
  // a saída com nota (direção de dublagem) não encerra a carreira
  assert.equal(anosNaDublagem({ inicio: [{ a: 1991 }], saida: [{ a: 2017, n: 'direção' }] }, OUT_2026), 35)
  assert.equal(anosNaDublagem({ inicio: [{ a: 1960 }], status: 'Falecido' }, OUT_2026), null)
  assert.equal(anosNaDublagem({ status: 'Ativo' }, OUT_2026), null)
})

test('resumo da ficha e status', () => {
  assert.equal(resumoDoPerfil({ inicio: [{ a: 1989 }], status: 'Ativo' }, OUT_2026), 'Desde 1989 · 37 anos')
  assert.equal(resumoDoPerfil({ inicio: [{ a: 1960 }], status: 'Falecido' }, OUT_2026), 'Desde 1960')
  assert.equal(resumoDoPerfil({ status: 'Ativo em Dublagem' }), 'Ativo em dublagem')
  assert.equal(resumoDoPerfil({ empresas: ['X'] }), 'Ver informações')
  assert.equal(resumoDoPerfil(null), '')
  assert.equal(textoDoStatus('ATIVA EM DUBLAGEM'), 'Ativa em dublagem')
})

test('linhas do modal: anos junto do início único; trabalho vira link quando está no app', () => {
  const titulos = [{ id: 9, tipo: 'filme', titulo: 'Crepúsculo de uma Raça', ano: '1964' }]
  const linhas = linhasDoPerfil(lerPerfilDublagemWiki(MAURO), { titulos, agora: OUT_2026 })
  assert.deepEqual(linhas.map((l) => l.id), ['nome', 'ocupacoes', 'inicio', 'primeiro', 'locais', 'status'])
  assert.deepEqual(linhas.find((l) => l.id === 'inicio').itens, [{ texto: '1989', nota: '37 anos' }])
  assert.equal(linhas.find((l) => l.id === 'primeiro').itens[0].midia, titulos[0])
  // vários inícios: os anos numa linha à parte
  const briggs = linhasDoPerfil(lerPerfilDublagemWiki(BRIGGS), { agora: OUT_2026 })
  assert.deepEqual(briggs.find((l) => l.id === 'anos').itens, [{ texto: '35 anos' }])
})

test('título da wiki no app: ignora o parêntese, usa o ano para desempatar, homônimo sem ano não liga', () => {
  const t = [
    { id: 1, tipo: 'filme', titulo: 'Liga da Justiça', ano: '2017' },
    { id: 2, tipo: 'filme', titulo: 'Liga da Justiça', ano: '2001' },
    { id: 3, tipo: 'serie', titulo: 'Hooperman', ano: '1987' },
  ]
  assert.equal(tituloNoApp('Liga da Justiça (2017)', t).id, 1)
  assert.equal(tituloNoApp('Liga da Justiça', t), null)
  assert.equal(tituloNoApp('Hooperman (série)', t).id, 3)
  assert.equal(tituloNoApp('Outro', t), null)
})

test('família ligada ao app pelo nome (homônimo não liga), agrupada; redes com endereço', () => {
  const p = vincularFamilia(lerPerfilDublagemWiki(WENDEL), [
    { id: '10', nome: 'Ulisses Bezerra' }, { id: '11', nome: 'Aline Lacerda' }, { id: '12', nome: 'Aline Lacerda' },
  ])
  const grupos = familiaPorGrupo(p)
  assert.deepEqual(grupos.map((g) => g.rotulo), ['Família', 'Cônjuge'])
  assert.equal(grupos[0].pessoas[0].id, '10')
  assert.equal(grupos[1].pessoas[1].id, undefined)
  assert.deepEqual(redesDoPerfil({ redes: { youtube: 'wendelbezerra', tiktok: '@tio', instagram: 'https://instagram.com/x' } }), [
    { id: 'instagram', rotulo: 'Instagram', url: 'https://instagram.com/x' },
    { id: 'youtube', rotulo: 'YouTube', url: 'https://www.youtube.com/@wendelbezerra' },
    { id: 'tiktok', rotulo: 'TikTok', url: 'https://www.tiktok.com/@tio' },
  ])
})

test('wiki por cima do salvo: campo editado fica (até vazio), o resto vem da wiki', async () => {
  const { juntarPerfilComWiki } = await import('@/utils/perfilDublagem')
  const atual = { status: 'Aposentado', locais: [{ t: 'Niterói' }], editados: ['status', 'empresas'], fonte: 'https://dublagem.fandom.com/wiki/A' }
  const wiki = { status: 'Ativo', locais: [{ t: 'Rio' }], empresas: ['UniDub'], fonte: 'https://dublagem.fandom.com/wiki/B' }
  assert.deepEqual(juntarPerfilComWiki(atual, wiki), {
    locais: [{ t: 'Rio' }], status: 'Aposentado', editados: ['status', 'empresas'], fonte: 'https://dublagem.fandom.com/wiki/B',
  })
  assert.deepEqual(juntarPerfilComWiki(null, wiki), wiki)
})

test('formulário: ida e volta sem mudar nada não trava; o que mudou trava; "usar a Wiki" destrava', async () => {
  const { perfilParaFormulario, perfilDoFormulario } = await import('@/utils/perfilDublagem')
  const perfil = lerPerfilDublagemWiki(WENDEL)
  const comId = { ...perfil, familia: perfil.familia.map((f) => (f.nome === 'Ulisses Bezerra' ? { ...f, id: '10' } : f)), inicio: [{ a: 1979, d: '1979-03-01' }] }
  const form = perfilParaFormulario(comId)
  assert.deepEqual(perfilDoFormulario(form, comId), comId, 'nada mudou: nada travado, id e data mantidos')
  form.status = 'Ativo em dublagem e direção'
  form.locais.push({ t: 'Lisboa', n: 'remoto' })
  form.familia[0].t = 'Ulisses B.' // nome trocado: o id sai
  const salvo = perfilDoFormulario(form, comId)
  assert.deepEqual(salvo.editados, ['locais', 'status', 'familia'])
  assert.equal(salvo.familia[0].id, undefined)
  assert.deepEqual(salvo.locais.at(-1), { t: 'Lisboa', n: 'remoto' })
  assert.deepEqual(perfilDoFormulario(perfilParaFormulario(salvo), salvo, ['status']).editados, ['locais', 'familia'])
  // apagou tudo de um campo: continua travado (vazio de propósito)
  const vazio = perfilParaFormulario(salvo)
  vazio.empresas = []
  assert.ok(perfilDoFormulario(vazio, salvo).editados.includes('empresas'))
})

test('"Onde dubla" vira "Onde dublou" para quem já parou', () => {
  const rotulo = (status) => linhasDoPerfil({ locais: [{ t: 'Rio de Janeiro, RJ' }], ...(status ? { status } : {}) }).find((l) => l.id === 'locais')?.rotulo
  assert.equal(rotulo(), 'Onde dubla')
  assert.equal(rotulo('ativo'), 'Onde dubla')
  assert.equal(rotulo('falecido'), 'Onde dublou')
  assert.equal(rotulo('aposentado'), 'Onde dublou')
})

test('"Saiu" vira "Dublou até" para quem faleceu', () => {
  const rotulo = (status) => linhasDoPerfil({ saida: [{ a: 1998 }], ...(status ? { status } : {}) }).find((l) => l.id === 'saida')?.rotulo
  assert.equal(rotulo(), 'Saiu')
  assert.equal(rotulo('aposentado'), 'Saiu')
  assert.equal(rotulo('falecido'), 'Dublou até')
})
