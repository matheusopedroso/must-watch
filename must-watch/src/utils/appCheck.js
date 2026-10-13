/*
 * Quando o App Check não consegue o token (services/firebase/base.js), o que dizer.
 * Os códigos são os do SDK (firebase/app-check). Testes em tests/app-check.test.mjs.
 *
 *   'depuracao' só no `npm run dev`: o token de depuração não está no .env.local ou não foi
 *               cadastrado no console — todo acesso conta como "sem verificação" nas métricas
 *   'bloqueio'  o reCAPTCHA não carregou ou a verificação foi recusada (bloqueador de anúncios,
 *               modo estrito do navegador). Com o App Check obrigatório, os dados não chegam
 *   null        sem internet (a faixa de conexão já avisa) ou erro desconhecido
 */
export function motivoDaFalhaAppCheck(erro, { dev = false } = {}) {
  const codigo = String(erro?.code || '')
  if (!codigo.startsWith('appCheck/') || codigo === 'appCheck/fetch-network-error') return null
  if (dev && /fetch-status-error|throttled/.test(codigo)) return 'depuracao'
  return 'bloqueio'
}

export const TEXTOS_APP_CHECK = {
  depuracao: 'App Check: o token de depuração não está cadastrado. Ponha o VITE_APPCHECK_DEBUG_TOKEN no .env.local e cadastre em App Check → Apps → Gerenciar tokens de depuração.',
  bloqueio: 'A verificação de segurança do app não carregou. Se você usa bloqueador de anúncios ou o modo estrito do navegador, libere este site para os dados aparecerem.',
}

/*
 * Mostrar a faixa? No dev, sempre (é o aviso para cadastrar o token). Em produção, só com o
 * App Check obrigatório (VITE_APPCHECK_OBRIGATORIO=true): antes disso o app funciona mesmo
 * sem o token, e a faixa só assustaria.
 */
export const deveAvisarAppCheck = (motivo, { dev = false, obrigatorio = false } = {}) =>
  Boolean(motivo) && (motivo === 'depuracao' ? dev : obrigatorio || dev)
