# Porta da dublagem (`/dublagem`) — desenho

Data: 02/01/2027 · Pedido do usuário (Matheus), aprovado na conversa.

## Intenção

Uma porta de entrada própria para a dublagem, separada do resto do app, pública e boa para o
Google. Vai na linha da meta "maior plataforma de dublagem do Brasil": quem chega por uma busca
sobre dublagem cai numa vitrine da dublagem, não na home de filmes.
A referência de estrutura é a imagem do Oncêvai: título grande no centro, busca em pílula, chips,
carrossel de cartões largos e listas de cartões.

## Objetivos

- Rota pública `/dublagem`, sem login, com aparência de vitrine.
- Três listas, pedidas pelo usuário:
  1. **Últimas que entraram na aplicação**: as obras que acabaram de ganhar dublagem no Must Watch.
  2. **Filmes lançamentos (com dublagem)**: os filmes em cartaz no Brasil que têm voz cadastrada.
  3. **Dubladores populares (com mais dublagem)**: os dubladores com mais obras.
- Busca no topo e chips para as páginas da dublagem que já existem.

## Não objetivos

- Domínio ou subdomínio próprio (é uma rota do mesmo app).
- Editar ou sugerir dublagem a partir dessa página.
- Mudar a Busca do app (ela continua pedindo login).

## Antiobjetivos (seria um fracasso mesmo funcionando)

- Custar leitura do Firestore por visitante. A página é pública e os robôs varrem tudo. Lição de
  14/12/2026: ~24 mil leituras por dia vindas de robôs.
- Um gatilho novo (`onDocumentWritten`) para saber o que entrou. Gatilho foi o que pesou na conta
  de dezembro (R$ 33,73, `espelharVinculos`).
- Duplicar a mesma lista em duas seções.

## Restrições

- Teto de custo: R$ 40/mês. A cota diária é a franquia grátis do Firestore.
- Visitante sem conta lê só os índices abertos (`firestore.rules` → `indices/{id}`), pela borda
  (`lerIndiceAberto`). Índice novo aberto entra nas regras E em `src/utils/dadosPublicos.js` (há teste).
- Estilo do projeto (CLAUDE.md): classes utilitárias, espaçamentos múltiplos de 8px, escala de texto,
  `<EstadoVazio>`, `<Carregando>`, esqueleto para listas de cartões, `FotoPessoa` com `pessoa-id`.
- TMDB pode ser consultado quando precisar (título, pôster, fundo), com `cacheDiario`.

## Caminhos considerados para "Últimas que entraram"

Hoje nada guarda *quando* uma obra ganhou dublagem: `indices/obrasDubladas` só diz quais têm, e é
montado uma vez por semana (rotina de domingo, `functions/vozes.js`).

- **A. Anotar na importação (escolhido).** Cada obra que recebe a primeira voz entra num índice
  pequeno `indices/ultimasDublagens` com as últimas 40. Atualiza na hora. Custo: 1 gravação por
  rodada do lote (não por obra) e 1 por importação do admin ou aprovação de sugestão. Mexe nos
  lugares que criam dublagem.
- **B. Comparar no domingo.** A rotina compara `obrasDubladas` com a da semana anterior. Custo zero,
  sem mexer na importação, mas a lista só muda no domingo e a semana inteira teria a mesma data.
  Recusado: "últimas" que só mudam no domingo não parecem últimas.
- **C. Gatilho na criação de `dublagens/{obra}`.** Recusado pelo antiobjetivo do custo.

O usuário escolheu o caminho A.

## A página (o que o visitante vê)

```
┌───────────────────────────────────────────────────────────┐
│        A dublagem brasileira, em um só lugar.             │
│   Dubladores, estúdios e o que acabou de ganhar voz.      │
│   [ 🔍 Dublador ou estúdio…                          ]    │
│   (Dubladores) (Estúdios) (Redublagens)                   │
├───────────────────────────────────────────────────────────┤
│ Filmes lançamentos (com dublagem)                          │
│ [fundo largo][fundo largo][fundo largo]…  ← carrossel      │
├───────────────────────────────────────────────────────────┤
│ Últimas que entraram                          [Ver mais →] │
│ [pôster][pôster][pôster][pôster]…                          │
├───────────────────────────────────────────────────────────┤
│ Dubladores populares                           [Ver todos →]│
│ (foto)(foto)(foto)(foto)… nome · N obras                   │
└───────────────────────────────────────────────────────────┘
```

- **Topo:** título, frase curta, busca e chips.
  - A busca procura dubladores e estúdios nos índices abertos (`dubladoresBusca`, `estudios`),
    sem login, com sugestões embaixo do campo, e leva para a página da pessoa ou do estúdio.
  - Chips: Dubladores (`/dubladores`), Estúdios (`/estudios`), Redublagens (`/redublagens`).
- **Filmes lançamentos (com dublagem):** o carrossel de cartões largos da referência.
  - Fonte: os filmes em cartaz no Brasil (`services/tmdb/lancamentos.js`, já em cache diário)
    filtrados pelas obras com voz (`obrasDubladas` mais as de `ultimasDublagens`). Assim um filme
    dublado na segunda já aparece, sem esperar o domingo.
  - Cartão: imagem de fundo do TMDB, título e selo "Dublado"; leva ao título.
  - Só filmes, como o usuário pediu. Sem nenhum filme, a seção some.
- **Últimas que entraram:** cartões de pôster, do mais novo para o mais antigo.
  - Fonte: `indices/ultimasDublagens`; título e pôster pelo TMDB (cache diário).
  - Mostra 12; "Ver mais" abre as 40 na mesma página.
  - Filmes e séries. Cada cartão mostra "há 2 dias" (formatador de datas do app).
- **Dubladores populares:** cartões com foto, nome e "N obras".
  - Fonte: `dubladoresBusca` (o índice da Busca já traz as obras de cada um), ordenado pelo número
    de obras. Mostra 12.
  - "Ver todos" leva à `/dubladores` ordenada por número de obras.
- **Meta:** título "Dublagem brasileira: dubladores, estúdios e lançamentos dublados | Must Watch",
  descrição própria; entra no mapa do site.
- **Cabeçalho (pedido do usuário, 02/01):** exatamente o do app (`components/app/TopoApp.vue`: logo, abas no
  vidro do meio, avisos e perfil à direita; no celular, o logo no canto e a barra de vidro embaixo), só com
  os itens da dublagem: **Descobrir** (`/dublagem`) · **Dubladores** · **Obras** (`/dublagem/obras`) ·
  **Estúdios**. Visitante: à direita o mesmo "Pedir convite / Entrar" do `TopoVisitante`.
- **Menu do app:** "Dublagem" entra no menu principal (decisão minha, ver abaixo).
- **Desenho aprovado:** canvas "Must Watch — porta da dublagem"
  (https://claude.ai/artifact/9KaAiMGH47c3Wky3fo1xzz), computador e celular.

## A página Obras (`/dublagem/obras`)

Pedido do usuário (02/01): o item "Obras" do menu ganha uma página própria com as obras dubladas.
- **Fonte:** a lista estática dos ~5 mil títulos mais populares no Brasil (`/dados/titulos-populares.json`,
  montada na publicação, com os nomes; `utils/popularidade.js`) cruzada com as obras com voz
  (`obrasDubladas` + `ultimasDublagens`). Zero leitura a mais do banco.
- **Ordem:** da mais popular para a menos. Filtro Todos / Filmes / Séries. Busca pelo nome, no aparelho
  (nome e título original da lista).
- **Cartões:** pôster pelo TMDB (cache diário), de 24 em 24 ("Carregar mais", o automático do app).
- **Limite conhecido:** uma obra dublada fora dos ~5 mil populares não aparece aqui (aparece nas outras
  páginas). A página diz quantas são: "Mostrando as N obras dubladas mais populares".

## O índice novo `indices/ultimasDublagens`

```
{ versao: 1, atualizadoEm, obras: [["f603", 1767300000000], ["s1399", …], …] }   // até 40, mais nova primeiro
```

- Chave curta como `obrasDubladas` ("f603", "s1399").
- Regras: aberto para leitura (lista de `indices/{id}`), só o admin grava. Entra em `dadosPublicos.js`.
- Junção num util puro, usado pelo app e pelas funções (`src/utils/ultimasDublagens.js`, exportado
  em `paraServidor.js`):
  - `juntarUltimas(atual, novas, agora)` põe as novas no topo, tira repetidas (fica a data mais
    recente) e corta em 40.
- **Quem anota** (só quando a obra passa de "sem voz" para "com voz"; completar uma ficha que já
  tinha voz não conta):
  1. **Importação do admin no app** (`services/firebase/dublagens/obra.js`, gravação da ficha e das
     vozes). O store já sabe se a obra tinha voz antes de gravar.
  2. **Lote do DubLanet** (`functions/loteDublanet.js`). Junta as obras novas da rodada e grava
     **uma vez** no fim da rodada.
  3. **Aprovação de sugestão de editor** (`functions/editores.js`, `salvarDublagemEditor`), quando
     a obra não tinha voz.
- A gravação no índice nunca derruba a importação: se falhar, registra e segue.

## Custo

| O quê | Leituras | Gravações |
|---|---|---|
| Visitante abrindo `/dublagem` | 0 no Firestore (3 índices pela borda, cópia de 1 h) | 0 |
| Lote do DubLanet | 1 por rodada (ler o índice antes de juntar) | 1 por rodada com obra nova |
| Admin / sugestão | 1 | 1 por obra nova |

Em um dia de lote cheio, isso dá dezenas de gravações, contra a cota de 20 mil.
TMDB: 1 chamada de "em cartaz" por dia (já existe) e até 12 de detalhes por dia, com cache no aparelho.

## Decisões minhas (o usuário confere)

1. Endereço `/dublagem` e o link "Dublagem" no menu principal.
2. O carrossel é o "Filmes lançamentos"; "Últimas que entraram" e "Dubladores populares" são filas
   de cartões. Assim nenhuma lista se repete.
3. "Entrou" = a obra ganhou a primeira voz. Uma redublagem nova de obra que já tinha voz não conta.
4. A busca do topo procura só dubladores e estúdios (índices abertos, sem login). Títulos ficam
   para a Busca do app, que pede login.
5. Aparência: layout de vitrine (topo centralizado, busca em pílula, cartões largos), mas com as
   cores do tema do app, para a Aparência continuar valendo.
6. "Dubladores populares" = mais obras no total, inclusive falecidos.

## O que fica para quem constrói

- Nomes dos componentes e composables, dentro dos padrões do projeto.
- Tamanhos e quebras dos cartões no celular; esqueleto de carregamento de cada fila.
- Caso de telas (`npm run telas`) da `/dublagem` no computador e no celular.
- Testes: `juntarUltimas`, o filtro dos lançamentos dublados, a ordem dos populares, a lista aberta
  nas regras/borda e quem anota (só obra sem voz antes).
