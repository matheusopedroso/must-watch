# Must Watch — regras do projeto

App Vue 3 + Pinia + Firebase (Firestore, Auth, Storage, Functions, Hosting). Antes de mexer, siga
estas regras: elas vêm de problemas que já aconteceram.

## Fotos de pessoa (dublador, ator): sempre a foto, nunca só o nome

- Toda `<FotoPessoa>` passa `pessoa-id` (normalmente `idDaPessoa(d)`, de `utils/pessoaLocal.js`).
  Sem o id, a foto do **cadastro** (`pessoas/{id}`: a enviada pelo admin ou a copiada da wiki — a
  única de quem não tem foto no TMDB) não aparece e a tela mostra só as iniciais.
- Imagem que não é de um cadastro de pessoa (rosto de personagem, espaço vazio) declara
  `sem-cadastro`.
- `tests/fotos-de-pessoa.test.mjs` barra quem esquecer.
- Foto de voz fora da `<FotoPessoa>` (canvas da Divulgação, `<img>` próprio, mosaicos): use
  `services/fotosDasVozes.js` (`comFotosFinais`, `fotoFinalDaVoz`) ou `pessoas.carregarVarios(ids)`
  e depois `pessoas.fotoFinal(id, fotoTmdb)`.
- Imagem em canvas: sempre por `carregarImagem` (`services/cartaoImagem.js`). Ele já aceita o caminho
  curto do TMDB (`/abc.jpg`, como os índices guardam pôster e foto) e passa pela ponte `/img`
  (TMDB, wiki e Storage não mandam CORS). Nada de `new Image()` com o endereço cru.

## Estilo

- Espaçamentos em múltiplos de 8px (4px só em caso extremo).
- Use as classes utilitárias de `src/assets/tokens.scss` (`d-flex`, `d-grid`, `gap-*`, `p-*`, `m-*`,
  `radius-*`, `justify-*`, `align-*`, `txt-color-muted`…) antes de escrever CSS. `radius-full` é 50%
  (para círculos); barra/pílula usa `border-radius` próprio.
- Tamanho de texto pela escala (`tokens/font.scss`): `txt-size-sx` (12 px), `txt-size-smaller` (14),
  `txt-size-default` (16), `txt-size-sm` (18), `txt-size-md` (24), `txt-size-lg` (30). No `<style>`, só valores da
  escala: nada de 11 ou 13 px (há teste). O menor texto é `--texto-min` (12 px).
- Aviso dentro da tela (atenção, erro, informação, sucesso): `<CaixaAviso tipo="atencao" titulo="…">texto</CaixaAviso>`
  (`components/CaixaAviso.vue`), não um `<p>` solto. O que some sozinho é o toast (`ui.avisar`). As cores
  dos avisos são fixas (`--alerta-*-rgb` em `base/_variaveis.scss`): atenção âmbar, erro vermelho, sucesso
  verde, info azul — nunca a cor do tema (`--gold`), que muda em Aparência.
- "Nada aqui" (lista vazia, busca sem resultado, "Nada pendente ✓"): `<EstadoVazio>` — de página inteira, ou
  `compacto` dentro de modal, aba ou lista.
- Carregando sem nada para mostrar ainda: `<Carregando texto="Buscando…" />` (`em-linha` dentro de uma linha
  ou embaixo de um campo). Lista que vai ganhar cartões usa o esqueleto; botão ocupado, `aria-busy`.
- Rodapé de modal: `.rodape-modal` (`assets/components/_modal.scss`); tamanho do modal: `tamanho` do ModalBase (p, m, g, gg).
- Números e datas pelos formatadores do app (`utils/numeros.js`, `utils/datas.js`), não
  `toLocaleString` direto (há teste que barra).

## Firestore

- Poucas leituras e gravações: índices em um documento, cache do dia no aparelho (`cacheDiario`),
  ler só ao abrir a tela que precisa. Consultas ao TMDB podem ser feitas quando precisar.
- Regras em `firestore.rules`: `indices/{doc}` só abre para todos os da lista; os demais, só com acesso.
- Índice aberto (a lista acima) se lê por `lerIndiceAberto` (`services/firebase/indicesAbertos.js`): primeiro a
  cópia de 1 hora da borda (Cloudflare Worker → `/dados/*`, `src/utils/dadosPublicos.js`), depois o Firestore.
  Mudou a lista nas regras, muda em `dadosPublicos.js` (há teste que confere). O admin lê sempre direto do banco.
- Documento de página aberta (`dublagens/{obra}`, `dubladores/{id}`, `atoresDublados/{id}`, `pessoas/{id}`,
  `estudiosObras/{slug}/partes`) se lê por `lerDocumentoAberto` / `lerPartesDoEstudioPelaBorda` (borda `/dados/doc/*`,
  `/dados/estudio/*`, cópia de 1 h; a borda repassa a REST e o app converte). Só o admin grava essas coleções.
- A coleção `vinculos/` não é mais gravada (26/11/2026): o gatilho `espelharVinculos` só mantém o resumo dos
  estúdios (`estudiosObras`), e só quando o que aparece nele muda. Não volte a ler `vinculos/` (está desatualizada).
- Tela do admin não lê coleção inteira (`dubladores/`, `pessoas/`) para listar: use o índice da Busca
  (`stores/dubladores`) e leia documentos só dos que aparecem na tela.

## Limite do dia (franquia grátis)

- Toda gravação do admin passa por `services/portaoDeGravacao.js` (ligado em `stores/conta.js`, no ponto único
  `contadorFirestore.envolverComContagem`): perto do limite, pergunta antes. Ação nova não precisa conferir nada.
- Ferramenta em lote cuida do próprio limite: use `useFranquiaDoDia().esperarFranquia` a cada item (ela marca
  `marcarAutomacao`, e as gravações do lote passam sem pergunta). Sem isso, a pergunta aparece no meio da rodada.

## Mudar o formato de um dado ou gravar em massa (lição de 23/11/2026)

A compactação do índice do dublador foi testada só na leitura; o gatilho `espelharVinculos`, que
compara o antes e o depois, leu a entrada nova sem expandir e apagou ~130 mil vínculos.
- Antes de mudar como um documento é gravado: liste TODOS que leem e reagem a ele (app, funções,
  **gatilhos onDocumentWritten**, rotina, scripts) e teste cada um com o dado novo, de preferência
  um documento real (o antes e o depois).
- Gravação em massa (rotina, migração, lote): primeiro em UM documento, conferir os registros dos
  gatilhos (workflow Diagnóstico) e só então o resto. Dizer antes quantas leituras/gravações/exclusões
  vai custar.
- Leitura de página/ficha e casamento com o elenco: `utils/lerECasar.js` (o mesmo código no app e nos
  testes). O corpus `tests/corpus/` (31 páginas reais: wiki, AniList, ficha, com o elenco do TMDB guardado)
  tem que dar o resultado esperado. Mudou de propósito: `node --import ./tests/registrar.mjs
  scripts/corpusImportacao.mjs --atualizar` e conferir o diff de `tests/corpus/esperado/` antes do commit.
- Importação em lote: o "Simular" (composables/simularImportacaoLote.js) passa as próximas páginas pela
  importação de verdade sem gravar (stores só de leitura) e diz quanto o lote gastaria. Método novo da
  dublagem usado pela importação em lote entra na versão só leitura (há teste que barra).

## Antes de entregar

- `npm run lint`, `TZ=America/Sao_Paulo npm test`, `npm run build` (e `npm run build:funcoes` se mexer
  em `functions/` ou em `src/utils/paraServidor.js`).
- Depois do push, esperar a verificação do GitHub (`ci.yml`, ~3 min) passar antes de dizer que está pronto. Ela
  também falha se `functions/gerado/` não estiver em dia (esqueceu o `build:funcoes`).
- Minutos do Actions: desde 12/2026 o repositório é público (AGPL) e o Actions não gasta franquia. Mesmo
  assim, push seguido cancela a verificação anterior e não faz build (o build é na publicação).
- Push no main não publica: a publicação é a rotina diária (04:07, 05:37, 07:17 de Brasília) ou o
  disparo manual do workflow `ci.yml` (com `functions=true` quando as funções mudaram).
