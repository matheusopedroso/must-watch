/*
 * O que o servidor usa do app, para o editor gravar EXATAMENTE como o admin grava.
 * Vira functions/gerado/dublagem.cjs com `npm run build:funcoes` (vite.funcoes.config.js), que o
 * `npm run deploy:functions` já roda antes de subir. Quem lê: functions/editores.js.
 * tests/editores-servidor.test.mjs confere que o arquivo gerado está em dia com este código.
 */
export { montarGravacoesDublagem, idValidoDublagem } from './gravacoesDublagem'
export { normalizarFicha } from './fichaDublagem'
export { idLocalDe } from './pessoaLocal'
export { limparNomeEstudio, slugEstudio } from './nomeEstudio'
export { idDoVideoYoutube } from './youtube'
export { compactarIndiceDublador, entradaParaGravar } from './indiceCompacto'
export { montarIndiceBusca, dividirIndiceBusca, idParteBusca } from './indiceBusca'
export { pessoasDaFicha } from './pessoasDaFicha'
export { creditosDaObra, aplicarFichaNoIndice, idParteCreditos, MAXIMO_PARTE_CREDITOS } from './creditosFichaIndice'
