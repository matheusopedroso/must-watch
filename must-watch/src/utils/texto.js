/*
 * Texto para comparar e para virar endereço: tirar acento, caixa e pontuação. Antes cada arquivo
 * tinha a sua cópia (eram mais de 40 do `normalize('NFD')…`); agora é daqui.
 *
 *   tirarAcentos('Ação!')          'Acao!'          só os acentos (caixa e pontuação ficam)
 *   semAcentoMinusculo('Ação!')    'acao!'          + minúsculas
 *   paraComparar(' Ação & Cia. ')  'acao cia'       + só letras e números, separados por um espaço
 *   paraSlug('Ação & Cia.')        'acao-cia'       + separados por hífen, para endereço/id
 *   soLetrasENumeros('Ação & Cia') 'acaocia'        + tudo junto
 *
 * As Cloud Functions têm as cópias delas (functions/*.js não importam o src): quem muda uma regra
 * aqui confere lá. As regras que vão para o servidor (utils/paraServidor.js → functions/gerado) já
 * levam esta junto. Quem está na cadeia do vite.config.js (paginaServidor.js) importa daqui pelo
 * caminho relativo ('./texto.js'): ali o atalho @/ não existe (tests/texto.test.mjs confere). A da busca por frase (utils/jargao.js → semAcentos) é outra: guarda os espaços
 * e usa as regras do pt-BR para a caixa. Testes em tests/texto.test.mjs.
 */
const DIACRITICOS = /[̀-ͯ]/g

export const tirarAcentos = (texto) => String(texto || '').normalize('NFD').replace(DIACRITICOS, '')
export const semAcentoMinusculo = (texto) => tirarAcentos(texto).toLowerCase()
export const paraComparar = (texto) => semAcentoMinusculo(texto).replace(/[^a-z0-9]+/g, ' ').trim()
export const paraSlug = (texto) => semAcentoMinusculo(texto).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
export const soLetrasENumeros = (texto) => semAcentoMinusculo(texto).replace(/[^a-z0-9]/g, '')
