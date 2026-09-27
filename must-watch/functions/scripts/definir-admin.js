/*
  Define (ou remove) o papel de administrador de uma conta do Must Watch.

  O app só mostra os botões de moderação quando a conta tem a Custom Claim
  `admin: true` no Firebase Authentication. Essa marca só pode ser gravada
  com o Firebase Admin SDK, fora do app — é para isso que serve este script.

  Uso (dentro da pasta functions):
    node scripts/definir-admin.js seu@email.com            -> vira admin
    node scripts/definir-admin.js seu@email.com --remover  -> deixa de ser admin

  Antes, aponte para a chave da conta de serviço (ver instruções na conversa):
    PowerShell:  $env:GOOGLE_APPLICATION_CREDENTIALS="C:\\chaves\\must-watch-admin.json"
*/
const { initializeApp, applicationDefault } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')

const PROJETO = 'filmtoday-1276'

async function main() {
  const email = process.argv[2]
  const remover = process.argv.includes('--remover')
  if (!email || !email.includes('@')) {
    console.error('Informe o e-mail da conta Google: node scripts/definir-admin.js seu@email.com')
    process.exit(1)
  }
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.error('Defina GOOGLE_APPLICATION_CREDENTIALS com o caminho da chave da conta de serviço.')
    process.exit(1)
  }

  initializeApp({ credential: applicationDefault(), projectId: PROJETO })
  const auth = getAuth()

  let usuario
  try {
    usuario = await auth.getUserByEmail(email)
  } catch (erro) {
    if (erro?.code === 'auth/user-not-found') {
      console.error(`Nenhuma conta com o e-mail ${email}. Entre no app com essa conta Google pelo menos uma vez.`)
    } else {
      console.error('Não deu para acessar o Firebase. Confira o caminho da chave da conta de serviço.')
      console.error(erro?.message || erro)
    }
    process.exit(1)
  }

  // Mantém outras claims que a conta já tenha; só mexe na `admin`
  const claims = { ...(usuario.customClaims || {}) }
  if (remover) delete claims.admin
  else claims.admin = true
  await auth.setCustomUserClaims(usuario.uid, claims)

  const conferido = await auth.getUser(usuario.uid)
  console.log(`Conta: ${conferido.email} (uid ${conferido.uid})`)
  console.log(`Claims agora: ${JSON.stringify(conferido.customClaims || {})}`)
  console.log(
    remover
      ? 'Papel de administrador removido.'
      : 'Pronto! Feche e abra o app (ou recarregue a página) para os botões de moderação aparecerem.',
  )
}

main().catch((erro) => {
  console.error('Falhou:', erro.message)
  process.exit(1)
})
