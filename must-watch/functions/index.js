/*
 * As Cloud Functions do Must Watch. Aqui fica só o começo (Firebase, Firestore, as chaves que mais de
 * um módulo usa) e o registro de cada módulo: cada arquivo tem o seu registrar(exports, { db, … }).
 * Mudar uma função de arquivo não muda o nome dela: o deploy compara pelo nome exportado.
 * O que as chamáveis usam em comum (região, User-Agent, authRequired, acessoRequired): comum.js.
 */
const { initializeApp } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const { defineSecret } = require('firebase-functions/params')
const { REGION_OPTIONS } = require('./comum')

initializeApp()
/*
 * Teto de instâncias para todas as funções (as que declaram o próprio maxInstances ficam com o
 * delas): nenhuma escala sem limite num pico de robôs ou num laço. Para este app, 5 dá e sobra.
 */
require('firebase-functions/v2').setGlobalOptions({ maxInstances: 5 })
const db = getFirestore()

// as rotinas agendadas: cada módulo registra a sua (agendar) e o relógio, no fim deste arquivo, roda (agenda.js)
const agenda = require('./agenda').criarAgenda()
const { agendar } = agenda

const OMDB_KEY = defineSecret('OMDB_KEY') // notas do título (omdb.js) e de cada episódio (notasEpisodios.js)
const TMDB_KEY = defineSecret('TMDB_KEY') // a mesma do app: o /find do Trakt, o addon e o calendário

// Trakt: conectar a conta, importar o histórico e o progresso, marcar como visto
require('./trakt').registrar(exports, { db, REGION_OPTIONS, TMDB_KEY })
// Dublagem Wiki (Fandom) pelo servidor, para o importador: busca, página, imagem, áudio e categoria
require('./dublagemWiki').registrar(exports, { db, REGION_OPTIONS })
// resgatar um convite (vira testador) e o admin definir o plano de uma conta
require('./acessoConta').registrar(exports, { db, REGION_OPTIONS })
// notas do IMDb, Rotten Tomatoes e Metacritic, com cache de uma semana por título
require('./omdb').registrar(exports, { db, REGION_OPTIONS, OMDB_KEY })
// vinculos/: espelho de dubladores/{id}.obras, mantido a cada gravação (ver vinculos.js)
require('./vinculos').registrar(exports, { db, REGION_OPTIONS, agendar })
require('./pluto').registrar(exports, { db, REGION_OPTIONS, agendar })
require('./notificacoes').registrar(exports, { db, REGION_OPTIONS, agendar })
// "Me avise quando abrir" dos especiais agendados: a cada 15 min, avisa quem pediu (avisosEspeciais.js)
require('./avisosEspeciais').registrar(exports, { db, REGION_OPTIONS, agendar })
require('./maratona').registrar(exports, { db, REGION_OPTIONS, agendar }) // plano de maratona: o aviso do dia, na hora escolhida
require('./juntos').registrar(exports) // "Vamos ver juntos?": avisa quem mandou o link quando a pessoa responde
require('./avisosAdmin').registrar(exports, { db, REGION_OPTIONS })
// Lista de espera: aprovar o pedido feito com a conta Google libera o acesso direto nela (listaEspera.js)
require('./listaEspera').registrar(exports, { db, REGION_OPTIONS })
require('./resumoAdmin').registrar(exports, { db, REGION_OPTIONS, agendar })
require('./atoresEmAlta').registrar(exports, { db, REGION_OPTIONS, agendar })
require('./trailerDublado').registrar(exports, { db, REGION_OPTIONS })
require('./falecimentos').registrar(exports, { db, REGION_OPTIONS, agendar })
require('./tunelErros').registrar(exports, { db, REGION_OPTIONS })
require('./previaLink').registrar(exports, { db, REGION_OPTIONS })
require('./freioDeCusto').registrar(exports, { REGION_OPTIONS }) // a chave de emergência do custo (orçamento → Pub/Sub)
require('./mapaDoSite').registrar(exports, { db, REGION_OPTIONS })
require('./imagemProxy').registrar(exports, { REGION_OPTIONS })
require('./premios').registrar(exports, { REGION_OPTIONS })
// o bolão do Oscar: palpites até a cerimônia, grupos de amigos e a apuração na noite do prêmio
require('./bolao').registrar(exports, { db, REGION_OPTIONS, agendar })
require('./convites').registrar(exports, { db, REGION_OPTIONS })
require('./testadores').registrar(exports, { db, REGION_OPTIONS })
require('./editores').registrar(exports, { db, REGION_OPTIONS })
// amostras de voz do dublador (YouTube): admin e editores, pelo servidor
require('./amostrasVoz').registrar(exports, { db, REGION_OPTIONS })
// restaurar o índice dos dubladores pela cópia de domingo (o `obras: {}` de 27/10): só o admin
require('./restaurarIndice').registrar(exports, { db, REGION_OPTIONS })
require('./fotosNasDublagens').registrar(exports, { db, REGION_OPTIONS })
require('./foco').registrar(exports, { db, REGION_OPTIONS })
require('./demandaDublagem').registrar(exports, { db, REGION_OPTIONS })
require('./copiaSeguranca').registrar(exports, { db, REGION_OPTIONS, agendar })
require('./pendencias').registrar(exports, { db, REGION_OPTIONS, agendar })
require('./consumoFirestore').registrar(exports, { REGION_OPTIONS }) // admin: leituras e gravações do projeto (Cloud Monitoring)
require('./analiseProjeto').registrar(exports, { REGION_OPTIONS }) // admin: erros, tempo e custo das funções e o Storage (Admin → Análise)
// admin: a agenda de posts do TikTok (Divulgação → Agenda), pelo Zernio
require('./agendaTikTok').registrar(exports, { db, REGION_OPTIONS })
// as notas do IMDb de cada episódio (plano pago), com a mesma chave do OMDb das notas acima
require('./notasEpisodios').registrar(exports, { db, REGION_OPTIONS, OMDB_KEY })
// o addon de catálogos para o Stremio e o Nuvio (Configurações → Conectar, plano pago)
require('./addon').registrar(exports, { db, REGION_OPTIONS, TMDB_KEY })
// as estreias do que a pessoa acompanha no calendário do celular (link .ics pessoal)
require('./calendario').registrar(exports, { db, REGION_OPTIONS, TMDB_KEY })
// "Onde assistir" com link direto, preço, dublagem e saída do catálogo (Streaming Availability)
require('./streamingLinks').registrar(exports, { db, REGION_OPTIONS })
// "Saindo do streaming" da Início: as saídas dos catálogos do Brasil, toda segunda
require('./saindoDoStreaming').registrar(exports, { db, REGION_OPTIONS, agendar })
// a ficha do DubLanet pelo link do tópico (importar dublagem → colar o link)
require('./dublanet').registrar(exports, { REGION_OPTIONS })
// o vigia do DubLanet: de hora em hora vê se o fórum voltou e guarda as fichas da fila "Esperando o DubLanet"
require('./vigiaDublanet').registrar(exports, { db, REGION_OPTIONS, TMDB_KEY, agendar })
require('./loteManual').registrar(exports, { db, REGION_OPTIONS, TMDB_KEY }) // o lote do DubLanet à mão (a aba do painel)


// o relógio das rotinas: 2 tarefas no Cloud Scheduler em vez de 14 (relogio.js; cada módulo acima registrou a sua com agendar)
require('./relogio').registrar(exports, { REGION_OPTIONS, agenda })
