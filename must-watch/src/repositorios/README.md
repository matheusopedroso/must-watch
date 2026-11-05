# src/repositorios — a camada de dados do app

O app (stores, composables, componentes, telas) lê e grava **por aqui**, com nomes que não falam
de banco: `carregarDublagens`, `salvarPerfilDublador`… Cada arquivo só **reexporta** a implementação
de hoje, o Firestore (`src/services/firebase/`).

**Por quê:** para o banco poder mudar um dia (uma API própria com PostgreSQL ou MongoDB num
container, por exemplo) sem mexer no resto do app. Trocar o banco de uma área = trocar a origem
do reexporte no arquivo dela. Dá para trocar por área e voltar atrás.

## Como está organizado

Um arquivo por assunto, no mesmo desenho de `services/firebase/` — assim o app continua baixando
cada parte só quando precisa (os `import()` sob demanda não juntam tudo num arquivo só).

| Área | Arquivos | Situação |
|---|---|---|
| Dublagem | `dublagens/obra.js`, `dubladores.js`, `exclusoes.js`, `importacao.js`, `pendencias.js` | migrada |
| Pessoas e dubladores | `pessoas.js` | migrada |
| Estúdios | `estudios.js` | migrada |
| Índices e resumos | `indices.js` | migrada |
| Conta da pessoa | `usuario.js` | migrada |
| Social | `avaliacoes.js`, `listasPublicas.js`, `juntos.js`, `maratonas.js` | migrada |
| Admin | `convites`, `listaEspera`, `sugestoes`, `relatos`, `remocoes`, `registroAdmin`, `auditoria`, `editores`, `contatosDivulgacao`, `testadores`, `resumoAdmin`, `copiaSeguranca` | migrada |
| O resto | `notificacoes`, `pluto`, `imagens`, `legendas`, `trailerDublado`, `desempenho`, `satisfacao`, `uso`, `previasLink`, `addon`, `streamingLinks`, `colecoes` | migrada |

**Todas as áreas passam por aqui (27/10).** A única exceção é `services/firebase/base.js`: o login
(Firebase Auth, que fica em qualquer cenário) e a chamada das Cloud Functions (`chamarFuncaoFirebase`).
Área nova também entra por aqui: crie o repositório dela.
Nos testes, o Firebase é trocado por `tests/stubs/firebase.js`. Como o repositório reexporta o
módulo inteiro, todo nome reexportado precisa existir no stub (nem que seja uma função vazia).

O teste `tests/repositorios.test.mjs` garante que uma área migrada não volte a falar com o
Firestore fora daqui.

## Regras

- Nada aqui conhece o Firestore: sem `doc()`, sem `Timestamp`, sem referência. Entra e sai dado puro.
- O login continua no Firebase Auth (`services/firebase/base.js`): uma API nova confere o mesmo token.
- Regras de gravação que valem para o app e para o servidor ficam em `src/utils/` (ex.:
  `gravacoesDublagem.js`), sem saber qual banco grava.
- Nome repetido: quando o arquivo que importa já tem uma função com o mesmo nome (uma ação de
  store, por exemplo), a do banco entra renomeada (`resgatarConvite as resgatarNoBanco`) ou por
  namespace (`import * as repoUsuario`). Assim uma não chama a outra sem querer.
- Função pura (sem banco) não passa por aqui: o app importa direto de `src/utils/`
  (ex.: `slugEstudio` e `limparNomeEstudio`, de `utils/nomeEstudio.js`).
