/*
 * Mede as LIGAÇÕES da dublagem (24/12/2026): em cada dublagens/{obra} salva, quantos papéis ficaram ligados ao elenco
 * do TMDB e quantos ficaram pela metade — e por quê. Para escolher a próxima fonte (Wikidata, AniList…) pelo furo maior.
 *   ligado         ator do elenco do TMDB (o personagem vem da ficha ou do elenco)
 *   fora do elenco ator do TMDB achado pelo nome, mas fora do elenco desta obra
 *   ator local     o ator só existe no app ("mw-…"): a fonte trouxe o nome, o TMDB não tem → sem foto/ligação
 *     · sem personagem: e nem o personagem
 *   só personagem  a voz e o personagem, sem ator nenhum
 *   vozes adicionais  a voz sem ator e sem personagem
 * NADA é gravado. Custo: 1 leitura a cada mil (a contagem) + 1 por obra da amostra (--amostra, padrão 3000).
 *   node scripts/medirLigacoes.cjs [--amostra 3000] [--de serie:]   (--de: começa por essa chave; sem ela, pelos filmes)
 * Workflow: .github/workflows/medir-ligacoes.yml. As obras com mais papéis pela metade no artefato ligacoes.json.
 */
const path = require('node:path')
const fs = require('node:fs')

function classificar(atorId, ator) {
  if (ator?.soPersonagem || String(atorId).startsWith('mw-personagem-')) return 'soPersonagem'
  if (ator?.local || String(atorId).startsWith('mw-')) return ator?.personagem ? 'atorLocal' : 'atorLocalSemPersonagem'
  if (ator?.foraDoElenco) return 'foraDoElenco'
  return 'ligado'
}

async function principal() {
  const doFunctions = require('node:module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'))
  const { initializeApp, applicationDefault } = doFunctions('firebase-admin/app')
  const { getFirestore, FieldPath } = doFunctions('firebase-admin/firestore')
  const i = process.argv.indexOf('--amostra')
  const amostra = Math.min(20000, Math.max(1, Number(i >= 0 ? process.argv[i + 1] : 3000) || 3000))
  const k = process.argv.indexOf('--de')
  const de = k >= 0 ? String(process.argv[k + 1] || '') : '' // 'serie:' = começa pelas séries
  initializeApp({ credential: applicationDefault() })
  const db = getFirestore()

  const total = (await db.collection('dublagens').count().get()).data().count
  const docs = (await (de ? db.collection('dublagens').orderBy(FieldPath.documentId()).startAt(de) : db.collection('dublagens')).select('atores', 'vozesAdicionais').limit(amostra).get()).docs
  const soma = { ligado: 0, foraDoElenco: 0, atorLocal: 0, atorLocalSemPersonagem: 0, soPersonagem: 0, vozesAdicionais: 0 }
  const porTipo = {}
  const obras = []
  for (const d of docs) {
    const tipo = d.id.split(':')[0]
    const t = (porTipo[tipo] ||= { obras: 0, ligado: 0, metade: 0 })
    t.obras++
    const conta = { ligado: 0, metade: 0, vozesAdicionais: 0 }
    for (const [id, ator] of Object.entries(d.get('atores') || {})) {
      if (!ator?.lista?.length) continue
      const c = classificar(id, ator)
      soma[c]++
      if (c === 'ligado') { conta.ligado++; t.ligado++ } else { conta.metade++; t.metade++ }
    }
    const va = d.get('vozesAdicionais')
    conta.vozesAdicionais = Array.isArray(va) ? va.length : Object.keys(va || {}).length
    soma.vozesAdicionais += conta.vozesAdicionais
    if (conta.metade) obras.push({ obra: d.id, ...conta })
  }
  const papeis = soma.ligado + soma.foraDoElenco + soma.atorLocal + soma.atorLocalSemPersonagem + soma.soPersonagem
  const pc = (n, de = papeis) => `${de ? Math.round((n / de) * 1000) / 10 : 0}%`
  const linhas = [
    `## Ligações da dublagem — ${docs.length} de ${total} obras`,
    '',
    `**${papeis} papéis** com voz (fora ${soma.vozesAdicionais} vozes adicionais, sem ator nem personagem)`,
    '',
    '| Como ficou | Papéis | % |', '|---|---:|---:|',
    `| Ligado ao elenco do TMDB | ${soma.ligado} | ${pc(soma.ligado)} |`,
    `| Ator do TMDB fora do elenco da obra | ${soma.foraDoElenco} | ${pc(soma.foraDoElenco)} |`,
    `| Ator só do app (o TMDB não tem), com personagem | ${soma.atorLocal} | ${pc(soma.atorLocal)} |`,
    `| Ator só do app, sem personagem | ${soma.atorLocalSemPersonagem} | ${pc(soma.atorLocalSemPersonagem)} |`,
    `| Só o personagem (sem ator) | ${soma.soPersonagem} | ${pc(soma.soPersonagem)} |`,
    '',
    '| Tipo | Obras | Ligados | Pela metade |', '|---|---:|---:|---:|',
    ...Object.entries(porTipo).map(([tipo, t]) => `| ${tipo} | ${t.obras} | ${t.ligado} | ${t.metade} (${pc(t.metade, t.ligado + t.metade)}) |`),
    '',
    `**Obras com papel pela metade:** ${obras.length} (${pc(obras.length, docs.length)} da amostra). As 15 com mais:`,
    ...obras.sort((a, b) => b.metade - a.metade).slice(0, 15).map((o) => `- ${o.obra}: ${o.metade} pela metade, ${o.ligado} ligados`),
  ]
  console.log(linhas.join('\n'))
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${linhas.join('\n')}\n`)
  fs.writeFileSync('ligacoes.json', JSON.stringify({ total, amostra: docs.length, soma, porTipo, obras }, null, 1))
}

principal().catch((erro) => { console.error(erro); process.exit(1) })
