/*
 * Sobe o emulador do Firebase (login, Firestore, Cloud Functions e Storage) com os dados da última
 * vez: tudo o que você criar fica salvo em .emulador/ ao fechar (Ctrl+C) e volta na próxima.
 * Na primeira vez a pasta ainda não existe, e o emulador começa vazio. Ver EMULADOR.md.
 *   npm run emulador
 */
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'

const PASTA = '.emulador'
const args = ['emulators:start', '--only', 'auth,firestore,functions,storage', '--export-on-exit', PASTA]
if (existsSync(`${PASTA}/firebase-export-metadata.json`)) args.push('--import', PASTA)

// shell: true para achar o "firebase" no PATH também no Windows (firebase.cmd)
spawn('firebase', args, { stdio: 'inherit', shell: true }).on('exit', (codigo) => process.exit(codigo ?? 0))
