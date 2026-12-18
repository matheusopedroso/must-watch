# Ano da dublagem no índice do dublador — design

## Por quê
O "Mais recente" da ficha do dublador usa o ano de LANÇAMENTO do título. Quem fez a redublagem de 2020 de
um filme de 1984 aparece com 1984. O ano da versão existe só em `dublagens/{obra}.ficha.versoes[].ano`;
ler cada obra na página do dublador custaria muitas leituras. Decisão do usuário: o caminho mais correto
(guardar o ano da dublagem no índice do dublador), em duas etapas.

## Etapas
1. **Daqui para frente (este trabalho):** campo opcional `anoDublagem` em `dubladores/{id}.obras[chave|ator]`,
   gravado por `montarGravacoesDublagem` (o mesmo código no app, editores, pendências e lote do DubLanet).
2. **Migração do que já existe:** primeiro medir (obras com mais de uma versão → pares dublador×obra com
   ano maior que o lançamento), dizer o custo, testar em UM documento, conferir os gatilhos; só então o resto.

## Regra (utils/versoesDublagem.js → anoDaDublagem)
- As versões em que o dublador está (`d.versoes`, ids) → o 1º ano de 4 dígitos de cada `ano` ("2005–2010" → 2005).
- Vale o MAIOR desses anos, e só quando é maior que o ano de lançamento da obra (senão não grava: o índice
  continua enxuto e a leitura cai no `ano`). Sem versões marcadas ou sem ano: nada.
- Pelo ANO, não pela posição: conferido em documentos reais (18/12/2026, `simularVersoesDublanet --ano`), a ficha
  nem sempre põe a original primeiro (Procurando Nemo: v1 Double Sound 2012, v2 Delart sem ano). Efeito: a dublagem
  original feita depois do lançamento também ganha o ano dela (que é, de fato, o ano da dublagem).
- Achado da mesma conferência: a maioria das versões gravadas NÃO tem ano (Harry & Sally: 3 versões, nenhuma com
  ano). O ganho depende de a ficha trazer o ano; a migração só vale se a medição mostrar pares suficientes.
- As versões vêm da ficha importada E da gravada, juntas por id (a importação de um tópico de versão manda só
  a versão nova; o dublador pode estar também numa antiga).

## Quem lê/reage (regra de 23/11/2026)
- `utils/indiceCompacto.js`: campo em `CAMPOS_OPCIONAIS`/`PADROES` (vazio não grava; a compactação de domingo
  apaga vazio; a leitura devolve `null`).
- `functions/vinculos.js` (gatilho `espelharVinculos`): compara a entrada expandida, mas `vinculoDe` e o resumo do
  estúdio não usam o campo → `mesmoVinculo` → nenhuma gravação a mais em `estudiosObras`. Teste confere.
- Página do dublador: `useDublagemDaPessoa` leva o maior `anoDublagem` da obra; `tituloMaisRecente` usa
  `anoDublagem || ano`; a ficha mostra "Título (dublagem de 2020)" quando o ano é o da dublagem.

## Fora do escopo
Mostrar "Redublagem 2020" nos cards; a migração (etapa 2, depois da medição).
