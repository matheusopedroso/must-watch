// Abre as telas do admin com dados de mentira (telas/) no Playwright: cada uma tem que abrir SEM ERRO e mostrar o
// que importa; os prints ficam em telas-prints/ (o CI guarda como artefato da execução).
//   npm run telas          (precisa do Chromium do Playwright: npx playwright install chromium)
// Por quê (dez/2026): a prévia isolada pegou o modal "Importar dublagem" quebrando ao abrir antes de chegar ao app.
// Tela nova: o caso aqui embaixo + o que ela lê do banco trocado em telas/vite.config.mjs.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const RAIZ = join(import.meta.dirname, '..')
const PRINTS = join(RAIZ, 'telas-prints')
const PORTA = 5197

/*
 * Cada caso: o caminho, a largura (e a altura), o que fazer antes do print, o que TEM que aparecer (ver) e o que NÃO pode (naoVer).
 * Um texto que some (a tela quebrou no meio, um v-if errado) também falha.
 */
const CASOS = [
  { nome: 'lote-parado', caminho: '/lote?sim=1', largura: 1180, ver: ['Lote da wiki', 'Simular', 'Pausado pelo limite do dia', 'importariam'] },
  // rodando: "Começar de madrugada" some (só faz sentido parado)
  { nome: 'lote-rodando-mais-opcoes', caminho: '/lote?rodando=1', largura: 1180, antes: async (p) => p.click('summary'), ver: ['Processando: Naruto Shippuden', 'Recomeçar', 'Pausar'], naoVer: ['Começar de madrugada'] },
  { nome: 'lote-celular', caminho: '/lote?sim=1', largura: 400, ver: ['Lote da wiki', 'Simular'] },
  { nome: 'modal-wiki', caminho: '/modal', largura: 1100, ver: ['Para Naruto', 'Naruto Shippuden', 'Página da Dublagem Wiki'] },
  { nome: 'modal-anilist', caminho: '/modal', largura: 1100, antes: async (p) => p.getByRole('tab', { name: /AniList/ }).first().click(), ver: ['mais provável', 'Série · 2002'] },
  // a prévia (admin): o tópico do DubLanet abre a prévia de mentira (telas/falsos/motor.js); a escolha do ator e as vozes
  {
    nome: 'modal-previa', caminho: '/modal?admin', largura: 1100, altura: 1900, // alto: o modal rola por dentro
    antes: async (p) => { await p.getByRole('tab', { name: /DubLanet/ }).first().click(); await p.getByText('Naruto (Clássico)').click(); await p.waitForSelector('.item-importacao') },
    ver: ['Tópico 1', 'depois da ficha', 'escolha "Só o personagem", "Só LOCAL" ou deixe pendente', 'Só LOCAL automático', 'Só personagem automático', 'Só o personagem, sem ator', 'Kazuhiko Inoue', 'Locução', 'É Ursula Bezerra?', '“Taxista”', 'parece papel ou crédito técnico', 'É pessoa', 'Vozes adicionais · 2 de 2', 'Mostrar 1 sem mudança', 'Algo errado nesta página?', 'Diferente do cadastrado', 'Ano da dublagem', 'Importar 3'],
  },
  // a prévia única: a wiki e o DubLanet achados juntos ao abrir — o Naruto concorda (uma linha, dois selos), o Sasuke diverge
  {
    nome: 'modal-previa-unica', caminho: '/modal?admin&juntas', largura: 1100, altura: 1200,
    antes: async (p) => p.waitForSelector('.item-importacao'),
    ver: ['Fontes', '✓ Wiki', '✓ DubLanet', '+ Fonte', '2 de 3 selecionados', 'Muda (2)', 'As fontes divergem', 'Yuri Chesman', 'Fábio Lucindo', 'Versões da dublagem', '· 2007', 'Unidub', 'Importar 2'],
  },
  { nome: 'lote-dublanet-painel', caminho: '/lote-dublanet', largura: 1100, ver: ['Lote do DubLanet', 'De hora em hora', 'Pausar', '11.346', 'Chame a Parteira', 'parou: chegou ao máximo', 'Últimas importadas', 'Ver tudo o que o lote importou'] },
  { nome: 'lote-dublanet-pausado', caminho: '/lote-dublanet?pausado', largura: 400, ver: ['Pausado', 'Retomar', 'As rodadas não começam'] },
  { nome: 'lote-dublanet-manual', caminho: '/lote-dublanet-manual', largura: 1100, antes: async (p) => p.getByRole('button', { name: 'Importar', exact: true }).click(), ver: ['Lote do DubLanet', '17.421', 'com versões', 'gravações que sobram hoje', 'a fila não tem mais obras com versões'] },
  { nome: 'titulos-dublados-filtros', caminho: '/titulos-dublados', largura: 1100, antes: async (p) => { await p.getByRole('button', { name: 'Filtros' }).click(); await p.getByRole('button', { name: /Anos 90/ }).click() }, ver: ['Filtrar os títulos', 'Anos 90 · 3', 'Anos 2020 · 2', 'Antes de 1970 · 1', 'Sem ano · 1', 'Ver 3 títulos'] },
  { nome: 'titulos-dublados-celular', caminho: '/titulos-dublados', largura: 400, ver: ['Títulos dublados', 'Filtros'] },
  { nome: 'elenco-cards', caminho: '/elenco-cards', largura: 1100, ver: ['Destaques do elenco', 'Voz: Mariana Torres', '2 vozes', 'Pessoa Sem Foto', '62 episódios'] },
  // a aba Dubladores: a foto do dublador, a fotinha do ator; quem dubla o protagonista primeiro; as vozes adicionais embaixo
  { nome: 'dubladores-titulo', caminho: '/dubladores-titulo', largura: 1100, ver: ['vozes', 'Mariana Torres', 'voz de Daenerys Targaryen', 'Sansa Stark e Arya Stark', 'Vozes adicionais · 1', 'Fulana de Tal'] },
  { nome: 'dubladores-titulo-celular', caminho: '/dubladores-titulo', largura: 400, ver: ['Mauro Ramos', 'voz de Tyrion Lannister'] },
  { nome: 'elenco-cards-celular', caminho: '/elenco-cards', largura: 400, ver: ['Elenco', 'Voz: Mauro Ramos'] },
  { nome: 'elenco-cards-admin', caminho: '/elenco-cards?admin', largura: 1100, ver: ['Elenco', 'Voz: Mariana Torres'] },
  { nome: 'elenco-cards-acoes', caminho: '/elenco-cards?admin', largura: 1100, antes: async (p) => p.getByRole('button', { name: 'Ações de Pessoa Sem Foto' }).click(), ver: ['Adicionar dublador', 'Ver os episódios', 'Abrir a página do ator'] },
  { nome: 'sobre-dados', caminho: '/sobre', largura: 1100, ver: ['De onde vêm os dados', 'Dublapédia do fórum', 'DubLanet', 'Obrigado, comunidade da dublagem'] },
  { nome: 'completar-sem-foto', caminho: '/completar-dubladores', largura: 1100, ver: ['Sem foto: para completar à mão', 'Ana Lúcia Menezes', '312 títulos', 'Carlos Seidl', '1 título'], naoVer: ['Ainda Não Visto'] },
  { nome: 'consertar-nomes', caminho: '/consertar-nomes', largura: 1100, ver: ['Consertar nomes', 'Apagar · 3', 'Juntar · 2', 'Renomear · 2', 'Dividir · 2', 'Arthur Salerno + Hector Gomes', 'Conferir à mão · 1', 'Leandro Vila,', 'Consertar 9'], naoVer: ['Bianca Alencar'] },
  { nome: 'limpar-sem-obras', caminho: '/limpar-sem-obras', largura: 1100, antes: async (p) => { await p.getByRole('button', { name: 'Conferir' }).click(); await p.getByText('Pode apagar · 2').waitFor() }, ver: ['6 cadastros aparecem', 'Pode apagar · 2', 'Mauro Araujo', 'Fica: tem obras · 1', 'Fica: só vozes adicionais · 1', 'Fica: direção ou tradução · 1', 'Não deu para conferir · 1', 'Apagar 2'], naoVer: ['Com Obras'] },
  { nome: 'comecados', caminho: '/comecados', largura: 400, ver: ['Começados', '3 filmes e 1 série', 'Interestelar', 'T2E4 · aberto no Stremio', 'Tirar da lista', 'Filmes'] },
  { nome: 'consertar-estudios', caminho: '/consertar-estudios', largura: 1100, ver: ['Consertar estúdios', 'Texto da wiki colado no nome · 1', 'Passar para o estúdio certo: Herbert Richers', 'Rótulo da versão · 1', 'Canal ou plataforma · 2', 'Netflix', 'Cara de título de filme · 1', 'Um Novato na Máfia', 'Consertar 4'], naoVer: ['Input Arte Sonora', 'Video Dub'] },
  { nome: 'juntar-estudios', caminho: '/juntar-estudios', largura: 1100, ver: ['Juntar estúdios', 'Mesmo nome, escrito diferente · 2', 'Iyuno Brasil', 'Mastersound', 'Um nome é o começo do outro · 1', 'Universal Cinergia', 'Juntar 2'], naoVer: ['Audio Corp'] },
  { nome: 'auditoria-nao-importadas', caminho: '/auditoria', largura: 1100, ver: ['Não importadas', 'Para conferir', 'Páginas alteradas', 'Erros · 2', 'Matrix', 'A wiki não respondeu'] },
  { nome: 'conferir-populares', caminho: '/auditoria?aba=conferir&fonte=dublanet&ordem=populares', largura: 400, ver: ['Mais populares no Brasil', '10% da base revisada', '40 conferidas nos últimos 7 dias', '519 cadastradas à mão', 'nº 40 no Brasil', 'nº 120 no Brasil', 'Green Book: O Guia'] },
  { nome: 'auditoria-lote-dublanet', caminho: '/auditoria?aba=conferir&fonte=dublanet', largura: 400, ver: ['DubLanet', 'Chame a Parteira', '2 dublagens para conferir', 'Importada em 15/12/2026'] },
  // o topo do admin no celular: o uso do dia desce para a linha de baixo (não espreme o título)
  // o banner da Início abre com o maior lançamento nos cinemas (selo e rótulo próprios)
  // o modal de editar estúdio no computador: largo (tamanho g, 720 px), com espaço para a descrição
  // o Transferir pergunta o que aconteceu com o nome: errado/duplicado (some) ou mudou de nome (fica "hoje …")
  { nome: 'transferir-estudio', caminho: '/transferir-estudio', largura: 1280, altura: 900, ver: ['O que aconteceu com', 'Nome errado ou duplicado', 'O estúdio mudou de nome'] },
  { nome: 'editar-estudio', caminho: '/editar-estudio', largura: 1280, altura: 860, ver: ['Editar estúdio', 'Preencher pela wiki', 'Fundação', 'Encerramento', 'Nomes anteriores'] },
  { nome: 'banner-lancamento', caminho: '/banner-lancamento', largura: 400, altura: 700, ver: ['Nos cinemas', 'Lançamento', 'Grande Estreia'] },
  { nome: 'topo-admin-celular', caminho: '/topo-admin', largura: 400, altura: 300, ver: ['leituras', 'gravações'] },
  { nome: 'modal-sem-wiki-celular', caminho: '/modal?semwiki=1', largura: 400, ver: ['Naruto (Clássico)', 'Tópico do DubLanet'] },
]

async function principal() {
  mkdirSync(PRINTS, { recursive: true })
  const servidor = await createServer({ configFile: join(RAIZ, 'telas', 'vite.config.mjs'), server: { port: PORTA, strictPort: true }, logLevel: 'error' })
  await servidor.listen()
  const navegador = await chromium.launch()
  const falhas = []
  try {
    for (const caso of CASOS) {
      const pagina = await navegador.newPage({ viewport: { width: caso.largura, height: caso.altura || 900 } })
      const erros = []
      pagina.on('pageerror', (e) => erros.push(`erro: ${e.message}`))
      pagina.on('console', (m) => { if (m.type() === 'error') erros.push(`console: ${m.text()}`) })
      try {
        await pagina.goto(`http://localhost:${PORTA}${caso.caminho}`)
        await pagina.waitForFunction(() => globalThis.__telaPronta === true, null, { timeout: 30_000 })
        await pagina.waitForTimeout(800) // as buscas de mentira e as transições
        if (caso.antes) { await caso.antes(pagina); await pagina.waitForTimeout(400) }
        // sem diferença de maiúsculas: os botões do admin são em caixa alta pelo CSS (o innerText vem "SIMULAR")
        const texto = (await pagina.locator('body').innerText()).toLowerCase()
        for (const t of caso.ver) if (!texto.includes(t.toLowerCase())) erros.push(`não apareceu: "${t}"`)
        for (const t of caso.naoVer || []) if (texto.includes(t.toLowerCase())) erros.push(`apareceu (não devia): "${t}"`)
      } catch (e) {
        erros.push(`não abriu: ${e.message.split('\n')[0]}`)
      }
      await pagina.screenshot({ path: join(PRINTS, `${caso.nome}.png`), fullPage: true }).catch(() => {})
      await pagina.close()
      console.log(`${erros.length ? '✗' : '✓'} ${caso.nome}${erros.length ? `\n    ${erros.join('\n    ')}` : ''}`)
      if (erros.length) falhas.push(caso.nome)
    }
  } finally {
    await navegador.close()
    await servidor.close()
  }
  if (falhas.length) {
    console.error(`\n${falhas.length} tela(s) com problema: ${falhas.join(', ')} (os prints estão em telas-prints/)`)
    process.exitCode = 1
  } else {
    console.log(`\n${CASOS.length} telas abriram sem erro. Prints em telas-prints/.`)
  }
}

principal().catch((e) => { console.error(e); process.exitCode = 1 })
