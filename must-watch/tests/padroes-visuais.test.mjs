/*
 * Os padrões visuais (src/assets/base/_variaveis.scss): o menor texto é --texto-min (12px) e os
 * cantos são os três do app (--raio-sx 8px, --raio 16px, --raio-pilula). A padronização vai tela a
 * tela: cada tela revisada entra em PADRONIZADOS, e daí em diante este teste não deixa voltar.
 *   texto: nenhum font-size abaixo de 12px (no CSS global e, desde nov/2026, também no admin)
 *   canto: só os tokens, 50% (redondo), inherit e os 2px das bolinhas — sem px soltos (um por canto vale)
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// a página do título (out/2026): ela, as abas, os modais e as seções que ela monta
const PADRONIZADOS = [
  'src/views/DetalhesView.vue',
  ...readdirSync('src/components/titulo').filter((n) => n.endsWith('.vue')).map((n) => `src/components/titulo/${n}`),
  'src/components/Abas.vue', 'src/components/AcaoIcone.vue', 'src/components/CartaoPessoa.vue', 'src/components/ColecaoTitulo.vue',
  'src/components/DubladoresDestaque.vue', 'src/components/GaleriaImagens.vue', 'src/components/MaisDoElenco.vue', 'src/components/OndeAssistir.vue',
  'src/components/SeloPlano.vue', 'src/components/TitulosRelacionados.vue', 'src/components/TrailerTitulo.vue', 'src/components/banner/CartaoFicha.vue',
  // a Início (nov/2026): a HomeView e tudo o que ela monta (faixas, banner, carrossel, modais)
  'src/components/AgoraNaPluto.vue', 'src/components/AmbienteCena.vue', 'src/components/BannerEscolhas.vue',
  'src/components/BotaoLista.vue', 'src/components/BotaoQueroVer.vue', 'src/components/BotaoStreamings.vue',
  'src/components/BotaoVisto.vue', 'src/components/CabecalhoSecao.vue', 'src/components/CarrosselEscolhas.vue',
  'src/components/ClassicosDominioPublico.vue', 'src/components/ContinuarAssistindo.vue', 'src/components/EstadoVazio.vue',
  'src/components/FaixaColecoes.vue', 'src/components/FaixaDeLista.vue', 'src/components/FaixaDublagem.vue',
  'src/components/FaixaDupla.vue', 'src/components/FaixaEmAlta.vue', 'src/components/FaixaTitulos.vue',
  'src/components/GradeStreamings.vue', 'src/components/GratisNosStreamings.vue', 'src/components/HexagonoPlano.vue',
  'src/components/IconeApp.vue', 'src/components/IndicadorPuxar.vue', 'src/components/Interruptor.vue',
  'src/components/MarcaDublagem.vue', 'src/components/MenuSecaoInicio.vue', 'src/components/ModalAcoes.vue',
  'src/components/ModalBase.vue', 'src/components/ModalFiltros.vue', 'src/components/ModalQueroVerHoje.vue',
  'src/components/ModalSecoesInicio.vue', 'src/components/ModalStreamings.vue', 'src/components/PorqueVoceViu.vue',
  'src/components/QueroVerHoje.vue', 'src/components/SaindoDoStreaming.vue', 'src/components/SecaoPreguicosa.vue',
  'src/components/SuasEstreias.vue', 'src/components/TerminouFora.vue', 'src/components/colecao/CartaoColecao.vue',
  'src/components/inicio/BotaoSortear.vue', 'src/components/inicio/FiltrosSugestoes.vue',
  'src/components/inicio/SugestoesDaInicio.vue', 'src/views/HomeView.vue',
  // Pessoa e Dubladores (nov/2026): PessoaView, DubladoresView, TrabalhosPessoaView, VozesSeguidasView e o que montam
  'src/components/ArteTopo.vue', 'src/components/AvatarVoz.vue', 'src/components/BarraFiltros.vue',
  'src/components/BarraFlutuante.vue', 'src/components/BotaoAtualizar.vue', 'src/components/BotaoCarregarMais.vue',
  'src/components/BotaoMaisAcoes.vue', 'src/components/BotaoOrdenar.vue', 'src/components/BotaoVoltar.vue',
  'src/components/BuscaLista.vue', 'src/components/CabecalhoPainel.vue', 'src/components/CampoDataOuAno.vue',
  'src/components/CreditoDublagem.vue', 'src/components/FiltroTipo.vue', 'src/components/FotoPessoa.vue',
  'src/components/ListaEditavel.vue', 'src/components/ModalCartaoCompartilhar.vue', 'src/components/ModalComplementoPessoa.vue',
  'src/components/ModalEpisodiosPessoa.vue', 'src/components/ModalSolicitarRemocao.vue',
  'src/components/ModalTransferirDublagens.vue', 'src/components/SeletorSituacao.vue', 'src/components/TagPessoa.vue',
  'src/components/TopoPagina.vue', 'src/components/TrilhoComSetas.vue', 'src/components/pessoa/AbaCreditos.vue',
  'src/components/pessoa/AbaTitulosDublados.vue', 'src/components/pessoa/AbaVozes.vue',
  'src/components/pessoa/BiografiaPessoa.vue', 'src/components/pessoa/BotaoSeguirDublador.vue',
  'src/components/pessoa/ConteudoPessoa.vue', 'src/components/pessoa/EsqueletoPessoa.vue',
  'src/components/pessoa/FaixaObrasPessoa.vue', 'src/components/pessoa/FormPerfilDublagem.vue',
  'src/components/pessoa/ModaisTrabalhos.vue', 'src/components/pessoa/ModalAmostrasVoz.vue',
  'src/components/pessoa/ModalLinhaDoTempo.vue', 'src/components/pessoa/ModalPerfilDublagem.vue',
  'src/components/pessoa/ModalTituloDublado.vue', 'src/components/pessoa/ModalVozObras.vue',
  'src/components/pessoa/RetratoVoz.vue', 'src/components/pessoa/VozPrincipal.vue', 'src/views/DubladoresView.vue',
  'src/views/PessoaView.vue', 'src/views/TrabalhosPessoaView.vue', 'src/views/VozesSeguidasView.vue',
  // Busca (nov/2026): a BuscaView e o que ela monta (resultados, recentes, pessoas e personagens)
  'src/components/CartaoMidia.vue', 'src/components/ChipDublagem.vue', 'src/components/GradeMidias.vue',
  'src/components/NotaEstrela.vue', 'src/components/busca/PersonagensEncontrados.vue',
  'src/components/busca/PessoasEncontradas.vue', 'src/components/busca/RecentesBusca.vue',
  'src/components/busca/RespostaBusca.vue', 'src/views/BuscaView.vue',
  // Ajustes (nov/2026): o perfil, as abas de configuração e o que elas montam
  'src/components/AvisosAjuste.vue', 'src/components/AvisosNoCelular.vue', 'src/components/CapaLista.vue',
  'src/components/CartaoAjuste.vue', 'src/components/ContaGoogle.vue', 'src/components/DubladoresSeguidos.vue',
  'src/components/EscolhaFoco.vue', 'src/components/HeroPagina.vue', 'src/components/ItemAviso.vue',
  'src/components/MeusStreamingsAjuste.vue', 'src/components/MinhasSugestoes.vue', 'src/components/ModalBannerLista.vue',
  'src/components/SecoesInicioAjuste.vue', 'src/components/TraktIntegracao.vue', 'src/components/ajustes/AgendaAjuste.vue',
  'src/components/ajustes/AparenciaAjuste.vue', 'src/components/ajustes/ConectarApps.vue',
  'src/components/ajustes/EscolherTitulo.vue', 'src/components/ajustes/FocoAjuste.vue',
  'src/components/ajustes/LetterboxdImportar.vue', 'src/components/ajustes/MatrizPlanos.vue',
  'src/components/ajustes/ModalAgenda.vue', 'src/components/ajustes/ModalEditarPerfil.vue',
  'src/components/ajustes/NaoMostrarAjuste.vue', 'src/components/ajustes/NetflixImportar.vue',
  'src/components/ajustes/PerfilAjuste.vue', 'src/components/ajustes/PlanosAdmin.vue', 'src/components/ajustes/RegiaoAjuste.vue',
  'src/components/perfil/FaixaPerfil.vue', 'src/components/perfil/HeroPerfil.vue', 'src/components/perfil/IconeSecao.vue',
  'src/components/perfil/LinhaPerfil.vue', 'src/components/perfil/NumerosPerfil.vue', 'src/components/perfil/PainelPerfil.vue',
  'src/views/AjustesView.vue',
  // Admin (nov/2026): o layout, as telas de /admin e o que elas montam
  'src/components/AvisosAdmin.vue', 'src/components/CoberturaDublagem.vue', 'src/components/DescricoesEmLote.vue',
  'src/components/IndiceBuscaDubladores.vue', 'src/components/ModoTesteAdmin.vue', 'src/components/PlutoAdmin.vue',
  'src/components/SaudeDocumentos.vue', 'src/components/TraktAdmin.vue', 'src/components/admin/AtoresEmAltaAdmin.vue',
  'src/components/admin/AvisosParaAdmin.vue', 'src/components/admin/BuscaAdmin.vue', 'src/components/admin/CabecalhoTriagem.vue',
  'src/components/admin/CompletarVersoes.vue', 'src/components/admin/ConferirVinculosWiki.vue',
  'src/components/admin/CopiaSegurancaAdmin.vue', 'src/components/admin/FalecimentosAdmin.vue',
  'src/components/admin/FocoAdmin.vue', 'src/components/admin/FotosDaWikiAdmin.vue', 'src/components/admin/NumerosDoLote.vue',
  'src/components/admin/PaginasAlteradasWiki.vue', 'src/components/admin/ParaConferir.vue',
  'src/components/admin/PendenciasImportacao.vue', 'src/components/admin/RegistroDoLote.vue',
  'src/components/admin/RestaurarFotosAtores.vue', 'src/components/admin/RestaurarIndiceDubladores.vue',
  'src/components/admin/SaindoDoStreamingAdmin.vue',
  'src/components/admin/SatisfacaoAdmin.vue', 'src/components/admin/SaudeBeta.vue', 'src/components/admin/TabelaDesempenho.vue',
  'src/components/admin/VersoesTrocadas.vue', 'src/components/admin/divulgacao/ContatosDivulgacao.vue',
  'src/components/admin/divulgacao/ConvitesAdmin.vue', 'src/components/admin/divulgacao/EscolhaConvite.vue',
  'src/components/admin/divulgacao/EscolhaEstudio.vue', 'src/components/admin/divulgacao/EscolhaTitulo.vue',
  'src/components/admin/divulgacao/EscolhaVoz.vue', 'src/components/admin/divulgacao/FormContato.vue',
  'src/components/admin/divulgacao/GeradorCarrossel.vue', 'src/components/admin/divulgacao/GeradorCartoes.vue',
  'src/components/admin/divulgacao/GeradorMensagem.vue', 'src/components/admin/divulgacao/GeradorVideo.vue',
  'src/components/admin/divulgacao/HojeContatos.vue', 'src/components/admin/divulgacao/ListaEspera.vue',
  'src/components/admin/divulgacao/ResumoPorCanal.vue', 'src/components/admin/divulgacao/SugestoesContatos.vue',
  'src/components/admin/divulgacao/TrechosAudio.vue', 'src/components/admin/fila/FilaPopulares.vue',
  'src/components/admin/fila/FilaTestadores.vue', 'src/components/admin/fila/ItemFila.vue', 'src/views/PlanosView.vue',
  'src/views/admin/AdminLayout.vue', 'src/views/admin/AdminPainelView.vue', 'src/views/admin/AuditoriaView.vue',
  'src/views/admin/BaseDadosView.vue', 'src/views/admin/ColecoesView.vue', 'src/views/admin/CompletarDubladoresView.vue',
  'src/views/admin/DesempenhoView.vue', 'src/views/admin/DivulgacaoView.vue', 'src/views/admin/EditoresView.vue',
  'src/views/admin/FilaDublagemView.vue', 'src/views/admin/ImportacaoLoteView.vue', 'src/views/admin/RegistroView.vue',
  'src/views/admin/RelatosView.vue', 'src/views/admin/RemocoesView.vue', 'src/views/admin/SistemaView.vue',
  'src/views/admin/SugestoesView.vue', 'src/views/admin/TestadoresView.vue',
  // Temporada e episódio (nov/2026): as duas telas e o que elas montam
  'src/components/BotaoAcompanhar.vue', 'src/components/ReacoesEpisodio.vue', 'src/components/banner/ProgressoBanner.vue',
  'src/components/banner/SinopseBanner.vue', 'src/components/temporada/CartaoEpisodio.vue',
  'src/components/temporada/ElencoTemporada.vue', 'src/components/temporada/EpisodiosTemporada.vue',
  'src/views/EpisodioView.vue', 'src/views/TemporadaView.vue',
  // Bolão do Oscar e a faixa do tema (nov/2026): nasceram no padrão
  'src/components/bolao/CategoriaBolao.vue', 'src/components/bolao/GruposBolao.vue', 'src/components/bolao/OpcaoBolao.vue',
  'src/components/bolao/PlacarBolao.vue', 'src/components/tema/FaixaTema.vue', 'src/views/BolaoView.vue',
]

const CANTO = /^(var\(--raio(-sx|-pilula)?\)|50%|inherit|0|2px)$/
const TEXTO_PEQUENO = /font-size:\s*(?:[0-9]|1[01])(?:\.\d+)?px/
const estilo = (texto) => (texto.includes('<style') ? texto.slice(texto.indexOf('<style')) : texto)

function arquivos(pasta, fim) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) return arquivos(caminho, fim)
    return nome.endsWith(fim) ? [caminho] : []
  })
}

test('CSS global: nenhum texto abaixo de 12px', () => {
  const fora = arquivos('src/assets', '.scss').filter((p) => TEXTO_PEQUENO.test(readFileSync(p, 'utf8')))
  assert.deepEqual(fora, [])
})

test('telas padronizadas: texto de 12px para cima e só os cantos do app', () => {
  const problemas = []
  for (const p of PADRONIZADOS) {
    const css = estilo(readFileSync(p, 'utf8'))
    for (const m of css.matchAll(new RegExp(TEXTO_PEQUENO, 'g'))) problemas.push(`${p}: ${m[0]}`)
    for (const m of css.matchAll(/border-radius:\s*([^;}]+)/g)) {
      // um valor, ou um por canto ("var(--raio) var(--raio) 0 0": a folha que sobe do rodapé)
      const valor = m[1].trim()
      if (!valor.split(/\s+/).every((v) => CANTO.test(v))) problemas.push(`${p}: border-radius ${valor}`)
    }
  }
  assert.deepEqual(problemas, [])
})

/*
 * O "Ver tudo" dos cabeçalhos de seção é um só: .cabecalho-secao-link (assets/components/_cabecalho-secao.scss).
 * Cada faixa tinha o seu (.ver-tudo, .ver-todos, .voz-todos, .ver), e na mesma página da pessoa
 * apareciam dois jeitos diferentes.
 */
test('o "Ver tudo" dos cabeçalhos usa a classe global, sem estilo próprio', () => {
  const COM_VER_TUDO = [
    'src/components/FaixaDublagem.vue', 'src/components/tema/FaixaTema.vue', 'src/components/pessoa/FaixaObrasPessoa.vue',
    'src/components/pessoa/ConteudoPessoa.vue', 'src/components/perfil/FaixaPerfil.vue',
  ]
  for (const p of COM_VER_TUDO) {
    const texto = readFileSync(p, 'utf8')
    assert.match(texto, /class="cabecalho-secao-link"/, p)
    assert.doesNotMatch(estilo(texto), /\.(ver-tudo|ver-todos|voz-todos|ver)\b\s*[{,:]/, p)
  }
})

/*
 * radius-full é 50%: num quadrado vira círculo, mas numa barra comprida (4px de altura e a largura
 * toda) os cantos viram meia elipse e a barra fica afinando nas pontas. Barra usa radius-pilula.
 */
test('barra de progresso com canto de pílula, não radius-full (50%)', () => {
  const problemas = []
  for (const p of [...arquivos('src/components', '.vue'), ...arquivos('src/views', '.vue')]) {
    const texto = readFileSync(p, 'utf8')
    for (const m of texto.matchAll(/class="([^"]*)"/g)) {
      const classes = m[1].split(/\s+/)
      const ehBarra = (c) => /^(barra|parte|progresso)$/.test(c) || (/-(barra|progresso)$/.test(c) && !c.startsWith('botao-'))
      if (classes.includes('radius-full') && classes.some(ehBarra)) problemas.push(`${p}: ${m[1]}`)
    }
  }
  assert.deepEqual(problemas, [])
})

/* as barras de progresso são uma só (assets/components/_barra-progresso.scss): quem mostra progresso usa ela */
test('toda barra de progresso usa a .barra-progresso global', () => {
  const fora = []
  for (const p of [...arquivos('src/components', '.vue'), ...arquivos('src/views', '.vue')]) {
    for (const m of readFileSync(p, 'utf8').matchAll(/<[a-z]+ [^>]*role="progressbar"[^>]*>/g)) {
      // as boas-vindas contam passos (um tracinho por passo), não uma porcentagem
      if (!/class="[^"]*\bbarra-progresso\b/.test(m[0]) && !p.endsWith('BoasVindasView.vue')) fora.push(`${p}: ${m[0].slice(0, 80)}`)
    }
  }
  assert.deepEqual(fora, [])
})

/* o esqueleto de carregamento brilha igual em todo o app: ninguém troca o fundo do .esqueleto global */
test('nenhuma tela apaga o brilho do .esqueleto', () => {
  const fora = []
  for (const p of [...arquivos('src/components', '.vue'), ...arquivos('src/views', '.vue')]) {
    const css = estilo(readFileSync(p, 'utf8'))
    for (const m of css.matchAll(/(^|\n)([^{}\n]*\.esqueleto(?![\w-])[^{}\n]*)\{([^}]*)\}/g)) {
      // o banner da Início em tela cheia some no fundo da página de propósito
      if (/background\s*:/.test(m[3]) && !/\.tela-cheia/.test(m[2])) fora.push(`${p}: ${m[2].trim()}`)
    }
  }
  assert.deepEqual(fora, [])
})

/*
 * Tamanho de texto (21/12/2026): a escala é a de tokens/font.scss (12, 14, 16, 18…). Os 11 px e 13 px que
 * sobravam (0,6875rem e 0,8125rem: ~200 lugares) viraram 12 e 14. E as classes .txt-size-* existem — antes o
 * mixin fontSize estava definido, mas nada o incluía.
 */
const FORA_DA_ESCALA = /font-size:\s*(0?\.6875rem|0?\.8125rem|11px|13px)\b/
test('texto: nada de 11 px nem 13 px (fora da escala) nos componentes e no SCSS', () => {
  const fora = [...arquivos('src', '.vue'), ...arquivos('src/assets', '.scss')]
    .flatMap((p) => [...readFileSync(p, 'utf8').matchAll(new RegExp(FORA_DA_ESCALA, 'g'))].map((m) => `${p}: ${m[0]}`))
  assert.deepEqual(fora, [])
})

test('texto: as classes .txt-size-* da escala existem (só as de interface, de 12 px para cima)', async () => {
  const { compileString } = await import('sass')
  const css = compileString('@use "tokens/font";', { loadPaths: ['src/assets'] }).css
  const tamanhos = Object.fromEntries([...css.matchAll(/\.txt-size-([a-z]+)\s*\{\s*font-size:\s*([\d.]+)rem/g)].map((m) => [m[1], Number(m[2]) * 16]))
  assert.deepEqual(tamanhos, { sx: 12, smaller: 14, default: 16, sm: 18, md: 24, lg: 30 })
})
