/*
  Faz à mão a rotina que a função reconstruirEstudiosSemanal roda todo domingo (functions/rotina.js),
  com UMA leitura de dubladores/ e uma de dublagens/:
    1. limpa vínculos soltos no índice reverso (dubladores/{id}.obras sem par em dublagens/)
      , refaz as entradas que faltam ou apontam para o ator errado
       e acerta o estúdio de cada versão (quem dubla em duas dublagens fica nos dois estúdios)
    2. refaz o resumo de todos os estúdios (estudiosObras/{slug} + partes)
    3. gera o índice da Busca (indices/dubladoresBusca) e a cobertura (indices/cobertura)
    4. registra os tamanhos e o resultado da limpeza (indices/saude, visto em Admin → Auditoria)
    5. escolhe os dubladores da semana da faixa "Com a voz de…" da Início (indices/dublagemDestaques)
    6. quem dublou cada obra (indices/vozesDasObras) e 7. quem dirigiu e traduziu (indices/creditosFicha)
  Rode quando quiser ver tudo atualizado na hora (ex.: depois de uma importação grande).
  Sem --gravar, só mostra o que faria. Em ambos os casos salva a lista completa dos vínculos soltos
  num CSV ao lado do script (vinculos-soltos-AAAA-MM-DD.csv): serve de cópia do que foi apagado.

  Uso (dentro da pasta functions), com a mesma chave do definir-admin.js:
    PowerShell:  $env:GOOGLE_APPLICATION_CREDENTIALS="C:\\chaves\\must-watch-admin.json"
    node scripts/reconstruir-estudios.js            (só mostra, não grava)
    node scripts/reconstruir-estudios.js --gravar
*/
const fs = require('fs')
const path = require('path')
const { initializeApp, applicationDefault } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')

const PROJETO = 'filmtoday-1276'
const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`

async function main() {
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.error('Defina GOOGLE_APPLICATION_CREDENTIALS com o caminho da chave da conta de serviço.')
    process.exit(1)
  }
  const gravar = process.argv.includes('--gravar')
  initializeApp({ credential: applicationDefault(), projectId: PROJETO })
  const db = getFirestore()
  const { executarRotina } = require('../rotina.js')

  const { estudios: r, limpeza, versoes, cobertura, busca, destaques, vozes, creditosFicha, leituras, orfaos, revisar } = await executarRotina(db, { gravar })

  // lista completa num CSV (abre no Excel): o que seria/foi apagado e o que ficou para revisar
  if (orfaos.length || revisar.length) {
    const celula = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const linhas = [['situacao', 'dublador', 'dubladorId', 'titulo', 'chave', 'ator', 'personagem', 'origem'].join(';')]
    for (const [situacao, lista] of [[gravar ? 'apagado' : 'seria apagado', orfaos], ['revisar', revisar]]) {
      for (const o of lista) linhas.push([situacao, o.dublador, o.dubladorId, o.titulo, o.chave, o.atorNome, o.personagem, o.origem].map(celula).join(';'))
    }
    const arquivo = path.join(__dirname, `vinculos-soltos-${new Date().toISOString().slice(0, 10)}.csv`)
    fs.writeFileSync(arquivo, '\ufeff' + linhas.join('\r\n'), 'utf8')
    console.log(`Lista completa salva em ${arquivo}`)
  }

  console.log(`${leituras} leituras (dubladores + dublagens)`)
  console.log(`Faixa "Com a voz de…" da Início: ${destaques.dubladores} dubladores nesta semana${gravar ? ' (gravado)' : ''}`)
  console.log(`Vozes das obras (Retrospectiva): ${vozes.obras} obras, ${vozes.dubladores} dubladores, ${Math.round(vozes.bytes / 1024)} KB em ${vozes.partes} parte(s)${gravar ? ' (gravado)' : ''}`)
  console.log(`Direção e tradução (página da pessoa): ${creditosFicha.pessoas} pessoas, ${Math.round(creditosFicha.bytes / 1024)} KB em ${creditosFicha.partes} parte(s)${gravar ? ' (gravado)' : ''}`)
  console.log(`Vínculos soltos (dublador não está mais no título): ${limpeza.orfaos} (limite de segurança: ${limpeza.limite})`)
  for (const e of limpeza.exemplos) console.log(`  ex.: ${e}`)
  console.log(`Para revisar (dublador está no título, mas com outro ator; o reparo abaixo acerta): ${limpeza.revisar}`)
  for (const e of limpeza.exemplosRevisar) console.log(`  ex.: ${e}`)
  console.log(`Estúdio de cada versão: ${versoes.corrigidas} entradas ${gravar ? 'corrigidas' : 'a corrigir'}${versoes.falhas ? ` (${versoes.falhas} falhas)` : ''}`)
  for (const e of versoes.exemplosCorrigidas) console.log(`  ex.: ${e}`)
  console.log(`Obras com 2+ dublagens na ficha: ${versoes.obras} (${versoes.dubladores} dubladores, ${versoes.semVersao} ainda sem versão marcada)`)
  for (const e of versoes.exemplos) console.log(`  ex.: ${e}`)
  console.log(`  fila do "Completar versões pela wiki" (Admin → Dublagens): ${versoes.fila} obras${versoes.semPagina ? ` (+${versoes.semPagina} sem página da wiki ligada)` : ''}${gravar ? ' (gravada)' : ''}`)
  console.log(`Faltando no índice (está no título, mas não na página do dublador): ${limpeza.faltando}`)
  for (const e of limpeza.exemplosFaltando || []) console.log(`  ex.: ${e}`)
  const rp = limpeza.reparo
  console.log(`Reparo do índice: ${rp.criadas} entradas ${gravar ? 'criadas' : 'a criar'}, ${rp.apagadas} com ator trocado ${gravar ? 'apagadas' : 'a apagar'}${rp.semDados ? ` (${rp.semDados} sem dados: salvar o título de novo no app corrige)` : ''}${rp.falhas ? ` — ${rp.falhas} falhas` : ''}`)
  for (const e of rp.exemplos) console.log(`  ex.: ${e}`)
  if (rp.pulado) console.warn('ATENÇÃO: o reparo passa do limite de segurança e NÃO foi feito. Me mande estes números.')
  if (limpeza.pulada) console.warn('ATENÇÃO: acima do limite de segurança, a limpeza NÃO foi feita. Me mande estes números antes de seguir.')

  const partes = r.estudios.reduce((n, e) => n + e.partes, 0)
  console.log(`${r.estudios.length} estúdios em ${partes} partes (${r.apagados} sobras de resumo para apagar)`)
  console.log('Maiores estúdios:')
  for (const e of r.estudios.slice(0, 5)) {
    console.log(`  ${e.slug}: ${kb(e.bytes)}, ${e.vinculos} vínculos → ${e.partes} ${e.partes === 1 ? 'parte' : 'partes'} (maior: ${kb(e.maiorParte)})`)
  }
  // estúdio com 1 ou 2 vínculos costuma ser nome sujo ou grafia diferente de um que já existe: vale bater o olho
  // com o nome como ficou gravado, para saber de onde veio
  const pequenos = r.estudios.filter((e) => e.vinculos <= 2).map((e) => `${e.slug} ("${e.nome}")`)
  if (pequenos.length) console.log(`Estúdios com até 2 vínculos (${pequenos.length}): ${pequenos.slice(0, 30).join(', ')}${pequenos.length > 30 ? '…' : ''}`)
  console.log('Maiores documentos de dublador (limite 1 MB):')
  for (const d of r.dubladoresMaiores.slice(0, 5)) console.log(`  ${d.nome || d.id}: ${kb(d.bytes)}, ${d.obras} vínculos`)
  console.log(`Cobertura: ${cobertura.obras} obras, ${cobertura.vinculos} vínculos.`)

  if (!gravar) {
    console.log('Simulação: nada gravado. Use --gravar para limpar e gravar.')
    return
  }
  console.log(`Índice da Busca: ${busca.busca} dubladores, ${kb(busca.buscaBytes)}.`)
  console.log(`Pronto: ${limpeza.removidos} vínculos soltos removidos, ${r.estudios.length} estúdios gravados${r.falhas ? `, ${r.falhas} falhas` : ''}.`)
}

main().catch((erro) => {
  console.error(erro)
  process.exit(1)
})
