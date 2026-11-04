/*
 * Teste visual de antes e depois: captura as telas principais (celular e computador) e compara,
 * pixel a pixel, duas capturas — para conferir que uma mudança de estilo (mover CSS, trocar
 * classes) não mexeu no que aparece.
 *
 *   npm run telas -- capturar antes      sobe o app (vite, porta 4331) e guarda em .telas/antes
 *   (faz a mudança)
 *   npm run telas -- capturar depois
 *   npm run telas -- comparar antes depois   .telas/relatorio.html: lado a lado, com o que mudou em vermelho
 *
 * As capturas são da mesma máquina e do mesmo dia (o conteúdo do TMDB muda): o que vale é a
 * diferença entre as duas. Para ficar estável: sem animações, com "reduzir movimento" (os
 * carrosséis não passam sozinhos), sem o convite de instalar nem a abertura. Ainda assim, o que
 * carrega em tempos diferentes (notas, avisos) pode aparecer como diferença: confira no relatório.
 *
 * Precisa do Playwright com o Chromium: na primeira vez, `npx playwright install chromium`.
 * A pasta .telas fica fora do git.
 */
/* global Image, OffscreenCanvas, FileReader -- usados dentro do page.evaluate (rodam no Chromium) */
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const RAIZ = fileURLToPath(new URL('..', import.meta.url))
const PASTA = join(RAIZ, '.telas')
const PORTA = 4331
const LARGURAS = [390, 1280]
const LIMIAR = 40 // diferença por canal (0–255) para contar o pixel como mudado

/* as telas: [nome, endereço, com a conta do beta?] — as abertas, que quem chega pelo link vê, e as do beta */
const TELAS = [
  ['vitrine', '/', false],
  ['inicio', '/', true],
  ['ator', '/ator/1234', false],
  ['titulo', '/titulo/filme/862', true],
  ['temporada', '/titulo/serie/1399/temporada/1', true],
  ['estudios', '/estudios', false],
  ['busca', '/busca?q=toy%20story', true],
  ['sobre', '/sobre', false],
]

const ESTAVEL = `*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
.grain, .luz-fundo { display: none !important; }`

async function capturar(nome) {
  if (!nome) throw new Error('Diga o nome da captura: npm run telas -- capturar antes')
  const { chromium } = await import('playwright')
  const { createServer } = await import('vite')
  const destino = join(PASTA, nome)
  mkdirSync(destino, { recursive: true })
  process.env.MW_TELAS = '1' // sem o botão do Vue DevTools nas capturas (vite.config.js)
  const servidor = await createServer({ root: RAIZ, server: { port: PORTA, strictPort: true }, logLevel: 'error' })
  await servidor.listen()
  const navegador = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {})
  try {
    for (const [tela, endereco, comConta] of TELAS) {
      for (const largura of LARGURAS) {
        const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, reducedMotion: 'reduce' })
        await contexto.addInitScript(({ comConta: conta }) => {
          try {
            if (conta) localStorage.setItem('mustwatch:acesso', '1')
            localStorage.setItem('mustwatch:instalar-dispensado', String(Date.now()))
            sessionStorage.setItem('mustwatch:abertura-vista', '1')
          } catch { /* sem armazenamento */ }
        }, { comConta })
        const pagina = await contexto.newPage()
        await pagina.goto(`http://localhost:${PORTA}${endereco}`, { waitUntil: 'networkidle', timeout: 60_000 }).catch(() => {})
        await pagina.addStyleTag({ content: ESTAVEL })
        await pagina.waitForTimeout(1500)
        await pagina.screenshot({ path: join(destino, `${tela}-${largura}.png`) })
        await contexto.close()
        console.log(`  ${tela} (${largura} px)`)
      }
    }
  } finally {
    await navegador.close()
    await servidor.close()
  }
  console.log(`Capturas em .telas/${nome}`)
}

/* a comparação roda no próprio Chromium (canvas): nenhuma dependência a mais */
async function comparar(antes, depois) {
  if (!antes || !depois) throw new Error('Diga as duas capturas: npm run telas -- comparar antes depois')
  const { chromium } = await import('playwright')
  const arquivos = readdirSync(join(PASTA, depois)).filter((f) => f.endsWith('.png') && existsSync(join(PASTA, antes, f))).sort()
  const navegador = await chromium.launch()
  const pagina = await navegador.newPage()
  const linhas = []
  try {
    for (const arquivo of arquivos) {
      const dados = (pasta) => `data:image/png;base64,${readFileSync(join(PASTA, pasta, arquivo)).toString('base64')}`
      const r = await pagina.evaluate(async ({ a, d, limiar }) => {
        const carregar = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src })
        const [ia, id] = await Promise.all([carregar(a), carregar(d)])
        const w = Math.max(ia.width, id.width)
        const h = Math.max(ia.height, id.height)
        const pixels = (img) => { const c = new OffscreenCanvas(w, h); const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, w, h).data }
        const pa = pixels(ia)
        const pd = pixels(id)
        const saida = new OffscreenCanvas(w, h)
        const ctx = saida.getContext('2d')
        ctx.globalAlpha = 0.35
        ctx.drawImage(id, 0, 0)
        ctx.globalAlpha = 1
        const marca = ctx.getImageData(0, 0, w, h)
        let mudados = 0
        for (let p = 0; p < pa.length; p += 4) {
          if (Math.max(Math.abs(pa[p] - pd[p]), Math.abs(pa[p + 1] - pd[p + 1]), Math.abs(pa[p + 2] - pd[p + 2])) > limiar) {
            mudados++
            marca.data[p] = 255; marca.data[p + 1] = 0; marca.data[p + 2] = 0; marca.data[p + 3] = 255
          }
        }
        ctx.putImageData(marca, 0, 0)
        const blob = await saida.convertToBlob({ type: 'image/png' })
        const diferenca = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob) })
        return { pct: (mudados / (w * h)) * 100, diferenca }
      }, { a: dados(antes), d: dados(depois), limiar: LIMIAR })
      linhas.push({ arquivo, ...r, a: dados(antes), d: dados(depois) })
      console.log(`  ${r.pct < 0.01 ? 'igual    ' : `${r.pct.toFixed(2).padStart(6)} %`}  ${arquivo}`)
    }
  } finally {
    await navegador.close()
  }
  const html = `<!doctype html><meta charset="utf-8"><title>Telas: ${antes} × ${depois}</title>
<style>body{margin:0;padding:24px;background:#100f0e;color:#f6efdd;font:14px system-ui}h2{margin:32px 0 8px;font-size:16px}
.tres{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:start}img{width:100%;border:1px solid #333}small{color:#a39b8e}</style>
<h1>${antes} × ${depois}</h1><p><small>Em vermelho, os pixels que mudaram (mais de ${LIMIAR} num canal).</small></p>
${linhas.map((l) => `<h2>${l.arquivo} — ${l.pct < 0.01 ? 'igual' : `${l.pct.toFixed(2)} % mudou`}</h2>
<div class="tres"><div><small>${antes}</small><img src="${l.a}"></div><div><small>${depois}</small><img src="${l.d}"></div><div><small>diferença</small><img src="${l.diferenca}"></div></div>`).join('')}`
  writeFileSync(join(PASTA, 'relatorio.html'), html)
  console.log(`Relatório em .telas/relatorio.html (${linhas.filter((l) => l.pct >= 0.01).length} de ${linhas.length} com diferença)`)
}

const [acao, ...nomes] = process.argv.slice(2)
const acoes = { capturar: () => capturar(nomes[0]), comparar: () => comparar(nomes[0], nomes[1]) }
if (!acoes[acao]) {
  console.log('Uso: npm run telas -- capturar <nome>  |  npm run telas -- comparar <antes> <depois>')
  process.exit(1)
}
acoes[acao]().catch((erro) => { console.error(erro.message); process.exit(1) })
