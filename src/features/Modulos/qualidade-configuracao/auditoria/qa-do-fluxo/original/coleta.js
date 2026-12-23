import { normTxt, QA_TIPO_CAMPO, qaTipoCampo, qaFlagOn, qaObrigatorio, QA_CR_IGUAL_A, qaCriterioDataIgualA, qaTemPreenchimentoAutomatico, qaAnalisar } from './analise.js';
const COLECOES_ETAPA = ['estruturasAdm', 'estruturasExe', 'estruturasInteiroTeor', 'GruposAdm', 'GruposExe', 'EtapaAcoes'];

export function lista(json) {
      const d = (json && json.data !== undefined) ? json.data : json;
      if (Array.isArray(d)) return d;
      if (d && typeof d === 'object') return Object.values(d).find(v => Array.isArray(v)) || [];
      return [];
    }

export function criarColetor({ consultar }) {
const fetch = consultar, ACTO = '';
async function qaObterEtapasFluxo(codFluxo) {
      const j = await (await fetch(ACTO + '/api/Fluxo/Pesquisar?codFluxo=' + codFluxo, { headers: { 'Accept': 'application/json' } })).json();
      const fx = (j && (j.data || j)) || {};
      return (Array.isArray(fx.etapas) ? fx.etapas : [])
        .map(e => ({
          codEtapa:      parseInt(e.codEtapa ?? 0, 10) || 0,
          nome:          e.nome || '',
          sequencia:     e.sequencia || 0,
          codFormulario: parseInt(e.codFormulario, 10) || 0,
        }))
        .filter(e => e.nome)
        .sort((a, b) => a.sequencia - b.sequencia);
    }

async function qaCarregarEtapa(codFluxo, et, alertasEventos) {
      // O vínculo etapa↔formulário mora na etapa, não no fluxo (mesma ressalva do
      // auditoria.js/coletar): lê Etapa/Carregar para pegar o codFormulario de verdade
      // e as estruturas de Administração/Execução.
      const jd = await (await fetch(ACTO + `/api/Etapa/Carregar?codEtapa=${et.codEtapa}&codFluxo=${codFluxo}&sequencia=${et.sequencia || 1}`,
        { headers: { 'Accept': 'application/json' } })).json();
      const detalhe = (jd && (jd.data || jd)) || {};
      const codFormulario = parseInt(detalhe.codFormulario, 10) || et.codFormulario || 0;
      const colecoesEtapa = Object.fromEntries(COLECOES_ETAPA.map((nome) => {
        const colecao = detalhe[nome];
        return [nome, {
          encontrada: Array.isArray(colecao),
          nomes: Array.isArray(colecao)
            ? colecao.map((item) => item?.nome || item?.descricao || item?.label || '(sem nome)')
            : [],
        }];
      }));

      let nomeFormulario = '';
      let campos = [];
      let integracoes = {};
      if (codFormulario > 0) {
        try {
          const jf = await (await fetch(ACTO + '/api/Formulario/PesquisarFormularioCodigo?codFormulario=' + codFormulario,
            { headers: { 'Accept': 'application/json' } })).json();
          const f = (jf && (jf.data || jf)) || {};
          nomeFormulario = f.nome || '';
        } catch { /* segue sem o nome do formulário */ }

        campos = lista(await (await fetch(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + codFormulario,
          { headers: { 'Accept': 'application/json' } })).json());

        // PesquisarCamposComValor não traz a legenda nem a obrigatoriedade separada
        // por ACTO/Portal. Esses dados vêm de PesquisarCampos?configMode=true — o mesmo
        // endpoint que o editor de campos do ACTO usa (ele lê c.mandatoryActo/Portal daí).
        try {
          const cfgPorId = {};
          lista(await (await fetch(ACTO + '/api/Formulario/PesquisarCampos?codFormulario=' + codFormulario + '&configMode=true',
            { headers: { 'Accept': 'application/json' } })).json())
            .forEach(c => { cfgPorId[String(c.codFormularioCampo)] = c; });
          campos.forEach(c => {
            const cfg = cfgPorId[String(c.codFormularioCampo)];
            if (!cfg) return;
            if (!c.legenda) c.legenda = cfg.legenda || '';
            // traz a obrigatoriedade do configMode (a resposta ComValor não a expõe)
            if (cfg.mandatoryActo   !== undefined) c.mandatoryActo   = cfg.mandatoryActo;
            if (cfg.mandatoryPortal !== undefined) c.mandatoryPortal = cfg.mandatoryPortal;
            if (cfg.mandatory       !== undefined) c.mandatory       = cfg.mandatory;
            // Autopreenchimento: o ACTO entrega o campo já com valor quando ele
            // "obtém valor" de uma fonte (tipoObterValor != 0: usuário logado,
            // consulta, CPF pesquisado...) ou tem valor inicial/padrão configurado.
            // configMode é a FONTE DE VERDADE da configuração do campo — é o endpoint
            // que o editor de campos do ACTO usa e onde a combo "Preencher
            // automaticamente o campo com" (tipoObterValor) é lida/gravada. A resposta
            // ComValor costuma trazer esses campos ZERADOS, o que mascarava o
            // autopreenchimento; por isso o valor do configMode prevalece aqui.
            // "propriedade" carrega os critérios de data (modal "Critérios do campo"),
            // usados para detectar o critério "Igual a" como autopreenchimento.
            [
              'tipoObterValor', 'tipoValorInicial', 'valorInicial', 'valorPadrao', 'propriedade',
              'mask', 'minlength', 'minLength', 'maxlength', 'maxLength', 'ocultarPdf',
              'habilitado', 'ordenacao', 'codFormularioCampoPai', 'tipo', 'tipoCampo',
            ].forEach(k => {
              if (Object.hasOwn(cfg, k)) c[k] = cfg[k];
            });
          });
        } catch { /* sem os dados de configMode, segue com o que PesquisarCamposComValor deu */ }

        const campoPorId = {};
        campos.forEach(c => {
          campoPorId[String(c.codFormularioCampo)] = { nome: c.nome || '', legenda: c.legenda || '' };
        });
        integracoes = await qaLerIntegracoes(codFormulario, campoPorId);
      }

      // Ações da etapa, agrupadas por codGrupoRegra (multi-destino) — mesmo
      // agrupamento usado pelo editor de fluxo para montar os chips de ação.
      const linhasAcao = lista(await (await fetch(ACTO + `/api/Etapa/ObterEtapaAcoes?codEtapa=${et.codEtapa}&codFluxo=${codFluxo}`,
        { headers: { 'Accept': 'application/json' } })).json());
      const gruposAcao = {};
      linhasAcao.forEach(ln => {
        const g = String(ln.codGrupoRegra || (ln.codAcao + '-' + ln.ordem));
        if (!gruposAcao[g]) gruposAcao[g] = { nome: ln.nome || '?', etapaSeguinteFim: qaFlagOn(ln.etapaSeguinteFim), destinos: new Set(), regras: [] };
        if (ln.codEtapaDestino) gruposAcao[g].destinos.add(parseInt(ln.codEtapaDestino, 10) || 0);
        (Array.isArray(ln.regras) ? ln.regras : []).forEach(rg => gruposAcao[g].regras.push(rg));
      });
      const acoes = Object.values(gruposAcao).map(g => ({ ...g, destinos: [...g.destinos].filter(Boolean) }));

      // Alertas e eventos ficam no nível do fluxo (ConfiguracaoAlerta/ObterAlertaEventoPorFluxo);
      // por etapa, o ACTO filtra por qtdAlertaEtapa/qtdEventoEtapa > 0 e codEtapa (app172.js).
      const meuCod = String(et.codEtapa);
      const alertas = (alertasEventos || [])
        .filter(a => Number(a.qtdAlertaEtapa) > 0 && String(a.codEtapa) === meuCod)
        .map(a => a.nome || '(sem nome)');
      const eventos = (alertasEventos || [])
        .filter(a => Number(a.qtdEventoEtapa) > 0 && String(a.codEtapa) === meuCod)
        .map(a => a.nome || '(sem nome)');

      return {
        codEtapa: et.codEtapa, nome: et.nome, sequencia: et.sequencia,
        codFormulario, nomeFormulario, campos, integracoes, acoes, alertas, eventos,
        colecoesEtapa,
        // Adm=1, Exe=2, Con(Acompanhamento)=3 — selecionarTipoEstrutura (app172.js). Na RESPOSTA
        // do Etapa/Carregar a coleção de Acompanhamento chega como estruturasInteiroTeor (é a
        // chave registrada nos snapshots da Monitoração de API e deste próprio módulo);
        // estruturasCon fica como alternativa para versões que usem o nome interno do front.
        estruturaAdm: qaLerEstrutura(detalhe, ['estruturasAdm']),
        estruturaExe: qaLerEstrutura(detalhe, ['estruturasExe']),
        estruturaCon: qaLerEstrutura(detalhe, ['estruturasInteiroTeor', 'estruturasCon']),
      };
    }

function qaLerEstrutura(detalhe, chaves) {
      for (const k of chaves) {
        if (Object.prototype.hasOwnProperty.call(detalhe, k)) {
          const v = detalhe[k];
          const arr = Array.isArray(v) ? v : [];
          return { encontrada: true, vazia: arr.length === 0, nomes: arr.map(e => e.nome || e.descricao || '(sem nome)') };
        }
      }
      return { encontrada: false, vazia: null, nomes: [] };
    }

const qaDirecaoParam = (entrada, saida) => (entrada && saida) ? 'ambos' : (entrada ? 'entrada' : 'saída');

const QA_ORDEM_DIR = { entrada: 0, ambos: 1, 'saída': 2 };

function qaOrdenarParametros(parametros) {
      return parametros.slice().sort((a, b) => {
        const da = QA_ORDEM_DIR[qaDirecaoParam(a.entrada, a.saida)];
        const db = QA_ORDEM_DIR[qaDirecaoParam(b.entrada, b.saida)];
        if (da !== db) return da - db;
        return normTxt(a.parametro).localeCompare(normTxt(b.parametro), 'pt-BR');
      });
    }

async function qaLerIntegracoes(codFormulario, campoPorId) {
      const integracoes = {};
      const maps = lista(await (await fetch(ACTO + '/api/Integracao/pesquisarIntegracoesMapeamento?codFormulario=' + codFormulario,
        { headers: { 'Accept': 'application/json' } })).json());
      for (const mp of maps) {
        const params = lista(await (await fetch(ACTO + '/api/Integracao/pesquisarMapeamentosParametroPorIntegracao'
          + `?codMapeamentoIntegracao=${mp.codMapeamentoIntegracao || 0}`
          + `&codFormulario=${codFormulario}`
          + `&codIntegracao=${mp.codIntegracao || 0}`, { headers: { 'Accept': 'application/json' } })).json())
          .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
          .map(pr => {
            // "parametroHttp" é a chave do dado no JSON da integração — é o que o
            // ACTO lê em objRes.data[param.parametroHttp]. O "nome" da linha não
            // serve: na tela do ACTO ele é sobrescrito pelo nome da integração.
            const destino = campoPorId[String(pr.codFormularioCampo)] || null;
            return {
              ordem:     pr.ordem || 0,
              parametro: pr.parametroHttp || pr.parametro || '',
              // O ACTO exibe o campo de destino pela legenda (deparaCodCampo).
              campo:     destino ? (destino.legenda || destino.nome || '') : '',
              campoNome: destino ? (destino.nome || '') : '',
              valorFixo: pr.valorFixo || '',
              origem:    { 1: 'campo do formulário', 2: 'valor fixo', 3: 'estrutura JSON' }[pr.tipoValor],
              entrada:   qaFlagOn(pr.entrada) ? 1 : 0,
              saida:     qaFlagOn(pr.saida) ? 1 : 0,
            };
          });
        const nome = mp.nome || ('integração ' + mp.codIntegracao);
        integracoes[nome] = { codIntegracao: mp.codIntegracao, tipoExecucao: mp.tipoExecucao || 0, parametros: params };
      }
      return integracoes;
    }
return { lista, qaObterEtapasFluxo, qaCarregarEtapa, qaLerEstrutura, qaDirecaoParam, QA_ORDEM_DIR, qaOrdenarParametros, qaLerIntegracoes };
}
