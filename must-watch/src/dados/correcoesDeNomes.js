/*
 * Correções de nomes de pessoas na importação de dublagens (wiki, ficha colada).
 *
 *   'nome como vem errado': 'nome correto',
 *
 * - A comparação ignora acentos, maiúsculas, aspas e pontuação: basta escrever
 *   cada variação uma vez ('Sylvia Salusti' também cobre 'SYLVIA SALUSTI').
 * - Vários nomes errados podem apontar para o mesmo certo (apelidos, erros de digitação).
 * - O nome correto deve ser o usado no app (como está no TMDB ou no cadastro local).
 * - Vale para dubladores e para a ficha (direção, tradução). Para os dubladores, prefira a tela
 *   Admin → Nomes dos dubladores (views/admin/NomesDubladoresView.vue), sem mexer no código:
 *   ela grava em indices/apelidosDublagem e também marca "é outra pessoa". Estas aqui aparecem
 *   lá como "Fixa no código".
 *
 * Mantenha em ordem alfabética pelo nome correto para facilitar a manutenção.
 */
export const CORRECOES_DE_NOMES = {
  // Léo Rabelo
  'Leonardo "Léo" Rabelo': 'Léo Rabelo',

  // Sylvia Salustti
  'Sylvia Salusti': 'Sylvia Salustti',

  // Tatiane Keplmair
  'Tatiane Kelpmair': 'Tatiane Keplmair',
  'Tai Keplmair': 'Tatiane Keplmair',

  // Julio Cesar
  'Júlio Cezar Barreiros': 'Julio Cesar',

  // Luís Manoel
  'Luis Manuel': 'Luís Manuel',
}
