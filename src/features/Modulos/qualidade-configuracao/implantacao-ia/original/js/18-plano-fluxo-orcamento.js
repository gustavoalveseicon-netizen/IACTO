// Implantação IA · plano-fluxo-orcamento
// Orçamento de tokens, editor embutido do plano e execução do plano no ACTO.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── Orçamento de tokens: quando o plano não cabe numa requisição ──────
    //
    // O JSON do plano cresce ao QUADRADO do número de etapas, porque os campos
    // são cumulativos: o formulário da etapa N repete todos os campos das
    // anteriores. Um fluxo de 6 etapas com 15 campos novos por etapa já pede
    // 15×(1+2+…+6)=315 campos na resposta — muito além do teto de saída de
    // qualquer modelo. O provedor corta no meio da frase e o Editor quebrava
    // com "Unterminated string in JSON at position 3401".
    //
    // Quando a previsão não cabe, a geração vira várias requisições: um
    // esqueleto (etapas e ações, barato) e lotes de etapas pedindo só os campos
    // ESPECÍFICOS de cada uma. O empilhamento cumulativo é montado aqui, no
    // navegador — determinístico, e sem gastar token repetindo campo.

    // ~3,2 caracteres por token: o português rende menos que os ~4 do inglês
    // (acento e palavra longa viram mais de um token). Estimativa para decidir
    // a quebra, não para cobrar — o custo real vem do `usage` do provedor.
    function iaEstimarTokens(texto) {
      return Math.ceil(String(texto || '').length / 3.2);
    }

    const IA_TOKENS_POR_CAMPO = 55;   // um campo do plano serializado, com folga
    const IA_TOKENS_POR_ETAPA = 120;  // a etapa e suas ações/destinos/condições
    // Não encosta no teto: no Gemini o raciocínio sai do mesmo orçamento, e
    // toda estimativa erra. 0,75 deixa margem para os dois.
    const IA_FOLGA_SAIDA = 0.75;
    // 60s é a janela de rate limit por minuto dos provedores; 10s de margem
    // cobrem o relógio deles não ser o nosso.
    const IA_PAUSA_ENTRE_PARTES_S = 70;
    // Teto de partes. O número de lotes vem das etapas REAIS que a IA devolveu,
    // não da previsão: um esqueleto com 40 etapas viraria 41 requisições pagas
    // e ~47 min de janela aberta, sem ninguém ter autorizado isso. Acima do
    // teto o pedido é recusado ANTES de gastar a primeira chamada de campos.
    const IA_MAX_PARTES = 8;

    // Limite de saída do modelo.
    function iaTetoSaida() {
      const t = Number(aiConfig.tetoSaida);
      return t > 0 ? t : 8192;
    }

    // Tokens de saída para gerar o plano INTEIRO de uma vez (campos cumulativos)
    function iaPreverSaidaPlano(nEtapas, camposPorEtapa) {
      const camposNoJson = camposPorEtapa * (nEtapas * (nEtapas + 1)) / 2;
      return Math.ceil(camposNoJson * IA_TOKENS_POR_CAMPO + nEtapas * IA_TOKENS_POR_ETAPA + 300);
    }

    // Quantas etapas o pedido sugere. O usuário quase sempre lista as etapas
    // ("etapas de Abertura, Análise e Encerramento"); quando não lista, 4 é o
    // tamanho típico de fluxo no ACTO e erra pouco para os dois lados.
    function iaEstimarEtapasDesc(desc) {
      const m = /etapas?\s*(?:de|:|s[ãa]o)?\s*([^.;\n]{3,300})/i.exec(String(desc || ''));
      if (m) {
        const itens = m[1].split(/,|\be\b/i).map(s => s.trim()).filter(s => s && s.length <= 40);
        if (itens.length >= 2) return Math.min(itens.length, 15);
      }
      return 4;
    }

    // Quanto mais contexto (carta de serviço, documento anexado, formulário de
    // referência), mais campos a IA gera por etapa.
    function iaEstimarCamposPorEtapa(desc) {
      const ctx = iaEstimarTokens(iaCartaTexto) + iaEstimarTokens(iaDocTexto)
        + iaEstimarTokens(refFormContexto('ia')) + iaEstimarTokens(desc);
      if (ctx > 1500) return 22;
      if (ctx > 400)  return 16;
      return 12;
    }

    // Quantas etapas cabem num lote quando os campos NÃO são cumulativos
    function iaEtapasPorLote(camposPorEtapa) {
      const porEtapa = camposPorEtapa * IA_TOKENS_POR_CAMPO + IA_TOKENS_POR_ETAPA;
      return Math.max(1, Math.floor((iaTetoSaida() * IA_FOLGA_SAIDA) / porEtapa));
    }

    // Divide uma lista em pedaços de no máximo `tam`
    function iaEmLotes(lista, tam) {
      const out = [];
      for (let i = 0; i < lista.length; i += tam) out.push(lista.slice(i, i + tam));
      return out;
    }

    // A IA às vezes devolve o plano dentro de um array
    function iaDesembrulharPlano(p) {
      return Array.isArray(p) ? p[0] : p;
    }

    // Reconhece o erro de resposta cortada, venha do hub (que lê o motivo de
    // parada do provedor) ou do `iaParseJson` local. É o gatilho para tentar de
    // novo em partes em vez de entregar o erro ao usuário.
    function iaErroDeTruncamento(e) {
      return /cortad[ao] por limite de tokens|JSON incompleto/i.test(String(e && e.message || ''));
    }

    // Avisa o usuário, ANTES da primeira parte, que a geração vai ser dividida
    // — com quantas partes, por quê e quanto tempo deve levar. Sem isso, a tela
    // ficaria parada por minutos sem explicação.
    function iaAvisarQuebra(desc, previsao, motivo) {
      const campos = previsao.campos;
      const etapas = Math.max(previsao.etapas, 1);
      const partes = 1 + Math.ceil(etapas / iaEtapasPorLote(campos));
      const minutos = Math.ceil((partes - 1) * IA_PAUSA_ENTRE_PARTES_S / 60);
      const el = $('iaAvisoQuebra');
      // Elemento PRÓPRIO e persistente: escrito no `iaStatus1`, este aviso era
      // apagado pelo "Parte 1 de N" no mesmo tick, antes de qualquer repaint —
      // o usuário nunca chegava a ler que o pedido seria dividido nem quanto
      // ia esperar. Aqui ele fica na tela durante toda a operação.
      if (el) {
        el.style.display = '';
        el.innerHTML = '<span style="color:var(--t2)">' + esc(motivo)
          + ' A geração será dividida em cerca de ' + partes + ' requisições para caber no limite de resposta da IA configurada. '
          + 'Entre uma e outra há uma pausa de ' + IA_PAUSA_ENTRE_PARTES_S + 's para não esbarrar no limite por minuto do provedor — '
          + 'a espera total é de aproximadamente ' + minutos + ' min. Deixe esta janela aberta.</span>';
      }
      return { ...previsao, campos, partesPrevistas: partes };
    }

    // Decide, ANTES de gastar a chamada, se o plano cabe numa requisição só.
    function iaPlanoCabeEmUmaChamada(desc) {
      const etapas = iaEstimarEtapasDesc(desc);
      const campos = iaEstimarCamposPorEtapa(desc);
      const previsto = iaPreverSaidaPlano(etapas, campos);
      const teto = Math.floor(iaTetoSaida() * IA_FOLGA_SAIDA);
      return { cabe: previsto <= teto, previsto, teto, etapas, campos };
    }

    // Espera entre uma parte e a outra, com contagem regressiva na tela. Os
    // provedores limitam requisições e tokens por MINUTO: disparar as partes em
    // sequência derruba a segunda com HTTP 429 e perde o que já foi gerado.
    function iaEsperarEntrePartes(elId, segundos, rotulo) {
      return new Promise(resolve => {
        let resta = segundos;
        const pinta = () => {
          const el = $(elId);
          if (el) el.innerHTML = '<span style="color:var(--blue)">' + esc(rotulo)
            + ' Aguardando ' + resta + 's antes da próxima parte, para respeitar o limite por minuto do provedor.</span>';
        };
        pinta();
        // Anuncia a pausa UMA vez e cala a região viva a partir do 2º tique:
        // com `aria-live` ligado, repintar o contador a cada segundo
        // enfileiraria ~70 anúncios no leitor de tela — pior que não anunciar
        // nada. Desligar aqui dentro (e não num `setTimeout`) garante que o
        // primeiro quadro, que carrega o motivo da pausa, seja mesmo lido.
        const t = setInterval(() => {
          const el = $(elId);
          if (el) el.setAttribute('aria-live', 'off');
          resta--;
          if (resta <= 0) { clearInterval(t); resolve(); return; }
          pinta();
        }, 1000);
      });
    }

    // Prompt da parte 1: só o esqueleto (nome, descrição, etapas e ações).
    // Sem campos — é o que torna esta chamada barata e previsível.
    function iaMontarPromptEsqueleto(desc) {
      return `Você é um especialista em configurar fluxos de processo no sistema ACTO.
Gere APENAS O ESQUELETO do fluxo. Sua resposta DEVE SER EXCLUSIVAMENTE um objeto JSON válido, sem markdown.
NÃO gere campos de formulário nesta resposta.

Formato do JSON:
{
  "nome": "NOME_DO_FLUXO",
  "descricao": "descrição curta",
  "etapas": ["ABERTURA", "ANÁLISE", "ENCERRAMENTO"],
  "acoes": [
    { "etapa": "ABERTURA", "acao": "AVANÇAR", "destinos": ["ANÁLISE"], "condicoes": [] }
  ]
}

REGRAS:
- "etapas": nomes em MAIÚSCULAS, na ordem do processo. Toda etapa citada em "acoes" deve existir aqui.
- "acoes": "acao" é o NOME do tipo de ação (ex.: AVANÇAR, CANCELAR, CONCLUIR, REPROVAR). "destinos" são nomes de etapas
  (vazio para ação que encerra o fluxo). "condicoes" é opcional; deixe [] quando não houver condição, pois os
  campos ainda não foram definidos.
- Gere quantas etapas o processo realmente exigir, sem inflar: cada etapa vira um formulário depois.

${iaContextoPedido(desc)}
Nesta parte de ESQUELETO, não emita "subformularios" nem campos: as definições serão pedidas junto dos campos nas próximas partes.`;
    }

    // Prompt das partes seguintes: os campos ESPECÍFICOS de um lote de etapas.
    // `jaCriados` evita que a IA repita campo de etapa anterior — o
    // empilhamento cumulativo é feito no navegador, por `iaEmpilharCumulativo`.
    function iaMontarPromptCampos(desc, plano, etapasLote, jaCriados) {
      return `Você é um especialista em configurar fluxos de processo no sistema ACTO.
Um fluxo já teve suas etapas definidas. Gere agora os campos de formulário APENAS das etapas listadas abaixo.
Sua resposta DEVE SER EXCLUSIVAMENTE um objeto JSON válido, sem markdown.

Fluxo: "${plano.nome}" — ${plano.descricao}
Todas as etapas do fluxo, na ordem: ${plano.etapas.join(', ')}
Etapas que VOCÊ deve preencher agora: ${etapasLote.join(', ')}

Formato do JSON:
{
  "formularios": [
    { "etapa": "${etapasLote[0]}", "nome": "FOR_SERVICO_${etapasLote[0].replace(/[^A-Za-zÀ-ÿ0-9]+/g, '_')}", "descricao": "...",
      "campos": [
        { "nome": "TXT_NOME", "legenda": "Nome", "descricao": "", "tipoCampo": 2, "largura": 6, "obrigatorio": true, "mascara": "" }
      ] }
  ]
}

REGRAS:
- Gere um objeto em "formularios" para CADA uma destas etapas, e SÓ para elas: ${etapasLote.join(', ')}.
${IA_REGRAS_CAMPOS}
- "nome" do formulário no padrão FOR_<SERVICO>_<ETAPA>, em MAIÚSCULAS sem espaço/acento (o serviço é o
  tema do fluxo; ex.: fluxo de poda de árvore, etapa ABERTURA → "FOR_PODA_ARVORE_ABERTURA").
- NÃO REPITA campos de etapas anteriores. Liste apenas os campos que aparecem PELA PRIMEIRA VEZ na etapa.
  O sistema empilha sozinho os campos das etapas anteriores; repetir aqui gera campo duplicado.
${jaCriados.length ? '- Campos JÁ criados nas etapas anteriores (não repita nenhum destes):\n  ' + jaCriados.join(', ') : ''}

${iaContextoPedido(desc)}`;
    }

    // Monta o cumulativo que o prompt inteiro pedia à IA: o formulário de cada
    // etapa recebe os campos das anteriores com "editavel": false, seguidos dos
    // campos próprios com "editavel": true. Feito aqui, é determinístico —
    // quando a IA fazia, ela pulava campo e errava o "editavel".
    function iaEmpilharCumulativo(plano) {
      iaPropagarOpcoesFluxo(plano);
      const vistos = new Map();
      plano.formularios.forEach(f => {
        const anteriores = iaClonarCamposEditor([...vistos.values()]);
        const proprios = [];
        (f.campos || []).forEach(c => {
          const chave = iaUP(c.nome || c.legenda);
          if (!chave) return;
          if (vistos.has(chave)) {
            // O cumulativo conserva o controle; opções explícitas da etapa não
            // podem sumir no dedup (nem contaminar as etapas anteriores).
            const anterior = anteriores.find(a => iaUP(a.nome || a.legenda) === chave);
            if (iaChaveOpcoesFluxo(c) && iaChaveOpcoesFluxo(c) === iaChaveOpcoesFluxo(anterior)
              && Object.hasOwn(c, 'opcoes') && !campoTemFonteExterna(anterior)) {
              anterior.opcoes = JSON.parse(JSON.stringify(c.opcoes));
            }
            return;
          }
          const campo = { ...JSON.parse(JSON.stringify(c)), editavel: true };
          proprios.push(campo);
          vistos.set(chave, { ...JSON.parse(JSON.stringify(campo)), editavel: false });
        });
        f.campos = anteriores.concat(proprios);
      });
      return plano;
    }

    // Fim de linha do fatiamento: nem dividindo mais o pedido a resposta coube.
    // O erro cru ("JSON incompleto") diz a causa e nenhuma saída — e o usuário
    // acabou de perder uma operação longa. Aqui ele vira instrução: o que
    // aconteceu, em qual etapa, e as duas ações que de fato resolvem.
    function iaErroParteIndivisivel(etapa, causa) {
      const onde = etapa ? 'A etapa "' + etapa + '", sozinha, ainda' : 'Mesmo dividido ao máximo, o pedido';
      const e = new Error(onde + ' não coube na resposta do modelo. '
        + 'Descreva menos campos para ela, ou peça ao administrador do SIGA um modelo com '
        + 'limite maior no Painel Administrativo. O que já foi gerado até aqui não foi salvo.');
      e.causa = causa;
      return e;
    }

    // Gera o plano em várias requisições, com pausa entre elas. Devolve o plano
    // já sanitizado, no mesmo formato da geração de uma tacada só.
    async function iaGerarPlanoEmPartes(desc, elStatus, previsao) {
      const passo = (n, total, txt) => {
        const el = $(elStatus);
        if (!el) return;
        // Religa a região viva: o marco ("Parte 2 de 4 — gerando...") é o que
        // vale anunciar. A contagem regressiva desliga de novo.
        el.setAttribute('aria-live', 'polite');
        el.innerHTML = '<span style="color:var(--blue)">Parte ' + n + ' de ' + total + ' — ' + esc(txt) + '</span>';
      };

      // Parte 1: esqueleto. Só aqui sabemos o número real de etapas — a
      // previsão da descrição serve para decidir a quebra, não para dimensioná-la.
      passo(1, previsao.partesPrevistas, 'montando as etapas e as ações do fluxo...');
      // Marca o INÍCIO da chamada, não o fim: o limite dos provedores conta
      // requisições por minuto corrido a partir do envio. Descontar do fim
      // faria a pausa somar à duração da chamada em vez de absorvê-la.
      let ultimaChamadaEm = Date.now();
      const esqueleto = iaSanitizarPlano(iaParseJson(await chamarIA(iaMontarPromptEsqueleto(desc))));
      const usoAcumulado = { entrada: 0, saida: 0 };
      const somaUso = () => {
        if (!iaUltimoUso) return;
        usoAcumulado.entrada += iaUltimoUso.entrada || 0;
        usoAcumulado.saida += iaUltimoUso.saida || 0;
      };
      somaUso();

      const lotes = iaEmLotes(esqueleto.etapas, iaEtapasPorLote(previsao.campos));
      let total = lotes.length + 1;
      if (total > IA_MAX_PARTES) {
        // A saída sugerida precisa existir de verdade: "Alterar este fluxo" NÃO
        // cria etapas novas (ver o aviso em iaAlterarFluxo), então mandar o
        // usuário para lá resolveria só os campos, nunca o fluxo inteiro.
        const cabem = Math.max(1, (IA_MAX_PARTES - 1) * iaEtapasPorLote(previsao.campos));
        throw new Error('O fluxo descrito precisaria de ' + total + ' requisições à IA (o limite é '
          + IA_MAX_PARTES + '), o que levaria cerca de '
          + Math.ceil((total - 1) * IA_PAUSA_ENTRE_PARTES_S / 60) + ' min. '
          + 'A IA propôs ' + esqueleto.etapas.length + ' etapas e cabem cerca de ' + cabem + '. '
          + 'Descreva um fluxo menor — por exemplo, só as ' + cabem + ' primeiras etapas. '
          + 'Depois carregue o fluxo criado e use "Alterar este fluxo" para ajustar os campos das etapas existentes. '
          + 'Um modelo com limite de resposta maior também cabe mais etapas por requisição: '
          + 'peça ao administrador do SIGA no Painel Administrativo.');
      }
      // Repinta a parte 1 com o total REAL: até aqui a tela mostrava a
      // estimativa feita a partir da descrição, e o usuário veria "Parte 1 de
      // 3" virar "Parte 2 de 5" sem explicação.
      if (total !== previsao.partesPrevistas) passo(1, total, 'etapas definidas.');
      const jaCriados = [];
      const formularios = [];
      const subformularios = [];

      for (let i = 0; i < lotes.length; i++) {
        // Desconta o que já se passou desde a última chamada: o limite do
        // provedor é por minuto corrido, então esperar 70s cheios depois de uma
        // chamada que demorou 60s é latência jogada fora.
        const decorrido = Math.floor((Date.now() - ultimaChamadaEm) / 1000);
        const esperar = Math.max(0, IA_PAUSA_ENTRE_PARTES_S - decorrido);
        if (esperar > 0) {
          await iaEsperarEntrePartes(elStatus, esperar, 'Parte ' + (i + 2) + ' de ' + total + '.');
        }
        passo(i + 2, total, 'gerando os campos de: ' + lotes[i].join(', ') + '...');
        ultimaChamadaEm = Date.now();
        let bruto;
        try {
          bruto = iaParseJson(await chamarIA(
            iaMontarPromptCampos(desc, esqueleto, lotes[i], jaCriados)));
        } catch (e) {
          // A estimativa de campos por etapa é heurística: quando erra para
          // menos, o lote não cabe e a resposta volta cortada. Falhar aqui
          // jogaria fora o esqueleto e todos os lotes já pagos. Divide o lote
          // que falhou e refaz — uma etapa só é o piso, e aí o problema é
          // mesmo do modelo, não do tamanho do pedido.
          if (!iaErroDeTruncamento(e)) throw e;
          if (lotes[i].length < 2) throw iaErroParteIndivisivel(lotes[i][0], e);
          const meio = Math.ceil(lotes[i].length / 2);
          lotes.splice(i, 1, lotes[i].slice(0, meio), lotes[i].slice(meio));
          total = lotes.length + 1;
          if (total > IA_MAX_PARTES) throw iaErroParteIndivisivel(null, e);
          // No elemento PERSISTENTE, não no status: escrito ali, a explicação
          // seria apagada pelo "Parte N de M" no mesmo tick, antes de qualquer
          // repaint — o usuário veria só o total crescer, sem saber por quê
          // (é o mesmo motivo pelo qual iaAvisarQuebra tem elemento próprio).
          // Reescrever aqui também conserta a previsão de tempo, que passou a
          // mentir no instante em que uma parte a mais entrou na conta.
          const aviso = $('iaAvisoQuebra');
          if (aviso) {
            aviso.style.display = '';
            aviso.innerHTML = '<span style="color:var(--t2)">Uma das partes não coube na resposta do modelo e '
              + 'foi dividida em duas. Agora são ' + total + ' requisições no total, e a espera passa a ser de cerca de '
              + Math.ceil((total - 1) * IA_PAUSA_ENTRE_PARTES_S / 60) + ' min. Nada do que já foi gerado se perdeu — '
              + 'deixe esta janela aberta.</span>';
          }
          i--;
          continue;
        }
        somaUso();
        const lista = Array.isArray(bruto) ? bruto
          : Array.isArray(bruto && bruto.formularios) ? bruto.formularios : [];
        if (Array.isArray(bruto?.subformularios)) subformularios.push(...bruto.subformularios);
        lista.forEach(f => {
          formularios.push(f);
          (f.campos || []).forEach(c => {
            const n = String(c.nome || '').toUpperCase();
            if (n && !jaCriados.includes(n)) jaCriados.push(n);
          });
        });
      }

      // Reaproveita o sanitizador do caminho normal: mesmas garantias (uma
      // etapa por formulário, endereço canônico, ações válidas).
      const plano = iaSanitizarPlano({
        nome: esqueleto.nome, descricao: esqueleto.descricao,
        etapas: esqueleto.etapas, acoes: esqueleto.acoes, formularios, subformularios,
      });
      iaUltimoUso = usoAcumulado;
      return iaEmpilharCumulativo(plano);
    }

    // Regras de CAMPO — valem tanto para o plano gerado de uma vez quanto para
    // os lotes da geração em partes. Ficam numa constante para os dois caminhos
    // usarem exatamente o mesmo texto: regra duplicada é regra que diverge.
    const IA_REGRAS_CAMPOS = `${AI_REGRAS_OPCOES}
- Campos — "tipoCampo" (códigos ACTO): 1=Label, 2=Caixa de Texto, 3=Área de Texto, 4=Checkbox, 5=Radio,
  7=Combobox (lista de opções fixas), 9=Data, 11=Arquivo, 21=Entidade de Negócio (campo de busca/vínculo a
  um cadastro já existente no ACTO, ex.: cliente, servidor, unidade — NÃO é lista de opções fixas; use 21
  em vez de 7 quando o campo referenciar um registro já cadastrado no sistema). 24=Subformulário, com
  subformTipo conforme a opção escolhida. "nome" MAIÚSCULO sem espaço/acento, prefixo por tipo
  (LBL_ TXT_ TXA_ CHK_ RAD_ CBO_ DT_ ARQ_ ENT_ SUB_), único no formulário.
- "largura" de 1 a 12 (12 = linha inteira). Máscara só em tipoCampo 2 e só quando o formato for conhecido:
  maskcpf, maskcnpj, maskcep, maskphone, maskphonecel, maskrg, masknumber, maskdecimal, maskmoney, maskdate. Senão, "".
- LABELS DE DIVISÃO (acordeon): agrupe os campos da etapa em SEÇÕES, cada uma iniciada por um Label
  (tipoCampo 1) — igual ao formulário padrão (ex.: "IDENTIFICAÇÃO DO INTERESSADO", "DADOS PESSOAIS").
  Cada Label abre uma NOVA seção do acordeon; os campos seguintes pertencem a ela até o próximo Label.
  Use quantos Labels forem necessários para organizar. "nome" do Label com prefixo LBL_ e "legenda" com o
  título da seção em MAIÚSCULAS; "largura" 12.
- CABEÇALHO E RODAPÉ PADRÃO: NÃO gere os blocos "IDENTIFICAÇÃO DO INTERESSADO" nem "REGISTRO" — todo
  formulário JÁ PARTE de um modelo padrão que traz esses blocos e suas integrações automaticamente.
  Em "campos" liste APENAS os campos específicos da etapa (que ficarão entre o cabeçalho e o rodapé).
- ENDEREÇO: NUNCA use um único campo de "endereço". Sempre que precisar de endereço, gere OBRIGATORIAMENTE
  os 8 campos distintos, TODOS, nesta ordem e com estes nomes:
  TXT_CEP (legenda "CEP", tipoCampo 2, mascara "maskcep"), TXT_TIPO_LOGRADOURO ("Tipo do Logradouro", 2),
  TXT_LOGRADOURO ("Logradouro", 2), TXT_NUMERO ("Número", 2), TXT_COMPLEMENTO ("Complemento", 2),
  TXT_BAIRRO ("Bairro", 2), TXT_CIDADE ("Cidade", 2), TXT_UF ("UF", 2). Não omita nenhum.
- LABEL: sempre adicione uma label de título no formulário quando fizer sentido. As labels sempre devem ter o atributo de acordeon no ACTO.`;

    // Contexto do pedido (carta de serviço, documento anexado, formulário de
    // referência). Repetido em toda parte da geração em partes — sem ele, um
    // lote de etapas não sabe do que o fluxo trata.
    function iaContextoPedido(desc) {
      return `${iaSubformPrompt()}

Descrição do fluxo (pedido do usuário):
${desc}
${iaCartaTexto ? '\n\nCarta de serviço "' + iaCartaNome + '" (contexto — extraia requisitos, documentos e dados relevantes):\n' + iaCartaTexto : ''}${iaDocTexto ? '\n\nInstruções do documento anexado "' + iaDocNome + '" (SIGA estas instruções ao montar o fluxo):\n' + iaDocTexto : ''}${refFormContexto('ia')}`;
    }

    // Monta o pedido do plano de fluxo.
    function iaMontarPrompt(desc) {
      return `Você é um especialista em configurar fluxos de processo no sistema ACTO.
Gere o PLANO de um fluxo completo. Sua resposta DEVE SER EXCLUSIVAMENTE um objeto JSON válido, sem markdown.

Formato do JSON:
{
  "nome": "NOME_DO_FLUXO",
  "descricao": "descrição curta",
  "etapas": ["ABERTURA", "ANÁLISE", "ENCERRAMENTO"],
  "formularios": [
    { "etapa": "ABERTURA", "nome": "FOR_ABERTURA", "descricao": "...",
      "campos": [
        { "nome": "LBL_DADOS_DO_PEDIDO", "legenda": "DADOS DO PEDIDO", "descricao": "", "tipoCampo": 1, "largura": 12, "obrigatorio": false, "mascara": "", "editavel": true },
        { "nome": "TXT_NOME", "legenda": "Nome", "descricao": "", "tipoCampo": 2, "largura": 6, "obrigatorio": true, "mascara": "", "editavel": true },
        { "nome": "LBL_DOCUMENTOS", "legenda": "DOCUMENTOS", "descricao": "", "tipoCampo": 1, "largura": 12, "obrigatorio": false, "mascara": "", "editavel": true },
        { "nome": "ARQ_ANEXO", "legenda": "Anexo", "descricao": "", "tipoCampo": 11, "largura": 12, "obrigatorio": false, "mascara": "", "editavel": true }
      ] }
  ],
  "acoes": [
    { "etapa": "ABERTURA", "acao": "AVANÇAR", "destinos": ["ANÁLISE"],
      "condicoes": [ { "etapaCampo": "ABERTURA", "campo": "TXT_NOME", "valor": "" } ] }
  ]
}

REGRAS:
- "etapas": nomes em MAIÚSCULAS, na ordem do processo. Toda etapa citada em formulários/ações deve existir aqui.
${IA_REGRAS_CAMPOS}
- "acoes": "acao" é o NOME do tipo de ação (ex.: AVANÇAR, CANCELAR, CONCLUIR, REPROVAR). "destinos" são nomes de etapas
  (vazio para ação que encerra o fluxo). "condicoes" é opcional — a ação só aparece se as condições forem satisfeitas;
  "etapaCampo" é a etapa do formulário onde está o campo, "campo" é o nome do campo, "valor" é o valor esperado.
- Cada formulário pertence a UMA etapa. Comece o formulário por um Label de título quando fizer sentido.
- OBRIGATÓRIO: gere EXATAMENTE UM formulário para CADA etapa (nunca uma etapa sem formulário,
  nunca dois formulários na mesma etapa).
- "nome" do formulário no padrão FOR_<SERVICO>_<ETAPA>, em MAIÚSCULAS sem espaço/acento (o serviço é o
  tema do fluxo; ex.: fluxo de poda de árvore, etapa ABERTURA → "FOR_PODA_ARVORE_ABERTURA").
- CAMPOS CUMULATIVOS: os campos se acumulam a cada etapa. O formulário de uma etapa deve REPETIR
  todos os campos das etapas anteriores (na mesma ordem) e ACRESCENTAR os campos específicos daquela
  etapa. Assim o formulário da última etapa contém os campos de todas as etapas.
- EDIÇÃO POR ETAPA: use "editavel" (true/false). Os campos ESPECÍFICOS da etapa nascem com "editavel": true.
  Ao REPETIR um campo de uma etapa anterior, ele DEVE vir com "editavel": false (o que foi preenchido antes
  não se edita de novo na etapa seguinte). Ou seja: um campo é editável só na etapa em que aparece pela
  primeira vez; nas seguintes, "editavel": false.

${iaContextoPedido(desc)}`;
    }

    // os 8 campos canônicos de endereço, sempre completos e nesta ordem
    function iaEnderecoCanonico(editavel) {
      const f = (nome, legenda, largura, mascara) => ({ nome, legenda, descricao: '', tipoCampo: 2, largura, obrigatorio: false, mascara: mascara || '', editavel });
      return [
        f('TXT_CEP', 'CEP', 3, 'maskcep'),
        f('TXT_TIPO_LOGRADOURO', 'Tipo do Logradouro', 3),
        f('TXT_LOGRADOURO', 'Logradouro', 6),
        f('TXT_NUMERO', 'Número', 2),
        f('TXT_COMPLEMENTO', 'Complemento', 4),
        f('TXT_BAIRRO', 'Bairro', 6),
        f('TXT_CIDADE', 'Cidade', 4),
        f('TXT_UF', 'UF', 2)
      ];
    }

    // Garante o endereço completo: se o plano tiver QUALQUER indício de endereço
    // (CEP, logradouro, "endereço"), o bloco contíguo é substituído pelos 8
    // campos canônicos — a IA costuma omitir alguns, aqui vira determinístico.
    function iaNormalizarEndereco(campos) {
      const txt = c => (String(c.nome || '') + ' ' + String(c.legenda || ''))
        .toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      const forte = c => !iaEhSubform(c) && /(\bCEP\b|LOGRADOURO|ENDERECO)/.test(txt(c));
      const addr = c => !iaEhSubform(c) && /(\bCEP\b|LOGRADOURO|ENDERECO|BAIRRO|COMPLEMENTO|MUNICIPIO|\bCIDADE\b|\bUF\b|\bESTADO\b|N[UO]?MERO)/.test(txt(c));
      const i = campos.findIndex(forte);
      if (i < 0) return campos;
      // expande o bloco contíguo de campos de endereço ao redor do indício forte
      let a = i, b = i;
      while (a - 1 >= 0 && addr(campos[a - 1])) a--;
      while (b + 1 < campos.length && addr(campos[b + 1])) b++;
      // preserva a editabilidade do bloco (etapa repetida vem editavel:false)
      const ed = campos[i].editavel === false ? false : true;
      const antes = campos.slice(0, a);
      const depois = campos.slice(b + 1);
      // se ainda sobrar endereço mais adiante (bloco não contíguo), normaliza também
      return [...antes, ...iaEnderecoCanonico(ed), ...iaNormalizarEndereco(depois)];
    }

    // saneia o plano: garante arrays, etapas únicas, e coerência etapa↔form↔ação
    function iaSanitizarPlano(p) {
      // Só o rascunho vivo tem estado no editor; um plano novo (IA/Ísis) não deve
      // falhar por causa da propagação pendente do rascunho que ele substitui.
      if (p === iaPlano) iaGuardarEditor();
      const up = s => String(s || '').trim().toUpperCase();
      const plano = {
        nome: up(p.nome) || 'FLUXO_IA',
        descricao: String(p.descricao || p.nome || '').trim(),
        subformConfig: JSON.parse(JSON.stringify(p === iaPlano ? (p.subformConfig || iaSubformConfig) : iaSubformConfig)),
        subformularios: JSON.parse(JSON.stringify(Array.isArray(p.subformularios) ? p.subformularios : [])),
        etapas: [], formularios: [], acoes: []
      };
      const novoDe = new Map();
      (Array.isArray(p.etapas) ? p.etapas : []).forEach(e => {
        const nome = up(typeof e === 'string' ? e : e?.nome);
        if (nome && !plano.etapas.includes(nome)) plano.etapas.push(nome);
      });
      if (!plano.etapas.length) plano.etapas.push('ABERTURA');
      const temEtapa = n => plano.etapas.includes(up(n));

      (Array.isArray(p.formularios) ? p.formularios : []).forEach(f => {
        const etapa = up(f.etapa);
        if (!temEtapa(etapa)) return;
        const revisado = iaEditor.formularios.get(f);
        const campos = revisado ? f.campos : iaNormalizarEndereco(
          (Array.isArray(f.campos) ? f.campos : []).filter(c => c && (c.nome || c.legenda)));
        const formulario = {
          etapa,
          nome: up(f.nome) || ('FOR_' + etapa),
          descricao: String(f.descricao || f.nome || '').trim(),
          campos
        };
        // Só estado produzido pelo editor local é reaproveitado. O JSON da IA
        // não pode injetar este snapshot nem reduzir propriedades já revisadas.
        if (revisado) iaEditor.formularios.set(formulario, revisado);
        if (iaEditor.vinculos.has(f)) iaEditor.vinculos.set(formulario, new Map(iaEditor.vinculos.get(f)));
        novoDe.set(f, formulario);
        plano.formularios.push(formulario);
      });
      // regra do projeto: sempre um formulário por etapa. Etapa sem formulário
      // no plano ganha um formulário mínimo (só o título), editável no rascunho.
      plano.etapas.forEach(et => {
        if (!plano.formularios.some(f => f.etapa === et)) {
          plano.formularios.push({
            etapa: et, nome: 'FOR_' + et.replace(/[^A-Z0-9]+/g, '_'),
            descricao: et,
            campos: [{ nome: 'LBL_' + et.replace(/[^A-Z0-9]+/g, '_'), legenda: et, descricao: '', tipoCampo: 1, largura: 12, obrigatorio: false, mascara: '' }]
          });
        }
      });
      // mantém os formulários na ordem das etapas
      plano.formularios.sort((a, b) => plano.etapas.indexOf(a.etapa) - plano.etapas.indexOf(b.etapa));
      (Array.isArray(p.acoes) ? p.acoes : []).forEach(a => {
        const etapa = up(a.etapa);
        if (!temEtapa(etapa) || !a.acao) return;
        plano.acoes.push({
          etapa,
          acao: up(a.acao),
          destinos: (Array.isArray(a.destinos) ? a.destinos : []).map(up).filter(temEtapa),
          condicoes: (Array.isArray(a.condicoes) ? a.condicoes : []).filter(c => c && c.campo).map(c => ({
            etapaCampo: up(c.etapaCampo) || etapa,
            campo: up(c.campo),
            valor: c.valor == null ? '' : String(c.valor)
          }))
        });
      });
      iaPropagarOpcoesFluxo(plano);
      iaVincularCamposPlano(plano);
      if (p === iaPlano && novoDe.has(iaEditor.ativo)) iaEditor.ativo = novoDe.get(iaEditor.ativo);
      return plano;
    }

    // Tipos de campo oferecidos no rascunho (código ACTO → rótulo)
    const IA_TIPOS = { 1: 'Label', 2: 'Texto', 3: 'Área de texto', 4: 'Checkbox', 5: 'Radio', 7: 'Combobox', 9: 'Data', 11: 'Arquivo', 21: 'Entidade de Negócio', 24: 'Subformulário' };
    const IA_MASKS = ['', 'maskcpf', 'maskcnpj', 'maskcep', 'maskphone', 'maskphonecel', 'maskrg', 'masknumber', 'maskdecimal', 'maskmoney', 'maskdate'];

    // desenha o rascunho editável a partir de iaPlano
    let iaEditKey = null;   // "fi:ci" do campo em edição (null = nenhum)
    // Etapas recolhidas no rascunho, por NOME (sobrevive ao re-render, que é
    // disparado a cada edição de campo). null = ainda não inicializado: o
    // rascunho abre com a 1ª etapa expandida e as demais recolhidas.
    let iaEtapasFechadas = null;

    // Estado do editor completo de formulário embutido nas etapas do rascunho.
    // `formularios`/`vinculos` são chaveados pelo OBJETO do formulário do plano.
    const iaEditor = { ativo: null, original: null, execPlano: null, ajuste: null, clipboard: null,
      formularios: new WeakMap(), vinculos: new WeakMap(), seq: 0 };

    // Mesma normalização que openForm faz ao carregar um formulário do ACTO.
    function normalizarCamposEditor(lista) {
      lista.forEach(c => {
        for (const k of ['propriedade', 'estilo', 'estiloConteudo']) {
          if (typeof c[k] === 'string' && c[k].trim()) {
            try { c[k] = JSON.parse(c[k]); } catch (_) { /* mantém texto */ }
          }
        }
        if (!c.estilo && typeof c.style === 'string' && c.style.trim().startsWith('{')) {
          try { c.estilo = JSON.parse(c.style); } catch (_) { /* estilo vazio */ }
        }
        ['colbsxs', 'colbssm', 'colbsmd', 'colbslg', 'colbsxl',
          'colofxs', 'colofsm', 'colofmd', 'coloflg', 'colofxl'].forEach(k => {
          if (c[k] !== undefined && c[k] !== null && c[k] !== '') {
            const n = parseInt(c[k], 10);
            if (Number.isFinite(n)) c[k] = n;
          }
        });
      });
    }

    // Cópia dos campos para o editor embutido.
    function iaClonarCamposEditor(lista) {
      return lista.map(c => {
        const copia = { ...c };
        delete copia._children;
        return JSON.parse(JSON.stringify(copia));
      });
    }

    const iaChaveCampoEditor = c => iaUP(c.nome) + '\u0001' + Number(c.tipoCampo ?? c.codCampo);

    // Linhagem só local: nunca vai no JSON da IA nem no payload ACTO. O nome
    // serve UMA vez para vincular as ocorrências; depois rename usa o ID local.
    function iaVincularCamposPlano(plano) {
      const conhecidos = new Map();
      for (const f of plano.formularios) {
        const estado = iaEditor.formularios.get(f);
        const atuais = estado ? estado.campos.filter(c => !estado.baseIds.has(c.codFormularioCampo)) : f.campos || [];
        const chaves = new Set(atuais.map(iaChaveCampoEditor));
        const vinculos = new Map([...(iaEditor.vinculos.get(f) || [])].filter(([k]) => chaves.has(k)));
        if (estado?.linhagens) estado.campos.forEach(c => {
          if (!estado.baseIds.has(c.codFormularioCampo) && estado.linhagens.has(String(c.codFormularioCampo))) {
            vinculos.set(iaChaveCampoEditor(c), estado.linhagens.get(String(c.codFormularioCampo)));
          }
        });
        iaEditor.vinculos.set(f, vinculos);
        for (const [k, id] of vinculos) {
          if (!conhecidos.has(k)) conhecidos.set(k, new Set());
          conhecidos.get(k).add(id);
        }
      }
      for (const f of plano.formularios) {
        const vinculos = iaEditor.vinculos.get(f);
        for (const c of f.campos || []) {
          const k = iaChaveCampoEditor(c);
          if (!iaUP(c.nome) || vinculos.has(k)) continue;
          const ids = conhecidos.get(k);
          const conhecido = ids?.size === 1 ? [...ids][0] : null;
          const id = conhecido && ![...vinculos.values()].includes(conhecido) ? conhecido : ++iaEditor.seq;
          vinculos.set(k, id);
          if (!ids) conhecidos.set(k, new Set([id]));
        }
      }
    }

    // Acompanha a origem de campos copiados.
    function iaLinhagensEditor(f, estado, indices) {
      if (!estado.linhagens) estado.linhagens = new Map();
      const sementes = iaEditor.vinculos.get(f);
      let i = 0;
      for (const c of estado.campos) {
        const id = String(c.codFormularioCampo);
        // O base também é editável. Seus IDs já identificam a mesma ocorrência
        // nas cópias locais; nunca o vincule por nome com um campo da etapa.
        if (estado.baseIds.has(c.codFormularioCampo)) {
          estado.linhagens.set(id, 'base:' + id);
          continue;
        }
        if (!estado.linhagens.has(id)) {
          const original = indices && f.campos[indices[i]];
          const chave = iaChaveCampoEditor(original || c);
          const semente = sementes?.get(chave);
          // Campos criados manualmente não podem roubar a identidade de outro
          // campo com o mesmo nome. Sementes só valem na primeira materialização.
          estado.linhagens.set(id, !estado.marco && semente && ![...estado.linhagens.values()].includes(semente)
            ? semente : ++iaEditor.seq);
        }
        i++;
      }
    }

    // Resume as alterações do editor embutido.
    function iaResumoEstadoEditor(f, estado) {
      f.campos = estado.campos.filter(c => !estado.baseIds.has(c.codFormularioCampo))
        .map(c => ({ ...iaCampoActoParaPlano(c), obrigatorio: String(c.mandatory) === '1' }));
      if (estado.linhagens) iaEditor.vinculos.set(f, new Map(estado.campos
        .filter(c => !estado.baseIds.has(c.codFormularioCampo))
        .map(c => [iaChaveCampoEditor(c), estado.linhagens.get(String(c.codFormularioCampo))])
        .filter(([, id]) => id != null)));
    }

    // Diff estrutural, por folha: mudar a cor não apaga fonte/padding próprios
    // da etapa seguinte. Arrays de configuração são unidades, não índices.
    function iaDeltaEditor(antes, depois, caminho = [], saida = []) {
      const objeto = x => x && typeof x === 'object' && !Array.isArray(x);
      for (const k of new Set([...Object.keys(antes || {}), ...Object.keys(depois || {})])) {
        if (['__proto__', 'constructor', 'prototype', '_children'].includes(k)) continue;
        const a = antes?.[k], b = depois?.[k], p = [...caminho, k];
        if (objeto(b) && (objeto(a) || a == null)) iaDeltaEditor(a || {}, b, p, saida);
        else if (JSON.stringify(a) !== JSON.stringify(b)) saida.push({ p, valor: b, remover: !Object.hasOwn(depois || {}, k) });
      }
      return saida;
    }

    // applyField espelha defaults do painel até quando só a legenda mudou.
    // Compare o significado, não diferenças de representação (3/1 habilitado,
    // propriedade ausente/zero), senão abrir um campo destrava os posteriores.
    function iaConfigComparavel(c) {
      const r = iaClonarCamposEditor([c])[0];
      for (const k of ['codFormulario', 'codFormularioCampo', 'codFormularioCampoPai',
        'ordenacao', 'campoAlterado', 'actualSpan', 'actualOffset', 'codFonte']) delete r[k];
      for (const k of ['descricao', 'legendaPortal', 'dicaContexto', 'dicaContextoPortal']) r[k] = r[k] || '';
      for (const k of ['alteraLegendaPortal', 'sobrescrever', 'atualizaVoltar', 'alteraDicaContextoPortal',
        'condEdicao', 'invisivelActo', 'invisivelPortal', 'bordaPdf', 'quebraPagPdf']) r[k] = Number(r[k]) || 0;
      r.habilitado = Number(r.habilitado) === 0 ? 0 : 1;
      for (const k of ['habilitadoActo', 'habilitadoPortal']) r[k] = r[k] == null ? r.habilitado : Number(r[k]);
      r.mandatory = String(c.mandatory) === '1' ? '1' : '0';
      for (const k of ['mandatoryActo', 'mandatoryPortal']) r[k] = r[k] == null ? Number(r.mandatory) : Number(r[k]);
      r.ocultarPdf = String(r.ocultarPdf || '0');
      const prop = r.propriedade && typeof r.propriedade === 'object' && !Array.isArray(r.propriedade) ? r.propriedade : {};
      r.condEdicao = parseInt(prop.condicaoEdicao ?? r.condEdicao, 10) || 0;
      const invisivel = parseInt(prop.invisivel, 10) || 0;
      r.invisivelActo = Number(!!(invisivel & 1) || !!r.invisivelActo);
      r.invisivelPortal = Number(!!(invisivel & 2) || !!r.invisivelPortal);
      r.bordaPdf = Number(flag(c.bordaPdf) || flag(prop.bordaPdf));
      r.espessura = Number(c.espessura || prop.espessura) || 1;
      if (!r.propriedade || (typeof r.propriedade === 'object' && !Array.isArray(r.propriedade))) {
        r.propriedade = { txtCampoVazio: '', condicaoEdicao: r.condEdicao, invisivel: r.invisivelActo | (r.invisivelPortal << 1),
          ...(r.codCampo !== 9 ? { bordaPdf: r.bordaPdf, espessura: r.espessura } : {}), ...r.propriedade };
        r.propriedade.txtCampoVazio = r.propriedade.txtCampoVazio ?? '';
        r.propriedade.condicaoEdicao = r.condEdicao;
        r.propriedade.invisivel = r.invisivelActo | (r.invisivelPortal << 1);
        if (r.codCampo !== 9) {
          r.propriedade.bordaPdf = r.bordaPdf;
          r.propriedade.espessura = r.espessura;
        }
      }
      return r;
    }

    // Ordena os campos respeitando seções.
    function iaOrdemEditor(lista) {
      const filhos = new Map();
      lista.forEach(c => {
        const p = String(c.codFormularioCampoPai || 0);
        if (!filhos.has(p)) filhos.set(p, []);
        filhos.get(p).push(c);
      });
      const ids = new Set(lista.map(c => String(c.codFormularioCampo))), visitados = new Set(), ordem = [];
      const visitar = p => (filhos.get(p) || []).slice().sort((a, b) => Number(a.ordenacao || 0) - Number(b.ordenacao || 0)).forEach(c => {
        if (visitados.has(c)) return;
        visitados.add(c); ordem.push(c); visitar(String(c.codFormularioCampo));
      });
      [...filhos.keys()].filter(p => p === '0' || !ids.has(p))
        .sort((a, b) => Number(a) - Number(b)).forEach(visitar);
      lista.filter(c => !visitados.has(c)).forEach(c => ordem.push(c));
      return ordem;
    }

    // Atualiza IDs nas configurações copiadas.
    function iaRemapearConfig(valor, mapa, chave = '', idsOrigem) {
      if (chave === 'propriedade' && typeof valor === 'string' && valor.trim()) {
        let prop;
        try { prop = JSON.parse(valor); } catch (_) { return valor; }
        return JSON.stringify(iaRemapearConfig(prop, mapa, '', idsOrigem));
      }
      if (Array.isArray(valor)) return valor.map(v => iaRemapearConfig(v, mapa, chave, idsOrigem));
      if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor)
        .filter(([k]) => !['__proto__', 'constructor', 'prototype', '_children'].includes(k))
        .map(([k, v]) => [k, iaRemapearConfig(v, mapa, k, idsOrigem)]));
      const referencia = id => {
        if (idsOrigem?.has(id) && !mapa.has(id)) throw new Error('Uma configuração referencia um campo que não existe nos formulários seguintes. Use um campo herdado ou remova essa referência e guarde novamente.');
        return mapa.has(id) ? mapa.get(id) : id;
      };
      if (/^codFormularioCampo/.test(chave)) {
        const novo = referencia(String(valor));
        return mapa.has(String(valor)) ? novo : valor;
      }
      if (chave === 'formula' && typeof valor === 'string') return valor.replace(/\{([^{}]+)\}/g,
        (t, id) => '{' + referencia(id) + '}');
      return valor;
    }

    // Aplica diferenças em campos relacionados.
    function iaAplicarDeltaEditor(destino, deltas, mapa, idsOrigem) {
      for (const d of deltas) {
        if (['opcoes', 'codFonte'].includes(d.p[0])) continue;
        let obj = destino;
        d.p.slice(0, -1).forEach(k => {
          if (!obj[k] || typeof obj[k] !== 'object' || Array.isArray(obj[k])) obj[k] = {};
          obj = obj[k];
        });
        const k = d.p.at(-1);
        if (d.remover) delete obj[k];
        else obj[k] = iaRemapearConfig(d.valor, mapa, k, idsOrigem);
      }
      destino.campoAlterado = true;
    }

    // Copia itens de lista entre campos.
    function iaCopiarItensEditor(destino, origem) {
      if (campoTemFonteExterna(origem)) return;
      const anteriores = campoTemFonteExterna(destino) ? [] : destino.opcoes || [];
      aplicarItensInternos(destino, JSON.parse(JSON.stringify(origem.opcoes || [])).map(o => {
        const candidatos = anteriores.filter(a => a.descricao === o.descricao && a.valor === o.valor);
        const anterior = candidatos.length === 1 ? candidatos[0] : {};
        return { ...o, id: anterior.id, codFonte: anterior.codFonte || 0 };
      }));
    }

    // Propaga edições do formulário para o plano.
    function iaPropagarRascunho(f, estado) {
      const fi = iaPlano?.formularios.indexOf(f) ?? -1;
      // Vale também ao editar um fluxo existente: os IDs reais do ACTO entram
      // nas linhagens e os campos herdados nascem com ID temporário, que o
      // Atualizar trata como inclusão (mesmo caminho dos campos "iaDraft_").
      if (fi < 0 || !estado.marco || iaExecLedger?.plano) return;
      iaLinhagensEditor(f, estado);
      const antes = estado.marco, atuais = estado.campos;
      const id = c => estado.linhagens.get(String(c.codFormularioCampo));
      const antigos = new Map(antes.map(c => [id(c), c]));
      const novos = new Map(atuais.map(c => [id(c), c]));
      const excluidos = new Set([...antigos.keys()].filter(k => !novos.has(k)));
      const incluidos = new Set([...novos.keys()].filter(k => !antigos.has(k)));
      const deltas = new Map([...novos].filter(([k]) => antigos.has(k)).map(([k, c]) =>
        [k, iaDeltaEditor(iaConfigComparavel(antigos.get(k)), iaConfigComparavel(c))]));
      const layout = incluidos.size || excluidos.size || [...novos].some(([k, c]) => antigos.has(k) &&
        (String(c.codFormularioCampoPai) !== String(antigos.get(k).codFormularioCampoPai) || c.ordenacao !== antigos.get(k).ordenacao));
      if (!layout && ![...deltas.values()].some(ds => ds.length)) return;

      // Remover um contêiner não deve apagar filhos exclusivos de outra etapa.
      const repararPais = (lista, removidos) => lista.forEach(c => {
        const vistos = new Set();
        while (removidos.has(String(c.codFormularioCampoPai)) && !vistos.has(String(c.codFormularioCampoPai))) {
          vistos.add(String(c.codFormularioCampoPai));
          c.codFormularioCampoPai = removidos.get(String(c.codFormularioCampoPai)).codFormularioCampoPai || 0;
        }
      });
      repararPais(atuais, new Map([...excluidos].map(k => [String(antigos.get(k).codFormularioCampo), antigos.get(k)])));
      const ordemOrigem = iaOrdemEditor(atuais);
      const destinos = [];
      for (const posterior of iaPlano.formularios.slice(fi + 1)) {
        const alvo = iaPrepararEditor(posterior);
        iaLinhagensEditor(posterior, alvo);
        const copia = { ...alvo, campos: iaClonarCamposEditor(alvo.campos), baseIds: new Set(alvo.baseIds), linhagens: new Map(alvo.linhagens),
          idsExcluidos: new Set(alvo.idsExcluidos || []) };
        const porVinculo = new Map(copia.campos.map(c => [copia.linhagens.get(String(c.codFormularioCampo)), c]));
        const removidos = new Map(copia.campos.filter(c => excluidos.has(copia.linhagens.get(String(c.codFormularioCampo))))
          .map(c => [String(c.codFormularioCampo), c]));
        copia.campos = copia.campos.filter(c => !removidos.has(String(c.codFormularioCampo)));
        removidos.forEach((_, id) => copia.idsExcluidos.add(id));
        repararPais(copia.campos, removidos);
        for (const k of incluidos) {
          if (porVinculo.has(k)) continue;
          const c = iaClonarCamposEditor([novos.get(k)])[0];
          c.codFormulario = 0;
          c.codFormularioCampo = 'iaHerdado_' + (++iaEditor.seq);
          c.habilitado = c.habilitadoActo = c.habilitadoPortal = 0;
          c.codFonte = 0;
          if (Array.isArray(c.opcoes) && !campoTemFonteExterna(c)) {
            c.opcoes = []; iaCopiarItensEditor(c, novos.get(k));
          }
          copia.campos.push(c); porVinculo.set(k, c);
          copia.linhagens.set(String(c.codFormularioCampo), k);
        }
        const mapa = new Map();
        atuais.forEach(c => {
          const d = porVinculo.get(id(c));
          if (d) mapa.set(String(c.codFormularioCampo), d.codFormularioCampo);
        });
        // Seções virtuais têm numeração LOCAL. Mapeia pelos campos já herdados,
        // nunca supondo que o pai "2" tem o mesmo significado em outro form.
        const pais = new Map(), idsOrigem = new Set(atuais.map(c => String(c.codFormularioCampo)));
        antigos.forEach((c, k) => {
          const d = porVinculo.get(k), p = String(c.codFormularioCampoPai || 0);
          if (d && !incluidos.has(k) && !idsOrigem.has(p) && !pais.has(p)) pais.set(p, d.codFormularioCampoPai || 0);
        });
        let proxPai = Math.max(0, ...copia.campos.map(c => Number(c.codFormularioCampoPai) || 0));
        const paiDestino = c => {
          const p = String(c.codFormularioCampoPai || 0);
          if (p === '0') return 0;
          if (mapa.has(p)) return mapa.get(p);
          if (!pais.has(p)) pais.set(p, ++proxPai);
          return pais.get(p);
        };
        for (const [k, c] of novos) {
          const d = porVinculo.get(k);
          if (!d) continue; // não inventa ocorrência de campo antigo ausente
          const ds = deltas.get(k) || [];
          if (incluidos.has(k)) Object.assign(d, iaRemapearConfig(d, mapa, '', idsOrigem));
          if (ds.some(x => x.p[0] === 'opcoes')) iaCopiarItensEditor(d, c);
          if (!incluidos.has(k)) iaAplicarDeltaEditor(d, ds, mapa, idsOrigem);
          if (incluidos.has(k) || String(c.codFormularioCampoPai) !== String(antigos.get(k)?.codFormularioCampoPai)) {
            d.codFormularioCampoPai = paiDestino(c);
          }
        }
        const nomes = copia.campos.map(c => iaUP(c.nome));
        if (new Set(nomes).size !== nomes.length) {
          throw new Error('Não foi possível propagar para "' + posterior.nome + '": o nome já existe. Use um nome único e guarde novamente; os formulários seguintes foram mantidos.');
        }
        if (layout) {
          // Reordena só os slots herdados; controles exclusivos mantêm sua ordem
          // relativa. Novos ficam junto dos seus irmãos, antes do rodapé do base.
          let lista = iaOrdemEditor(copia.campos.filter(c => !incluidos.has(copia.linhagens.get(String(c.codFormularioCampo)))));
          const projetados = ordemOrigem.map(c => porVinculo.get(id(c))).filter(c => c && !removidos.has(String(c.codFormularioCampo)));
          for (const c of projetados.filter(c => incluidos.has(copia.linhagens.get(String(c.codFormularioCampo))))) {
            const i = projetados.indexOf(c);
            const prox = projetados.slice(i + 1).find(d => lista.includes(d));
            const ant = projetados.slice(0, i).reverse().find(d => lista.includes(d));
            const rodape = lista.findIndex(d => copia.baseIds.has(d.codFormularioCampo) && iaUP(d.nome) === 'LBL_REGISTRO');
            lista.splice(prox ? lista.indexOf(prox) : ant ? lista.indexOf(ant) + 1 : rodape >= 0 ? rodape : lista.length, 0, c);
          }
          const herdados = new Set(projetados), ordenados = projetados.slice();
          lista = lista.map(c => herdados.has(c) ? ordenados.shift() : c);
          const contagem = new Map();
          lista.forEach(c => {
            const p = String(c.codFormularioCampoPai || 0), n = (contagem.get(p) || 0) + 1;
            contagem.set(p, n); c.ordenacao = n;
          });
          copia.campos = lista;
          if (!lista.some(c => !c.codFormularioCampoPai)) iaRenumerarSecoes(lista);
        }
        copia.selecionado = null; copia.selecao = []; copia.clipboard = null;
        copia.marco = iaClonarCamposEditor(copia.campos);
        destinos.push([posterior, copia]);
      }
      for (const [posterior, copia] of destinos) {
        iaEditor.formularios.set(posterior, copia);
        iaResumoEstadoEditor(posterior, copia);
      }
      if (!estado.idsExcluidos) estado.idsExcluidos = new Set();
      excluidos.forEach(k => estado.idsExcluidos.add(String(antigos.get(k).codFormularioCampo)));
      for (const form of [f, ...destinos.map(([p]) => p)]) {
        const local = iaEditor.formularios.get(form);
        for (const [k, c] of novos) {
          const a = antigos.get(k);
          const d = local.campos.find(d => local.linhagens.get(String(d.codFormularioCampo)) === k);
          if (!a || !d || a.nome === d.nome) continue;
          for (const acao of iaPlano.acoes || []) for (const cond of acao.condicoes || []) {
            if (iaUP(cond.etapaCampo) === iaUP(form.etapa) && iaUP(cond.campo) === iaUP(a.nome)) cond.campo = d.nome;
          }
        }
      }
    }

    // Confere referências antes de executar.
    function iaValidarReferenciasEditor(plano) {
      for (const f of plano.formularios) {
        const estado = iaEditor.formularios.get(f);
        const excluidos = estado?.idsExcluidos || new Set();
        const referenciaExcluida = (v, k = '') => {
          if (k === 'propriedade' && typeof v === 'string') {
            try { return referenciaExcluida(JSON.parse(v)); } catch (_) { return false; }
          }
          if (v && typeof v === 'object') return Object.entries(v).some(([k, x]) => k !== '_children' && referenciaExcluida(x, k));
          if (/^codFormularioCampo/.test(k)) return excluidos.has(String(v));
          return k === 'formula' && typeof v === 'string' && [...v.matchAll(/\{([^{}]+)\}/g)].some(m => excluidos.has(m[1]));
        };
        for (const c of estado?.campos || []) {
          if (referenciaExcluida(c)) throw new Error('O campo "' + c.nome + '" de "' + f.nome +
            '" ainda referencia um campo excluído. Ajuste sua fórmula/configuração antes de criar o fluxo.');
        }
      }
      for (const a of plano.acoes || []) for (const c of a.condicoes || []) {
        const f = plano.formularios.find(f => iaUP(f.etapa) === iaUP(c.etapaCampo));
        const lista = iaEditor.formularios.get(f)?.campos || f?.campos || [];
        if (!lista.some(x => iaUP(x.nome) === iaUP(c.campo))) throw new Error('A condição da ação "' + a.acao +
          '" referencia "' + c.campo + '", que não está mais no formulário. Revise a condição antes de criar o fluxo.');
      }
    }

    // Chave de campo de lista compartilhado.
    function iaChaveOpcoesFluxo(c) {
      return c && iaUP(c.nome) && [5, 7].includes(Number(c.tipoCampo))
        ? iaUP(c.nome) + '\u0001' + Number(c.tipoCampo) : '';
    }

    // Assinatura das opções para comparação.
    function iaAssinaturaOpcoes(c) {
      return Array.isArray(c?.opcoes) ? JSON.stringify(c.opcoes.map(o =>
        typeof o === 'string' ? [o, o] : [o.descricao, o.valor ?? o.descricao])) : null;
    }

    // Identidade exata nome+tipo, nunca legenda/tipo sozinho. No ajuste, uma
    // mudança única vence ecos antigos; listas diferentes já intencionais ficam
    // locais. Duas mudanças conflitantes não elegem uma vencedora arbitrária.
    function iaPropagarOpcoesFluxo(plano, anterior) {
      const grupos = new Map();
      for (const f of plano.formularios || []) {
        const candidatos = (anterior?.formularios || []).filter(a => iaUP(a.etapa) === iaUP(f.etapa) || iaUP(a.nome) === iaUP(f.nome));
        const antes = candidatos.length === 1 ? candidatos[0] : null;
        const enviados = anterior && iaEditor.ajuste?.plano === anterior ? iaEditor.ajuste.formularios.get(antes) : null;
        const resumos = enviados || antes?.campos || [];
        const estado = iaEditor.formularios.get(antes || f);
        f.campos = (f.campos || []).map(c => {
          const chave = iaChaveOpcoesFluxo(c);
          if (!chave) return c;
          aiValidarOpcoes(c);
          const copia = JSON.parse(JSON.stringify(c));
          const prevs = resumos.filter(a => iaChaveOpcoesFluxo(a) === chave);
          const prev = prevs.length === 1 ? prevs[0] : null;
          const locais = (estado?.campos || []).filter(a => !estado.baseIds.has(a.codFormularioCampo)
            && iaUP(a.nome) === iaUP(c.nome) && Number(a.codCampo) === Number(c.tipoCampo));
          const local = locais.length === 1 ? locais[0] : null;
          const atual = local ? aiResumoOpcoes(local) : c;
          if (!anterior && local) {
            delete copia.opcoes;
            Object.assign(copia, aiResumoOpcoes(local));
          }
          const entrada = { c: copia, prev, atual, local, f };
          if (!grupos.has(chave)) grupos.set(chave, []);
          grupos.get(chave).push(entrada);
          return copia;
        });
      }
      for (const grupo of grupos.values()) {
        // Nomes duplicados dentro de um formulário não têm identidade segura.
        if (new Set(grupo.map(e => e.f)).size !== grupo.length) continue;
        const explicitos = grupo.filter(e => Array.isArray(e.c.opcoes));
        const mudancas = explicitos.filter(e => iaAssinaturaOpcoes(e.c) !== iaAssinaturaOpcoes(e.prev));
        const fontes = anterior ? mudancas : explicitos.filter(e => !campoTemFonteExterna(e.atual));
        if (!fontes.length) continue;
        if (anterior && new Set(fontes.map(e => iaAssinaturaOpcoes(e.c))).size !== 1) continue;
        const fonte = fontes[0], assinatura = iaAssinaturaOpcoes(fonte.c);
        for (const e of grupo) {
          if (e === fonte) continue;
          const propria = iaAssinaturaOpcoes(e.c), previa = iaAssinaturaOpcoes(e.prev);
          if (campoTemFonteExterna(e.atual) || (e.prev && campoTemFonteExterna(e.prev))) continue;
          if (!anterior) {
            if (propria !== null || e.local) continue;
          } else {
            if (propria !== null && propria !== previa && propria !== assinatura) continue;
            if (previa !== null && previa !== iaAssinaturaOpcoes(fonte.prev) && previa !== assinatura) continue;
            // Um snapshot alterado manualmente depois do prompt não é eco da IA.
            if (e.local && iaAssinaturaOpcoes(e.atual) !== previa) continue;
          }
          e.c.opcoes = JSON.parse(JSON.stringify(fonte.c.opcoes));
        }
      }
      return plano;
    }

    // O contrato do plano identifica formulário por etapa/nome e campo por nome
    // único DENTRO dele. Nunca aproximar por legenda/posição: seriam outros dados.
    // O snapshot permanece local; a resposta só pode alterar as chaves do resumo.
    function iaReconciliarAjuste(novo) {
      iaGuardarEditor();
      if (!novo || !Array.isArray(novo.etapas) || !Array.isArray(novo.formularios)) {
        throw new Error('A resposta não contém o plano completo. O rascunho foi mantido; peça o JSON completo.');
      }
      const anteriores = iaPlano?.formularios || [];
      const usados = new Set(), pendentes = [];
      const falhar = () => { throw new Error('A resposta tem nomes de formulário/etapa ou campo ambíguos. O rascunho foi mantido; mantenha os nomes únicos do plano ao pedir o ajuste.'); };
      const unicos = (lista, chave) => {
        const vistos = new Set();
        lista.forEach(x => {
          const k = iaUP(x?.[chave]);
          if (!k || vistos.has(k)) falhar();
          vistos.add(k);
        });
      };
      unicos(novo.formularios, 'etapa');
      novo = iaPropagarOpcoesFluxo(JSON.parse(JSON.stringify(novo)), iaPlano);
      const formularios = novo.formularios.map(f => {
        const candidatos = anteriores.filter(a => iaUP(a.etapa) === iaUP(f.etapa) || iaUP(a.nome) === iaUP(f.nome));
        if (candidatos.length > 1) falhar();
        const anterior = candidatos[0];
        if (anterior && usados.has(anterior)) falhar();
        if (anterior) usados.add(anterior);
        // Também os formulários ainda não abertos precisam preservar opções
        // omitidas no ajuste; o plano puro não pode substituir seu estado inteiro.
        const estado = anterior && iaPrepararEditor(anterior);
        if (!estado) return f;
        if (!Array.isArray(f.campos)) falhar();
        unicos(anterior.campos, 'nome'); unicos(f.campos, 'nome');
        const locais = estado.campos.filter(c => !estado.baseIds.has(c.codFormularioCampo));
        const porNome = new Map(locais.map(c => [iaUP(c.nome), c]));
        const enviado = iaEditor.ajuste?.plano === iaPlano
          ? iaEditor.ajuste.formularios.get(anterior) : null;
        const resumos = new Map((enviado || anterior.campos).map(c => [iaUP(c.nome), c]));
        const nomes = new Set(estado.campos.map(c => iaUP(c.nome)));
        const ids = new Set(estado.campos.map(c => String(c.codFormularioCampo)));
        let seq = 0;
        const revisados = f.campos.map((item, i) => {
          const local = porNome.get(iaUP(item.nome));
          const resumo = resumos.get(iaUP(item.nome)) || {};
          let campo;
          if (!local) {
            // Renomear sem identidade é remoção + inclusão, não um casamento
            // adivinhado. O prompt pede conservar nome e mudar a legenda.
            campo = iaCriarCampoLocal(item, nomes, i + 1);
            do { campo.codFormularioCampo = 'iaAjuste_' + (++seq); }
            while (ids.has(campo.codFormularioCampo));
            ids.add(campo.codFormularioCampo);
          } else {
            campo = iaClonarCamposEditor([local])[0];
            const mudou = k => Object.hasOwn(item, k) && String(item[k]) !== String(resumo[k]);
            if (mudou('tipoCampo')) {
              const tipo = Number(item.tipoCampo);
              if (!CTRL_TYPES.some(t => t.cod === tipo)) {
                throw new Error('Tipo de campo desconhecido no ajuste. O rascunho foi mantido; revise tipoCampo.');
              }
              // Troca de tipo reinicia apenas os atributos específicos dele.
              const comuns = [...Object.keys(novoCampoActo(0)), 'dicaContexto', 'dicaContextoPortal',
                'alteraDicaContextoPortal', 'legendaPortal', 'alteraLegendaPortal'];
              const convertido = novoCampoActo(tipo);
              comuns.forEach(k => { if (Object.hasOwn(campo, k)) convertido[k] = campo[k]; });
              // Visibilidade/condição de edição são comuns; fórmula, validação e
              // demais propriedades do tipo anterior não valem para o novo tipo.
              normalizarCamposEditor([convertido]);
              for (const k of ['invisivel', 'condicaoEdicao', 'txtCampoVazio']) {
                if (campo.propriedade && Object.hasOwn(campo.propriedade, k)) {
                  (convertido.propriedade || (convertido.propriedade = {}))[k] = campo.propriedade[k];
                }
              }
              convertido.codCampo = tipo;
              campo = convertido;
            }
            for (const k of ['legenda', 'descricao']) if (mudou(k)) campo[k] = String(item[k] ?? '');
            if (mudou('largura')) {
              const w = Math.min(12, Math.max(1, parseInt(item.largura, 10) || 12));
              for (const k of ['colbsxs', 'colbssm', 'colbsmd', 'colbslg', 'colbsxl']) campo[k] = w;
            }
            if (mudou('obrigatorio')) {
              const obrigatorio = item.obrigatorio === true || Number(item.obrigatorio) === 1;
              campo.mandatory = obrigatorio ? '1' : '0';
              campo.mandatoryActo = campo.mandatoryPortal = obrigatorio ? 1 : 0;
            }
            if (mudou('editavel')) {
              campo.habilitado = item.editavel === false || item.editavel === 0 || item.editavel === '0' ? 0 : 1;
              campo.habilitadoActo = campo.habilitadoPortal = campo.habilitado;
            }
            if (mudou('mascara') && campo.codCampo === 2) campo.mask = String(item.mascara || '0');
            if (iaEhSubform(campo)) {
              if (mudou('subformTipo')) campo.subformTipo = String(item.subformTipo || '').trim().toUpperCase();
              if (mudou('codFormularioSub')) campo.codFormularioSub = Number(item.codFormularioSub) || 0;
            }
            aiAplicarOpcoes(campo, item, resumo);
          }
          return campo;
        });
        // Sem mudança na sequência, nem a árvore/ordem/offsets locais são tocados.
        // Em inclusão/exclusão/reordenação, os controles ocupam os slots de etapa;
        // cabeçalho e rodapé locais não são reconstruídos a partir do base global.
        const idsRevisados = new Set(revisados.map(c => c.codFormularioCampo));
        const mantidos = locais.filter(c => idsRevisados.has(c.codFormularioCampo));
        const ordemRecebida = revisados.filter(c => porNome.has(iaUP(c.nome)));
        const mesmaOrdem = mantidos.every((c, i) => c.codFormularioCampo === ordemRecebida[i]?.codFormularioCampo);
        const lista = [];
        let ri = 0;
        const ultimo = estado.campos.findLastIndex(c => !estado.baseIds.has(c.codFormularioCampo));
        const rodapeId = iaBase.campos[iaBaseRegistroIdx()]?.codFormularioCampo;
        const restantes = () => {
          while (ri < revisados.length) {
            const r = revisados[ri++];
            if (!mesmaOrdem || !porNome.has(iaUP(r.nome))) {
              r.codFormularioCampoPai = revisados[ri - 2]?.codFormularioCampoPai
                ?? (Math.max(0, ...estado.campos.map(c => Number(c.codFormularioCampoPai) || 0)) + 1);
              r.ordenacao = Math.max(0, ...lista.filter(x => x.codFormularioCampoPai === r.codFormularioCampoPai).map(x => Number(x.ordenacao) || 0)) + 1;
            }
            lista.push(r);
          }
        };
        estado.campos.forEach((c, i) => {
          if (ultimo < 0 && c.codFormularioCampo === rodapeId) restantes();
          if (estado.baseIds.has(c.codFormularioCampo)) lista.push(iaClonarCamposEditor([c])[0]);
          else if (ri < revisados.length) {
            const r = revisados[ri++];
            if (!mesmaOrdem || !porNome.has(iaUP(r.nome))) {
              r.codFormularioCampoPai = c.codFormularioCampoPai;
              r.ordenacao = c.ordenacao;
            }
            lista.push(r);
          }
          if (i === ultimo) restantes();
        });
        restantes();
        // Inserção no meio não pode empatar a ordem com o campo seguinte. Só
        // desloca os irmãos afetados, sem renumerar toda a árvore local.
        lista.forEach((c, i) => {
          if (estado.baseIds.has(c.codFormularioCampo) || porNome.has(iaUP(c.nome))) return;
          const anteriores = lista.slice(0, i).filter(x => x.codFormularioCampoPai === c.codFormularioCampoPai);
          if (anteriores.length) c.ordenacao = Number(anteriores.at(-1).ordenacao) + 1;
          let ordem = Number(c.ordenacao) || 1;
          for (const irmao of lista.slice(i + 1).filter(x => x.codFormularioCampoPai === c.codFormularioCampoPai)) {
            if (Number(irmao.ordenacao) <= ordem) irmao.ordenacao = ordem + 1;
            ordem = Number(irmao.ordenacao);
          }
        });
        const formulario = { ...f, campos: revisados.map(c => ({ ...iaCampoActoParaPlano(c), obrigatorio: String(c.mandatory) === '1' })) };
        pendentes.push([formulario, {
          ...estado, campos: lista, baseIds: new Set(estado.baseIds),
          linhagens: new Map(estado.linhagens || []), marco: null,
          selecionado: null, selecao: [], clipboard: null
        }]);
        return formulario;
      });
      // Só publica snapshots depois de validar TODOS os formulários. O sanitizador
      // reconhece estes objetos locais e não regenera os campos/endereço revisados.
      pendentes.forEach(([f, estado]) => iaEditor.formularios.set(f, estado));
      const plano = iaSanitizarPlano({ ...novo, formularios,
        subformularios: Object.hasOwn(novo, 'subformularios') ? novo.subformularios : iaPlano.subformularios });
      plano.subformConfig = JSON.parse(JSON.stringify(iaPlano.subformConfig || iaSubformConfig));
      iaEditor.ajuste = null;
      return plano;
    }

    // Prepara o estado do editor embutido.
    function iaPrepararEditor(f) {
      let estado = iaEditor.formularios.get(f);
      if (estado) {
        normalizarCamposEditor(estado.campos);
        return estado;
      }
      const pulados = [];
      const usados = new Set();
      const indices = [];
      const lista = iaModoEdicao
        ? f.campos.map((c, i) => iaCriarCampoLocal(c, usados, i + 1))
        : iaCamposComBase(f.campos, pulados, indices);
      const baseIds = new Set(iaModoEdicao ? [] : iaBase.campos.map(c => c.codFormularioCampo));
      // IDs temporários precisam ser únicos: o gerador pode montar dois
      // controles do mesmo tipo no mesmo milissegundo, antes de abrir o canvas.
      lista.forEach((c, i) => {
        if (!baseIds.has(c.codFormularioCampo)) c.codFormularioCampo = 'iaDraft_' + i;
      });
      normalizarCamposEditor(lista);
      estado = { campos: lista, baseIds, pulados, selecionado: null, selecao: [], clipboard: null };
      iaLinhagensEditor(f, estado, iaModoEdicao ? null : indices);
      iaEditor.formularios.set(f, estado);
      return estado;
    }

    // Guarda as edições do editor embutido.
    function iaGuardarEditor() {
      const f = iaEditor.ativo;
      if (!f) return;
      if (selCampo) applyField(); // inclui o input ainda focado, antes da troca
      const estado = iaEditor.formularios.get(f);
      estado.campos = campos;
      estado.selecionado = selCampo;
      estado.selecao = selCampos;
      estado.clipboard = campoClipboard;
      try {
        iaPropagarRascunho(f, estado);
        estado.marco = iaClonarCamposEditor(estado.campos);
        if (iaEditor.erroPropagacao) hideErr('canvasErr');
        iaEditor.erroPropagacao = '';
      } catch (e) {
        iaEditor.erroPropagacao = e.message;
        showErr('canvasErr', e.message);
        throw e;
      }
      // O resumo continua servindo aos prompts/condições. A gravação usa o
      // snapshot COMPLETO, nunca esta representação reduzida.
      iaResumoEstadoEditor(f, estado);
      iaAutosaveAgendar();
    }

    // Devolve o #screenEditor ao lugar original e restaura o estado do editor
    // principal. Retorna false (e mantém o editor) se a propagação falhar,
    // salvo `forcar`, usado quando o rascunho está sendo descartado/trocado.
    function iaSoltarEditor(forcar) {
      if (!iaEditor.original) return;
      try { iaGuardarEditor(); } catch (_) { if (!forcar) return false; }
      const o = iaEditor.original, el = $('screenEditor');
      o.parent.insertBefore(el, o.next);
      el.style.display = o.display;
      ({ formRaw, campos, rows, selCampo, selCampos, selFluxo, selEtapa, campoClipboard } = o);
      $('edTopTitle').textContent = o.titulo;
      $('canvasTitle').textContent = o.canvasTitulo;
      $('btnSave').innerHTML = o.salvarHtml;
      $('btnSave').disabled = o.salvarDisabled;
      iaEditor.ativo = null;
      iaEditor.original = null;
      document.body.classList.remove('ia-editor-ativo');
      copDestinoEditorRascunho(false);
      renderCtrlBar();
      renderCanvas();
      if (selCampo) fillProps(selCampo); else clearProps();
    }

    // Abre o editor de um formulário do plano.
    function iaAbrirEditor(fi) {
      const f = iaPlano?.formularios[fi], slot = $('iaEditorSlot' + fi);
      if (!f || !slot) return;
      if ((iaExecLedger?.codFluxo != null || iaExecLedger?.fluxoIncerto) && iaEditor.execPlano === iaPlano) {
        $('iaStatus2').textContent = 'A criação já começou. Use o acompanhamento para retomar; os formulários já criados são mantidos.';
        return;
      }
      try { iaGuardarEditor(); } catch (_) { return; }
      if (!iaEditor.original) {
        const el = $('screenEditor');
        iaEditor.original = {
          parent: el.parentNode, next: el.nextSibling, display: el.style.display,
          formRaw, campos, rows, selCampo, selCampos, selFluxo, selEtapa, campoClipboard,
          titulo: $('edTopTitle').textContent, canvasTitulo: $('canvasTitle').textContent,
          salvarHtml: $('btnSave').innerHTML, salvarDisabled: $('btnSave').disabled
        };
      }
      const estado = iaPrepararEditor(f);
      iaLinhagensEditor(f, estado);
      estado.marco = iaClonarCamposEditor(estado.campos);
      iaEditor.ativo = f;
      formRaw = { codFormulario: 0, nome: f.nome, descricao: f.descricao };
      selFluxo = null; selEtapa = null;
      campos = estado.campos;
      selCampo = estado.selecionado; selCampos = estado.selecao;
      campoClipboard = iaEditor.clipboard?.campos || estado.clipboard;
      buildTree();
      slot.appendChild($('screenEditor')); // move o DOM, não clona nem recria controles
      $('screenEditor').style.display = 'flex';
      document.body.classList.add('ia-editor-ativo');
      $('edTopTitle').textContent = 'Rascunho · ' + f.nome;
      $('canvasTitle').textContent = f.nome;
      $('btnSave').textContent = 'Guardar no rascunho';
      $('btnSave').disabled = false;
      hideErr('canvasErr');
      renderCtrlBar();
      renderCanvas();
      if (selCampo) fillProps(selCampo); else clearProps();
      iaGuardarEditor();
      copDestinoEditorRascunho(true);
    }

    // O painel da Ísis acompanha o editor embutido: com ele aberto o pedido é
    // sobre os campos do formulário do rascunho; ao fechar, volta ao plano.
    // `baseCopiada` cai porque o prompt base (modo colar) muda junto.
    function copDestinoEditorRascunho(aberto) {
      const novo = aberto ? 'form' : (iaPlano ? 'p2' : 'p1');
      if (cop.destino === novo) return;
      cop.destino = novo;
      cop.baseCopiada = false;
      copPintarDestino();
    }

    // Campos de um formulário do plano para gravar no ACTO: o snapshot COMPLETO
    // do editor quando houve revisão; senão, o resumo do plano sobre o base.
    function iaCamposFormularioPlano(f, removidos, pulados) {
      const estado = iaEditor.formularios.get(f);
      if (!estado) return iaCamposComBase((f.campos || []).filter((c, i) => !removidos.includes(i)), pulados);
      pulados.push(...estado.pulados);
      let i = -1;
      return iaClonarCamposEditor(estado.campos.filter(c =>
        estado.baseIds.has(c.codFormularioCampo) || !removidos.includes(estado.indicesPlano ? estado.indicesPlano[++i] : ++i)));
    }

    // recebe o ÍNDICE da etapa, não o nome: nome com apóstrofo quebraria o
    // onclick (o escape do template remove aspas simples) e a chave não casaria
    function iaToggleEtapa(ei) {
      const nome = iaPlano?.etapas?.[ei];
      if (nome == null) return;
      if (!iaEtapasFechadas) iaEtapasFechadas = new Set();
      if (iaEtapasFechadas.has(nome)) iaEtapasFechadas.delete(nome);
      else iaEtapasFechadas.add(nome);
      iaRenderRascunho(ei);
    }

    // Recolhe ou expande todas as etapas.
    function iaTodasEtapas(fechar) {
      iaEtapasFechadas = fechar ? new Set((iaPlano?.etapas) || []) : new Set();
      iaRenderRascunho();
    }

    // widget de prévia por tipo — parecido com o campo na visão do cliente
    function iaWidget(c) {
      const t = Number(c.tipoCampo);
      const dis = 'disabled style="width:100%;box-sizing:border-box;padding:5px 7px;border:1px solid var(--bd);border-radius:6px;background:var(--bg);color:var(--t2);font-size:12px"';
      if (t === 1) return `<div style="font-weight:700;font-size:13px;color:var(--tx,#000000);padding:2px 0">${esc(c.legenda || c.nome || 'Título')}</div>`;
      if (t === 3) return `<textarea ${dis} rows="2"></textarea>`;
      if (t === 4) return `<label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--t2)"><input type="checkbox" disabled style="accent-color:var(--blue)"> ${esc(c.legenda || 'Sim')}</label>`;
      if (t === 5) return `<div style="display:flex;gap:12px;font-size:12px;color:var(--t2)"><label style="display:flex;gap:4px;align-items:center"><input type="radio" disabled> Opção 1</label><label style="display:flex;gap:4px;align-items:center"><input type="radio" disabled> Opção 2</label></div>`;
      if (t === 7) return `<select ${dis}><option>Selecione...</option></select>`;
      if (t === 9) return `<input ${dis} placeholder="dd/mm/aaaa">`;
      if (t === 11) return `<div style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--t3)"><span class="btn-s" style="pointer-events:none">Escolher arquivo</span> nenhum arquivo</div>`;
      if (t === 21) return `<div class="f-entidade-wrap"><input class="f-input" ${dis} placeholder="Pesquisar entidade..."><span class="f-date-ico">🔎</span></div>`;
      const ph = c.mascara ? c.mascara.replace('mask', '') : '';
      return `<input ${dis} placeholder="${esc(ph)}">`;
    }

    // Largura bootstrap (1-12) de um campo do formulário base, tolerante a
    // valores em string e priorizando os breakpoints de desktop.
    function iaLarguraBase(c) {
      const bruto = c.colbsxl ?? c.colbslg ?? c.colbsmd ?? c.colbssm ?? c.colbsxs ?? c.largura;
      return Math.min(12, Math.max(1, parseInt(bruto, 10) || 12));
    }

    // Cabeçalho/rodapé padrão do 30168, sempre ABERTOS e EDITÁVEIS. Como o base
    // é comum a todos os formulários, editar aqui altera o padrão de todos.
    function iaBasePreview(qual) {
      if (!iaBase.campos.length) return '';
      const div = iaBaseDividido();
      const campos = qual === 'rodape' ? div.rodape : div.cabecalho;
      if (!campos.length) return '';
      const base0 = qual === 'rodape' ? Math.max(0, iaBaseRegistroIdx()) : 0;   // deslocamento no iaBase.campos
      const titulo = qual === 'rodape' ? 'Rodapé padrão (Registro)'
        : (iaBaseConfig.modo === 'sistema' ? 'Cabeçalho padrão (Identificação do Interessado)' : 'Cabeçalho padrão (' + iaBaseRotulo() + ')');
      const itens = campos.map((c, k) => {
        const bi = base0 + k;
        // largura bootstrap REAL do campo no ACTO: prioridade desktop→mobile
        // (colbsxs é o breakpoint mobile e costuma ser 12 para tudo — usá-lo
        // achatava a grade do formulário base na prévia)
        const w = iaLarguraBase(c);
        const off = Math.min(11, Math.max(0, parseInt(c.colofxl ?? c.coloflg ?? c.colofmd ?? c.colofsm ?? c.colofxs, 10) || 0));
        const pct = (w / 12 * 100).toFixed(4);
        const mlOff = off ? `margin-left:calc(${(off / 12 * 100).toFixed(4)}%);` : '';
        const wc = { tipoCampo: c.codCampo, legenda: c.legenda, nome: c.nome, mascara: (c.codCampo === 2 && c.mask && c.mask !== '0') ? c.mask : '' };
        const mostraLeg = c.codCampo !== 1 && c.codCampo !== 4 && c.codCampo !== 16;
        const req = (c.mandatoryActo && Number(c.mandatoryActo) > 0) ? ' <span style="color:var(--danger)">*</span>' : '';
        const editando = iaEditKey === ('base:' + bi);
        return `<div style="flex:0 0 calc(${pct}% - 14px);${mlOff}min-width:110px;position:relative;border:1px dashed transparent;border-radius:8px;padding:6px"
          onmouseover="this.style.borderColor='var(--bd)'" onmouseout="this.style.borderColor='transparent'">
          <div style="position:absolute;top:2px;right:2px;display:flex;gap:2px;z-index:2">
            <button class="btn-s" style="padding:1px 6px" title="Editar campo" onclick="iaBaseEdit(${bi})">✎</button>
            <button class="btn-s" style="padding:1px 6px;color:var(--danger);border-color:var(--danger)" title="Remover" onclick="iaBaseRem(${bi})">✕</button>
          </div>
          ${mostraLeg ? `<div style="font-size:12px;font-weight:600;color:var(--t2);margin-bottom:3px">${esc(c.legenda || c.nome || '')}${req}</div>` : ''}
          ${iaWidget(wc)}
          ${editando ? iaBaseEditor(bi, c) : ''}
        </div>`;
      }).join('');
      return `<div style="margin:${qual === 'rodape' ? '12px 0 0' : '0 0 12px'}">
        <div style="font-size:11px;color:var(--blue);font-weight:600;margin-bottom:6px">${esc(titulo)} &mdash; padrão, comum a todos os formulários (editar aqui altera todos)</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px 14px;padding:8px;border:1px dashed var(--bd);border-radius:8px">${itens}
          <div style="flex-basis:100%;margin-top:4px"><button class="btn-s" onclick="iaBaseAdd('${qual}')">+ campo no ${qual === 'rodape' ? 'rodapé' : 'cabeçalho'}</button></div>
        </div>
      </div>`;
    }

    // editor inline de um campo do base (legenda, largura, obrigatório)
    function iaBaseEditor(bi, c) {
      const w = iaLarguraBase(c);
      return `<div style="margin-top:8px;padding:8px;border:1px solid var(--bd);border-radius:8px;background:var(--bg);display:flex;flex-direction:column;gap:6px">
        <input class="prop-input" value="${esc(c.legenda || '')}" placeholder="Legenda"
          onchange="iaBaseSet(${bi},'legenda',this.value)">
        <div style="display:flex;gap:8px;align-items:center">
          <span style="font-size:11px;color:var(--t3)">Largura</span>
          <input class="prop-input" type="number" min="1" max="12" style="flex:0 0 64px" value="${w}"
            onchange="iaBaseSet(${bi},'largura',this.value)">
          <label class="prop-check" style="font-size:12px;gap:4px"><input type="checkbox" ${(c.mandatoryActo && Number(c.mandatoryActo) > 0) ? 'checked' : ''}
            onchange="iaBaseSet(${bi},'obrigatorio',this.checked)" style="accent-color:var(--blue)"> Obrigatório</label>
        </div>
        <div style="text-align:right"><button class="btn-s" onclick="iaBaseEdit(${bi})">Concluir</button></div>
      </div>`;
    }

    // Edita um campo do formulário base.
    function iaBaseEdit(bi) {
      const k = 'base:' + bi;
      iaEditKey = (iaEditKey === k) ? null : k;
      iaRenderRascunho();
    }
    // Altera uma propriedade do campo base.
    function iaBaseSet(bi, key, v) {
      const c = iaBase.campos[bi];
      if (!c) return;
      if (key === 'legenda') { c.legenda = v; c.title = v; }
      else if (key === 'largura') {
        const w = String(Math.min(12, Math.max(1, parseInt(v, 10) || 12)));
        c.colbsxs = c.colbssm = c.colbsmd = c.colbslg = c.colbsxl = w;
      } else if (key === 'obrigatorio') {
        c.mandatoryActo = c.mandatoryPortal = v ? 1 : 0;
        c.mandatory = v ? '1' : '0';
      }
      iaRenderRascunho();
    }
    // Remove um campo base.
    function iaBaseRem(bi) {
      const c = iaBase.campos[bi];
      if (!c) return;
      if (!confirm('Remover o campo padrão "' + (c.legenda || c.nome || '') + '" de TODOS os formulários?')) return;
      const nomeRem = String(c.nome || '').trim().toUpperCase();
      const idRem = c.codFormularioCampo;
      iaBase.campos.splice(bi, 1);
      // tira os parâmetros de integração que apontavam para o campo removido
      iaBase.integracoes.forEach(ig => {
        ig.parametros = (ig.parametros || []).filter(pr =>
          pr.codFormularioCampo !== idRem && String(pr.campoNome || '').trim().toUpperCase() !== nomeRem);
      });
      iaBase.integracoes = iaBase.integracoes.filter(ig => (ig.parametros || []).length);
      iaEditKey = null;
      iaRenderRascunho();
    }
    // Adiciona um campo base.
    function iaBaseAdd(qual) {
      const usados = new Set(iaBase.campos.map(c => String(c.nome || '').trim().toUpperCase()));
      const novo = iaCriarCampoLocal({ nome: '', legenda: 'Novo campo', tipoCampo: 2, largura: 6, obrigatorio: false, mascara: '' }, usados, 0);
      const idx = qual === 'rodape' ? iaBase.campos.length : Math.max(0, iaBaseRegistroIdx());
      iaBase.campos.splice(idx, 0, novo);
      iaEditKey = 'base:' + idx;
      iaRenderRascunho();
    }

    // O re-render tira o editor do DOM e troca o HTML: a página encolhe e o
    // navegador joga a rolagem para o topo. Guarda a rolagem antes e a devolve
    // depois; com `ancoraEi`, a etapa clicada fica na mesma altura da tela.
    function iaRenderRascunho(ancoraEi) {
      const box = $('iaRascunho');
      const rolaveis = [];
      for (let n = box && box.parentElement; n; n = n.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight) rolaveis.push(n);
      }
      const doc = document.scrollingElement || document.documentElement;
      if (!rolaveis.includes(doc)) rolaveis.push(doc);
      const posicoes = rolaveis.map(n => n.scrollTop);
      const ancora = () => ancoraEi == null ? null : box && box.querySelector(`[data-ia-etapa="${ancoraEi}"]`);
      const topoAntes = ancora() ? ancora().getBoundingClientRect().top : null;
      const restaurar = () => {
        rolaveis.forEach((n, i) => { n.scrollTop = posicoes[i]; });
        const a = ancora();
        if (a && topoAntes != null) {
          const delta = a.getBoundingClientRect().top - topoAntes;
          if (Math.abs(delta) > 1) rolaveis[0].scrollTop += delta;
        }
      };
      try { iaRenderRascunhoDom(); } finally { restaurar(); requestAnimationFrame(restaurar); }
    }

    // Desenha o rascunho do plano.
    function iaRenderRascunhoDom() {
      const ativo = iaEditor.ativo;
      // Retira a instância antes de substituir o HTML dos cards. Se o editor
      // ativo era de um plano substituído, o erro pendente dele não bloqueia.
      if (iaSoltarEditor(!iaPlano.formularios.includes(ativo)) === false) return;
      const p = iaPlano;
      $('iaFlNome').value = p.nome || '';
      $('iaFlDesc').value = p.descricao || '';
      iaSubformRender();

      if (!iaEtapasFechadas) iaEtapasFechadas = new Set(p.etapas.slice(1));

      let h = '';
      if (p.etapas.length > 1) {
        const abertas = p.etapas.filter(et => !iaEtapasFechadas.has(et)).length;
        h += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
          <span style="font-size:11px;color:var(--t3)">${p.etapas.length} etapas &middot; ${abertas} aberta(s)</span>
          <span style="flex:1"></span>
          <button class="btn-s" onclick="iaTodasEtapas(false)">Expandir todas</button>
          <button class="btn-s" onclick="iaTodasEtapas(true)">Recolher todas</button>
        </div>`;
      }
      p.etapas.forEach((et, ei) => {
        const form = p.formularios.find(f => f.etapa === et);
        const fi = form ? p.formularios.indexOf(form) : -1;
        const acoes = p.acoes.filter(a => a.etapa === et);
        const fechada = iaEtapasFechadas.has(et);
        // resumo no cabeçalho: recolhida, a etapa ainda diz o que tem dentro
        const resumo = [
          form ? (form.campos.length + ' campo(s)') : 'sem formulário',
          acoes.length ? (acoes.length + ' ação(ões)') : ''
        ].filter(Boolean).join(' · ');

        h += `<div data-ia-etapa="${ei}" style="border:1px solid var(--bd);border-radius:10px;margin-bottom:14px;overflow:hidden">
          <div style="display:flex;align-items:center;gap:6px;padding:8px 12px;background:var(--bg)${fechada ? '' : ';border-bottom:1px solid var(--bd)'}">
            <button class="btn-s" style="padding:1px 7px;min-width:26px"
              title="${fechada ? 'Expandir etapa' : 'Recolher etapa'}"
              onclick="iaToggleEtapa(${ei})">${fechada ? '▸' : '▾'}</button>
            <span style="font-size:11px;color:var(--t3);white-space:nowrap;cursor:pointer"
              onclick="iaToggleEtapa(${ei})">Etapa ${ei + 1}</span>
            <input class="prop-input" style="flex:1;font-weight:600" value="${esc(et)}"
              onchange="iaRenomearEtapa(${ei}, this.value)">
            <span style="font-size:11px;color:var(--t3);white-space:nowrap">${esc(resumo)}</span>
            <button class="btn-s" title="Subir" onclick="iaMoverEtapa(${ei},-1)" ${ei === 0 ? 'disabled' : ''}>↑</button>
            <button class="btn-s" title="Descer" onclick="iaMoverEtapa(${ei},1)" ${ei === p.etapas.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="btn-s" title="Remover etapa" onclick="iaRemEtapa(${ei})"
              style="color:var(--danger);border-color:var(--danger)">✕</button>
          </div>`;

        if (form && !fechada) {
          // Cada card hospeda a MESMA instância do editor completo quando ativo.
          h += `<div style="padding:14px 16px;background:var(--sf)">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
              <input class="prop-input" style="flex:1;font-weight:700;font-size:14px;border:none;padding:2px 0;background:transparent"
                value="${esc(form.nome)}" title="Nome do formulário"
                onchange="iaPlano.formularios[${fi}].nome=this.value.toUpperCase()">
            </div>
            <button class="btn-s" type="button" onclick="iaAbrirEditor(${fi})">Editar formulário completo</button>
            <p style="font-size:12px;color:var(--t2)">Ao guardar ou trocar de etapa, alterações nos campos herdados,
              inclusões e exclusões seguem para os formulários posteriores, inclusive nos campos do base.
              Propriedades não alteradas e campos exclusivos das etapas são preservados.
              A gravação no ACTO acontece ao executar o plano.</p>
            <div class="ia-editor-slot" id="iaEditorSlot${fi}"></div>
          </div>`;
        }

        if (acoes.length && !fechada) {
          h += `<div style="font-size:11px;color:var(--t2);padding:8px 12px;border-top:1px solid var(--bd)">Ações: ` +
            acoes.map(a => esc(a.acao) + (a.destinos.length ? '→' + esc(a.destinos.join('/')) : '(encerra)')).join(' · ') + '</div>';
        }
        h += '</div>';
      });
      $('iaRascunho').innerHTML = h;
      const fiAtivo = p.formularios.indexOf(ativo);
      const fiAbrir = fiAtivo >= 0 && $('iaEditorSlot' + fiAtivo) ? fiAtivo
        : p.formularios.findIndex((f, i) => $('iaEditorSlot' + i));
      if (fiAbrir >= 0) iaAbrirEditor(fiAbrir);
      iaAutosaveAgendar();
    }

    // ── edição do rascunho ──
    const iaUP = s => String(s || '').trim().toUpperCase();
    // Renomeia uma etapa do plano.
    function iaRenomearEtapa(ei, nome) {
      try { iaGuardarEditor(); } catch (_) { iaRenderRascunho(); return; }
      const antigo = iaPlano.etapas[ei];
      const novo = iaUP(nome) || antigo;
      if (novo === antigo) return;
      if (iaPlano.etapas.includes(novo)) { alert('Já existe uma etapa "' + novo + '".'); iaRenderRascunho(); return; }
      iaPlano.etapas[ei] = novo;
      // propaga o rename para formulários e ações
      iaPlano.formularios.forEach(f => { if (f.etapa === antigo) f.etapa = novo; });
      iaPlano.acoes.forEach(a => {
        if (a.etapa === antigo) a.etapa = novo;
        a.destinos = a.destinos.map(d => d === antigo ? novo : d);
        a.condicoes.forEach(c => { if (c.etapaCampo === antigo) c.etapaCampo = novo; });
      });
      iaRenderRascunho();
    }
    // Reordena etapas do plano.
    function iaMoverEtapa(ei, dir) {
      try { iaGuardarEditor(); } catch (_) { return; }
      const j = ei + dir;
      if (j < 0 || j >= iaPlano.etapas.length) return;
      [iaPlano.etapas[ei], iaPlano.etapas[j]] = [iaPlano.etapas[j], iaPlano.etapas[ei]];
      iaPlano.formularios.sort((a, b) => iaPlano.etapas.indexOf(a.etapa) - iaPlano.etapas.indexOf(b.etapa));
      iaEditKey = null;
      iaRenderRascunho();
    }
    // Remove uma etapa do plano.
    function iaRemEtapa(ei) {
      const et = iaPlano.etapas[ei];
      if (iaPlano.etapas.length <= 1) { alert('O fluxo precisa de ao menos uma etapa.'); return; }
      if (!confirm('Remover a etapa "' + et + '" e seu formulário?')) return;
      try { iaGuardarEditor(); } catch (_) { return; }
      iaPlano.etapas.splice(ei, 1);
      iaPlano.formularios = iaPlano.formularios.filter(f => f.etapa !== et);
      iaPlano.acoes = iaPlano.acoes.filter(a => a.etapa !== et)
        .map(a => ({ ...a, destinos: a.destinos.filter(d => d !== et), condicoes: a.condicoes.filter(c => c.etapaCampo !== et) }));
      iaEditKey = null;
      iaRenderRascunho();
    }
    // Adiciona etapa ao plano.
    function iaAddEtapa() {
      try { iaGuardarEditor(); } catch (_) { return; }
      let nome = 'NOVA ETAPA', n = 1;
      while (iaPlano.etapas.includes(nome)) nome = 'NOVA ETAPA ' + (++n);
      iaPlano.etapas.push(nome);
      iaPlano.formularios.push({ etapa: nome, nome: 'FOR_' + nome.replace(/[^A-Z0-9]+/g, '_'), descricao: nome,
        campos: [{ nome: '', legenda: nome, descricao: '', tipoCampo: 1, largura: 12, obrigatorio: false, mascara: '' }] });
      iaRenderRascunho();
    }

    // ── ajuste do rascunho pela IA ──
    // O texto do ajuste fica numa função só porque os dois transportes (hub e
    // ponte externa) precisam pedir exatamente a mesma coisa: prompt duplicado
    // é prompt que diverge.
    function iaMontarPromptAjuste(instr) {
      iaGuardarEditor();
      // Materializa também os não abertos: nome pode ganhar sufixo por colisão
      // com o base. O resumo enviado e a identidade do snapshot devem coincidir.
      iaPlano.formularios.forEach(f => {
        const estado = iaPrepararEditor(f);
        f.campos = estado.campos.filter(c => !estado.baseIds.has(c.codFormularioCampo))
          .map(c => ({ ...iaCampoActoParaPlano(c), obrigatorio: String(c.mandatory) === '1' }));
      });
      iaEditor.ajuste = {
        plano: iaPlano,
        formularios: new Map(iaPlano.formularios.map(f => [f, JSON.parse(JSON.stringify(f.campos))]))
      };
      return `Você é um especialista em fluxos do sistema ACTO. Recebe o PLANO atual de um fluxo (JSON) e uma
instrução de alteração. Devolva o PLANO COMPLETO e FINAL já alterado, no MESMO formato JSON, sem markdown.
Mantenha o que a instrução não pediu para mudar. Regras de campos e ações são as mesmas do formato original
(nomes MAIÚSCULOS com prefixo, largura 1..12, uma etapa por formulário). Preserve tipoCampo dos campos
existentes, inclusive os tipos avançados. O nome identifica o campo dentro do formulário: conserve-o ao
alterar a legenda. Campo ausente significa exclusão; nome novo significa inclusão. Preserve nome e etapa
dos formulários não alterados; não troque os nomes entre dois formulários. Propriedades avançadas
não representadas neste resumo são mantidas localmente — não tente reescrevê-las. Campos são
CUMULATIVOS entre etapas, e todo formulário mantém o cabeçalho "IDENTIFICAÇÃO DO INTERESSADO" no topo e o
rodapé "REGISTRO" no fim — não remova esses blocos.
${AI_REGRAS_OPCOES}
${iaSubformPrompt()}

Instrução de alteração:
${instr}

Plano atual (JSON):
${JSON.stringify(iaPlano)}`;
    }

    // Pede à IA um ajuste no plano.
    async function iaPedirAjuste() {
      const instr = $('iaAjuste').value.trim();
      if (!instr) return;
      if (iaModoExterno) {
        if (cop.ocupado) {
          $('iaAjusteStatus').textContent = 'Ainda há uma resposta em curso no painel à direita — espere ela terminar e envie de novo.';
          return;
        }
        // Limpar o status antes de sair: um erro da rodada anterior ficaria
        // visível no passo 2 quando o usuário voltasse pelo "‹ Voltar",
        // parecendo ser do ajuste em curso. Achado pelo QA de UX.
        $('iaAjusteStatus').innerHTML = '';
        const situacao = await copIniciar(iaMontarPromptAjuste(instr), 'p2', instr);
        if (situacao === 'manual') {
          $('iaAjusteStatus').innerHTML = '<span style="color:var(--t2)">Pedido copiado — clique em “↗ Abrir o chat ao lado” no painel à direita, cole lá e traga a resposta de volta.</span>';
        } else if (situacao === 'manual-sem-copia') {
          $('iaAjusteStatus').innerHTML = '<span style="color:var(--t2)">Não consegui copiar sozinho — o pedido está em “Ver o texto exato”, no painel à direita.</span>';
        } else if (situacao === 'pendente') {
          $('iaAjusteStatus').innerHTML = '<span style="color:var(--t2)">Conecte sua conta no painel à direita — o ajuste sai assim que você autorizar.</span>';
        } else if (situacao === 'recusado') {
          // Nada foi enviado: apagar o campo aqui faria o usuário redigitar o
          // pedido inteiro só porque a resposta anterior ainda não terminou.
          $('iaAjusteStatus').innerHTML = '<span style="color:var(--t2)">Ainda há uma resposta em curso no painel à direita — espere ela terminar e envie de novo.</span>';
          return;
        }
        $('iaAjuste').value = '';
        return;
      }
      $('iaBtnAjuste').disabled = true;
      $('iaAjusteStatus').innerHTML = '<span style="color:var(--blue)">Ajustando o rascunho com a IA...</span>';
      try {
        const prompt = iaMontarPromptAjuste(instr);
        let resp = await chamarIA(prompt);
        let novo = iaParseJson(resp);
        if (Array.isArray(novo)) novo = novo[0];
        iaPlano = iaReconciliarAjuste(novo);
        iaRenderRascunho();
        $('iaAjuste').value = '';
        $('iaAjusteStatus').innerHTML = '<span style="color:var(--ok)">Rascunho atualizado.</span>' + iaCustoHtml();
      } catch (e) {
        $('iaAjusteStatus').innerHTML = '<span style="color:var(--danger)">Erro: ' + esc(e.message) + '</span>';
      } finally {
        $('iaBtnAjuste').disabled = false;
      }
    }

    // ── ajuste do rascunho pela IA ──
    // A caixa "Pedir à IA para ajustar o rascunho" saiu do modal neste módulo
    // (o chat lateral fica sempre aberto e faz o mesmo). Ela mandava o plano
    // atual junto do pedido; quem faz esse papel agora é `iaContextoRascunho`,
    // embutido no prompt de sistema — sem isso o ajuste dependeria de o plano
    // ainda estar no histórico da conversa, e um F5 o perderia.
    function iaContextoRascunho() {
      if (!iaPlano) return '';
      try { iaGuardarEditor(); } catch (_) { /* usa o último resumo */ }
      return `\nRASCUNHO DE FLUXO ABERTO no momento (JSON). Se eu pedir um ajuste nele, devolva o PLANO COMPLETO e FINAL já alterado, no MESMO formato, mantendo o que não pedi para mudar. Campos são CUMULATIVOS entre etapas, e todo formulário mantém o cabeçalho "IDENTIFICAÇÃO DO INTERESSADO" no topo e o rodapé "REGISTRO" no fim — não remova esses blocos.\n${JSON.stringify(iaPlano)}\n`;
    }

    // Lista serviços sem fluxo.
    function iaRenderServicosLivres(filtro) {
      const q = norm(filtro || '');
      const lista = iaServicosLivres.filter(s => !q || norm(s.nome || s.descricao || '').includes(q));
      $('iaServico').innerHTML = lista.slice(0, 300).map(s =>
        `<option value="${esc(String(s.codCatalogo))}">${esc(s.nome || '?')} (${esc(String(s.codCatalogo))})</option>`).join('')
        || '<option value="">Nenhum serviço livre encontrado</option>';
    }
    // Filtra os serviços sem fluxo.
    function iaFiltrarServicos() { iaRenderServicosLivres($('iaServBusca').value); }

    // cria um campo ACTO a partir de um item do plano; "usados" garante nome
    // único DENTRO do formulário (variante de criarCampoIA, sem o array global)
    function iaCriarCampoLocal(item, usados, ordem) {
      const TIPOS = [1, 2, 3, 4, 5, 7, 9, 11, 21, 24];
      const MASKS = ['maskcpf', 'maskcnpj', 'maskcep', 'maskphone', 'maskphonecel', 'maskrg',
        'masknumber', 'maskdecimal', 'maskmoney', 'maskdate'];
      let cod = parseInt(item.tipoCampo, 10);
      if (!TIPOS.includes(cod)) cod = 2;
      const campo = novoCampoActo(cod);
      if (cod === 24) {
        campo.subformTipo = String(item.subformTipo || '').trim().toUpperCase();
        campo.codFormularioSub = Number(item.codFormularioSub) || 0;
      }
      let nome = String(item.nome || campo.nome).toUpperCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9_]/g, '_').replace(/_{2,}/g, '_');
      const base = nome; let sfx = 1;
      while (usados.has(nome)) nome = base + '_' + (++sfx);
      usados.add(nome);
      campo.nome = campo.title = nome;
      if (campo.legenda !== undefined) campo.legenda = item.legenda || nome;
      if (campo.descricao !== undefined) campo.descricao = item.descricao || '';
      const obrig = item.obrigatorio === true || Number(item.obrigatorio) === 1;
      campo.mandatory = obrig ? '1' : '0';
      campo.mandatoryActo = campo.mandatoryPortal = obrig ? 1 : 0;
      const w = Math.min(12, Math.max(1, parseInt(item.largura, 10) || 12));
      campo.colbsxs = campo.colbssm = campo.colbsmd = campo.colbslg = campo.colbsxl = w;
      if (cod === 2 && item.mascara && MASKS.includes(String(item.mascara))) campo.mask = String(item.mascara);
      // editavel:false (campo repetido de etapa anterior) → não habilitado no ACTO
      if (item.editavel === false || item.editavel === 0 || item.editavel === '0') {
        campo.habilitado = 0;
        if (campo.habilitadoActo !== undefined) campo.habilitadoActo = 0;
        if (campo.habilitadoPortal !== undefined) campo.habilitadoPortal = 0;
      }
      campo.codFormularioCampoPai = 0;
      campo.ordenacao = ordem;
      aiAplicarOpcoes(campo, item);
      return campo;
    }

    // Cria os formulários do plano, um a um, com DUAS garantias que a criação
    // "tudo ou nada" antiga não tinha:
    //  • RESILIÊNCIA DE CAMPO: cada campo inválido é PULADO (via iaCamposComBase)
    //    e registrado em L.formPulados[chave] — os demais campos, e os
    //    formulários e etapas seguintes, continuam sendo criados;
    //  • RETOMADA IDEMPOTENTE: um formulário já inserido numa tentativa anterior
    //    (L.formCods[chave] preenchido) NÃO é reinserido — assim "Tentar
    //    novamente" após uma falha adiante não duplica formulários no ACTO.
    // O mapeamento etapa→codForm (L.formPorEtapa) e os acumuladores de
    // integração ficam no livro-razão, coerentes para os passos 3/3b/4.
    async function iaCriarFormulariosDoPlano(p, ctx, L) {
      const base = L.base || iaBase;
      for (const f of p.formularios) {
        const chave = String(f.etapa) + '\u0001' + String(f.nome);
        if (L.formCods[chave] != null) {
          const codJa = L.formCods[chave];
          iaLog('Formulário "' + f.nome + '" já criado (cod ' + codJa + ') — mantido.', 'ok');
          if (!L.formPorEtapa[f.etapa]) L.formPorEtapa[f.etapa] = codJa;
          continue;
        }
        // cada formulário parte de um clone do base (cabeçalho/rodapé) + os
        // campos da ETAPA (IA) inseridos no meio. Dois motivos de descarte de
        // campo de etapa, ambos idempotentes e por chave (nunca acumulam):
        //  • pulado LOCAL: objeto inválido que iaCamposComBase não conseguiu
        //    montar (null, tipo impossível…);
        //  • REMOVIDO pelo usuário após o ACTO recusar o formulário por um
        //    campo específico (L.camposRemovidos[chave] = índices em f.campos).
        // Os campos fixos do base NUNCA entram nessa conta — só os da etapa.
        const removidos = L.camposRemovidos[chave] || (L.camposRemovidos[chave] = []);
        const pulados = [];
        const campos = iaSubformAplicar(iaCamposFormularioPlano(f, removidos, pulados), L);
        L.formPulados[chave] = [
          ...pulados.map(x => ({ formulario: f.nome, nome: x.nome || x.legenda || '', motivo: x.motivo })),
          ...removidos.map(idx => {
            const c = (f.campos || [])[idx] || {};
            return { formulario: f.nome, nome: c.nome || c.legenda || ('#' + idx), motivo: 'removido após rejeição do ACTO' };
          })
        ];
        pulados.forEach(x => {
          iaLog('Campo "' + (x.nome || x.legenda || '(sem nome)') + '" de "' + f.nome + '" pulado: ' + x.motivo, 'aviso');
        });
        // nome do formulário no ACTO: FOR_<SERVIÇO>_<ETAPA> (espaços→_, upper).
        // Reservado no livro-razão: uma retomada REUSA o mesmo nome (não avança
        // o sufixo nem cria duplicata); dois itens homônimos do próprio plano
        // ganham sufixos distintos porque iaNomeLivre reserva em ctx.nomesUsados.
        let nomeNovo = L.formNomes[chave];
        if (nomeNovo == null) {
          const baseForm = 'FOR_' + iaNomeToken(ctx.servicoNome) + '_' + iaNomeToken(f.etapa);
          nomeNovo = iaNomeLivre(baseForm, ctx.nomesUsados);
          L.formNomes[chave] = nomeNovo;
        } else {
          ctx.nomesUsados.add(String(nomeNovo).trim().toUpperCase());   // mantém a reserva na retomada
        }
        showOv('Criando formulário "' + nomeNovo + '"...');
        iaLog('Criando formulário "' + nomeNovo + '" (' + campos.length + ' campos)...');
        let cod;
        try {
          cod = await inserirFormularioNoDestino({ nome: nomeNovo, descricao: f.descricao, campos });
        } catch (eIns) {
          // O ACTO envia o formulário inteiro numa chamada; se recusou por um
          // campo específico, reenviar os MESMOS campos falha para sempre.
          // Anexa contexto para o tratamento em tela ("Remover campo e
          // continuar"): a lista é só dos campos da ETAPA (IA) ainda ativos —
          // com índice ESTÁVEL em f.campos —, nunca os fixos do base.
          const err = new Error(eIns && eIns.message ? eIns.message : String(eIns));
          err.tipo = 'form-insert';
          err.chave = chave;
          err.formNome = f.nome;
          err.formNomeActo = nomeNovo;
          err.etapa = f.etapa;
          err.acto = eIns && eIns.message ? eIns.message : String(eIns);
          err.camposEtapa = (f.campos || [])
            .map((c, i) => ({ idx: i, nome: (c && c.nome) || '', legenda: (c && c.legenda) || '' }))
            .filter(x => !removidos.includes(x.idx) && (x.nome || x.legenda));
          throw err;
        }
        L.formCods[chave] = cod;
        L.criados.push(nomeNovo + ' (cod ' + cod + ')');
        iaLog('Formulário "' + nomeNovo + '" criado (cod ' + cod + ').', 'ok');
        if (!L.formPorEtapa[f.etapa]) L.formPorEtapa[f.etapa] = cod;
        await pausa(200);

        // 1ª etapa: todas as integrações; demais: só as do rodapé. Regras de
        // invisibilidade do base valem em QUALQUER etapa — os campos de
        // cabeçalho/rodapé existem em todo formulário gerado (iaCamposComBase
        // sempre clona os dois blocos), diferente das integrações (que só
        // fazem sentido de fato na 1ª etapa, quando preenchem o cabeçalho).
        const ehPrimeira = f.etapa === ctx.primeiraEtapa;
        const integsAplicar = ehPrimeira ? base.integracoes : ctx.integRodape;
        if (integsAplicar.length || base.regras.length) {
          try {
            showOv('Aplicando integrações/regras em "' + nomeNovo + '"...');
            await ctx.camposDeForm(cod);   // mantém o cache aquecido p/ a cópia de campo (passo 3b)
            // reaproveita o MESMO par usado no clone de formulário individual
            // (copiarFormularioParaCliente), em vez de uma lógica própria e
            // parcial — é o que faltava para igualar a configuração nos dois
            // caminhos (ver nota "Formulários sem a mesma configuração...").
            const ex = await aplicarExtrasFormulario({ integracoes: integsAplicar, regras: base.regras }, cod);
            L.integTot += ex.integ;
            L.integFalhas.push(...ex.falhas);
            iaLog(ex.integ + ' integração(ões) ' + (ehPrimeira ? '' : '(rodapé) ') + 'e ' + ex.regras +
              ' regra(s) de invisibilidade em "' + nomeNovo + '".' + (ex.falhas.length ? ' ' + ex.falhas.length + ' falha(s).' : ''),
              ex.falhas.length ? 'aviso' : 'ok');
            await pausa(200);
          } catch (e) { L.integFalhas.push('integrações/regras de "' + nomeNovo + '": ' + e.message); iaLog('Integrações/regras de "' + nomeNovo + '": ' + e.message, 'erro'); }
        }
      }
    }

    // Congela o plano antes de executar.
    function iaCongelarExecucao(p, servico) {
      iaValidarReferenciasEditor(p);
      const L = iaNovoLedger();
      L.plano = JSON.parse(JSON.stringify(p));
      p.formularios.forEach((f, i) => {
        const pulados = [], indicesPlano = [];
        const revisado = iaEditor.formularios.get(f);
        const estado = revisado || {
          campos: iaCamposComBase(f.campos, pulados, indicesPlano),
          baseIds: new Set(iaBase.campos.map(c => c.codFormularioCampo)), pulados, indicesPlano
        };
        const campos = iaClonarCamposEditor(estado.campos);
        if (!revisado) campos.forEach((c, i) => {
          if (!estado.baseIds.has(c.codFormularioCampo)) c.codFormularioCampo = 'iaExec_' + i;
        });
        iaEditor.formularios.set(L.plano.formularios[i], {
          ...estado, campos, baseIds: new Set(estado.baseIds),
          pulados: JSON.parse(JSON.stringify(estado.pulados))
        });
      });
      L.base = JSON.parse(JSON.stringify(iaBase));
      L.servico = JSON.parse(JSON.stringify(servico));
      L.ambiente = activeEnvKey;
      L.cliente = String(paramClientes[activeClientIdx]?.id);
      return L;
    }

    // Executa o plano marcando origem IA.
    function iaExecutarPlano(retomar) { return iaComOrigem(() => iaExecutarPlanoNucleo(retomar)); }
    // Cria no ACTO tudo o que está no plano.
    async function iaExecutarPlanoNucleo(retomar) {
      if (!iaPlano) return;
      if (iaExecLedger?.executando) return;
      // Depois da confirmação, nenhum input vivo (serviço/plano/base/opção)
      // pode modificar uma retomada. Nem o botão principal zera o livro-razão.
      if (iaExecLedger?.codFluxo != null || iaExecLedger?.fluxoIncerto) retomar = true;
      // Serviço NOVO no catálogo: só é criado no clique de "Criar no ACTO"
      // (depois da confirmação em tela). Até lá o livro-razão guarda um
      // marcador com o nome, trocado pelo serviço real antes da criação.
      const novoSv = !retomar && catModoNovo('ia');
      let dadosSv = null;
      if (novoSv) {
        try { dadosSv = catLerNovoServico('ia'); } catch (e) { $('iaStatus2').textContent = e.message; return; }
      }
      const codServ = parseInt($('iaServico').value, 10);
      const servico = novoSv ? { codCatalogo: 0, nome: dadosSv.nome, descricao: dadosSv.descricao || '' }
        : (retomar && iaExecLedger?.servico || iaServicosLivres.find(s => String(s.codCatalogo) === String(codServ)));
      if (!servico) { $('iaStatus2').textContent = 'Selecione o serviço que o fluxo atenderá.'; return; }
      if (iaSoltarEditor() === false) return;
      // Primeira chamada (retomar falsy): sanitiza, zera o livro-razão e pede
      // CONFIRMAÇÃO EM TELA (nunca confirm nativo). A criação real só roda
      // quando o usuário clica em "Criar no ACTO", que rechama com retomar=true.
      // "Tentar novamente" (após uma falha) também rechama com retomar=true,
      // preservando o livro-razão para não recriar o que já existe.
      if (!retomar) {
        // resaneia: a edição manual/IA pode ter deixado o plano inconsistente
        // (etapa sem formulário, campo sem nome, ação órfã) e garante 1 form/etapa
        try {
          iaPlano = iaSanitizarPlano(iaPlano);
          iaEditor.execPlano = iaPlano;
          iaExecLedger = iaCongelarExecucao(iaPlano, servico);
          if (novoSv) iaExecLedger.servicoNovo = dadosSv;
        } catch (e) { $('iaStatus2').textContent = e.message; return; }
        const pp = iaPlano;
        iaLogInicio();
        iaAcompTitulo('Confirmar criação do fluxo');
        iaLog('Fluxo "' + pp.nome + '": ' + pp.etapas.length + ' etapa(s) e ' + pp.formularios.length + ' formulário(s).');
        iaLog('Subformulários: ' + pp.subformConfig.modo + '. A validação dos vínculos e dependências ocorre antes de gravar.');
        if (novoSv) iaLog('Serviço novo no catálogo: "' + dadosSv.nome + '" (entidade "' + dadosSv.entidade + '", pasta "' + dadosSv.pasta + '") — criado antes do fluxo.');
        iaSubformRender();
        const confirmacao = iaExecLedger;
        iaAcompAcao([
          { texto: 'Cancelar', tipo: 's', onClick: () => {
            if (iaExecLedger !== confirmacao || confirmacao.executando || confirmacao.fluxoTentado) return;
            iaExecLedger = null; iaLogFim(); $('iaStatus2').textContent = ''; iaRenderRascunho();
          } },
          { texto: 'Criar no ACTO', tipo: 'a', onClick: async () => {
            if (iaExecLedger !== confirmacao || confirmacao.executando) return;
            if (confirmacao.servicoNovo) {
              confirmacao.executando = true;
              iaAcompBusy(true);
              try {
                const sv = await criarServicoCatalogo(confirmacao.servicoNovo);
                catAdotarServico('ia', iaServicosLivres, sv, iaRenderServicosLivres);
                confirmacao.servico = JSON.parse(JSON.stringify(sv));
                confirmacao.servicoNovo = null;
                iaLog('Serviço criado no catálogo (cód ' + sv.codCatalogo + ').', 'ok');
              } catch (e) {
                iaLog('Criar serviço: ' + e.message, 'erro');
                $('iaStatus2').textContent = e.message;
                return;
              } finally {
                confirmacao.executando = false;
                iaAcompBusy(false);
              }
            }
            iaExecutarPlano(true);
          } }
        ]);
        return;
      }
      let L;
      try { L = iaExecLedger || (iaExecLedger = iaCongelarExecucao(iaPlano, servico)); }
      catch (e) { $('iaStatus2').textContent = e.message; return; }
      if (L.servicoNovo) { $('iaStatus2').textContent = 'O serviço novo ainda não foi criado — use "Criar no ACTO" no acompanhamento.'; return; }
      const p = L.plano;
      const base = L.base;
      L.executando = true;
      $('iaBtnCriar').disabled = true;
      iaAcompLimparAcoes();
      iaAcompLimparExtra();
      iaAcompTitulo('Criando fluxo…');
      iaAcompBusy(true);
      try {
        if (L.ambiente !== activeEnvKey || L.cliente !== String(paramClientes[activeClientIdx]?.id)) {
          throw new Error('O ambiente/cliente mudou. Volte ao cliente original para retomar esta execução.');
        }
        if (L.fluxoIncerto) throw new Error('O resultado do cadastro do fluxo não foi confirmado. Consulte o cadastro e confirme seu código antes de retomar; não repetiremos o envio.');
        if (!L.subforms) L.subforms = await iaSubformPreparar(p);
        // Listagem somente para reservar nomes, NUNCA para reaproveitar no modo novos.
        const nomesUsados = await nomesFormulariosExistentes({ lerJson: iaLerListaCadastro });
        // Nome do fluxo no ACTO: FLX_<SERVIÇO> (espaços→_, upper). Confere
        // contra os fluxos já existentes no cliente (allFluxos) e, em colisão,
        // usa o próximo sufixo livre (_1, _2…). Reservado no livro-razão para a
        // retomada REUSAR o mesmo nome, sem avançar o sufixo nem duplicar.
        const nomeFluxo = L.nomeFluxo || (L.nomeFluxo = iaNomeLivre(
          'FLX_' + iaNomeToken(servico.nome),
          new Set((allFluxos || []).map(fx => String(fx.nome || '').trim().toUpperCase()))
        ));
        // 1) cadastra o fluxo com as etapas (payload do HAR NOVO FLUXO).
        // Só cadastra se ainda não houver fluxo no livro-razão (retomada não
        // recria o fluxo — evitaria um 2º fluxo duplicado no ACTO).
        let novoCodFluxo = L.codFluxo;
        if (novoCodFluxo == null) {
          showOv('Criando fluxo "' + nomeFluxo + '"...');
          iaLog('Criando fluxo "' + nomeFluxo + '" (' + p.etapas.length + ' etapa(s))...');
          const payloadFluxo = {
          codFluxo: 0, codServico: 0, ativo: 0,
          etapas: p.etapas.map((nome, i) => ({
            nome, nomeGrupo: '', codFormulario: '', codFluxoEtapa: '', tipo: 0,
            flgCancSolic: '', flgObrigDefLocal: '', flgEtapaAntUsuario: 0,
            sequencia: i + 1, invisivel: 0, tempo: '',
            GruposAdm: [], GruposExe: [], EtapaAcoes: [],
            estruturasAdm: [], estruturasExe: [], ok: false, id: -(i + 1)
          })),
          servicos: [{ ...servico, checked: true }],
          campoCopia: [], nome: nomeFluxo, descricao: p.descricao || nomeFluxo
        };
        const pedidoFluxo = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payloadFluxo) };
        L.fluxoTentado = true; L.fluxoRejeitado = false;
        L.fluxoIncerto = { nome: nomeFluxo, codigosAnteriores: (allFluxos || [])
          .map(f => iaCodigoCadastro(f.codFluxo ?? f.codigo)).filter(c => c != null) };
        let respC;
        try {
          const { r, txt } = await iaRequisicaoUnica(ACTO + '/api/Fluxo/Cadastrar', pedidoFluxo);
          respC = iaRespostaCadastro(r, txt);
        } catch (e) {
          if (e.actoRejeitou) { L.fluxoIncerto = null; L.fluxoRejeitado = true; }
          throw e;
        }
        novoCodFluxo = iaCodigoCadastro(respC?.data?.codFluxo);
        if (novoCodFluxo == null) throw new Error('O ACTO não confirmou um código válido para o fluxo. Consulte o cadastro antes de retomar.');
        L.codFluxo = novoCodFluxo;
        L.fluxoIncerto = null;
        iaLog('Fluxo criado (cod ' + novoCodFluxo + ').', 'ok');
        copPlanoMarcarCriado(novoCodFluxo);
        } else {
          iaLog('Fluxo já criado (cod ' + novoCodFluxo + ') — retomando de onde parou.', 'ok');
        }

        // integrações: as do RODAPÉ (Registro) rodam em TODAS as etapas; as do
        // cabeçalho, só na 1ª etapa (nas demais os dados são copiados). Classifica
        // uma integração como "rodapé" se referencia campos do Registro e nenhum
        // do cabeçalho.
        const nkI = s => String(s || '').trim().toUpperCase();
        const divBase = iaBaseDividido(base);
        const nomesRodape = new Set(divBase.rodape.map(c => nkI(c.nome)));
        const nomesCabec = new Set(divBase.cabecalho.map(c => nkI(c.nome)));
        const integEhRodape = ig => {
          const refs = (ig.parametros || []).map(pr => nkI(pr.campoNome)).filter(Boolean);
          const nR = refs.filter(x => nomesRodape.has(x)).length;
          const nC = refs.filter(x => nomesCabec.has(x)).length;
          return nR > 0 && nC === 0;
        };
        const integRodape = base.integracoes.filter(integEhRodape);
        const primeiraEtapa = p.etapas[0];

        // cache dos campos de cada formulário — lido UMA vez e reusado nas
        // integrações e na cópia de campos (evita reler o mesmo form no ACTO)
        const camposFormCache = {};
        const camposDeForm = async (codForm) => {
          if (!camposFormCache[codForm]) {
            const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + codForm);
            camposFormCache[codForm] = r.ok ? extrairArray(await r.json()) : [];
          }
          return camposFormCache[codForm];
        };

        // 2) cria os formulários e mapeia etapa→codForm (o 1º form de cada
        // etapa). Delegado a um helper resiliente: pula campo inválido e NÃO
        // recria formulário já gravado numa tentativa anterior (livro-razão L).
        const ctxForm = {
          servico, servicoNome: servico.nome, primeiraEtapa, integRodape,
          nomesUsados,
          camposDeForm
        };
        await iaSubformCriar(L, ctxForm);
        await iaCriarFormulariosDoPlano(p, ctxForm, L);
        const formPorEtapa = L.formPorEtapa;
        const criados = L.criados;
        const integTot = L.integTot;
        const integFalhas = L.integFalhas;

        // 3) vincula formulários às etapas
        let vinc = '';
        if (Object.keys(formPorEtapa).length) {
          showOv('Vinculando formulários às etapas...');
          iaLog('Vinculando formulários às etapas...');
          try {
            const vr = await vincularFormulariosNasEtapas(novoCodFluxo, formPorEtapa);
            vinc = '\nVínculo etapa↔formulário: ' + vr.ok + '/' + vr.total + (vr.falhas.length ? ' (falhas: ' + vr.falhas.join('; ') + ')' : ' ✓');
            iaLog('Vínculo etapa↔formulário: ' + vr.ok + '/' + vr.total + '.', vr.falhas.length ? 'aviso' : 'ok');
          } catch (e2) { vinc = '\nAtenção: vínculo falhou (' + e2.message + ').'; iaLog('Vínculo falhou: ' + e2.message, 'erro'); }
        }

        // 3b) cópia de campo: como as integrações do cabeçalho só rodam na 1ª
        // etapa, os dados do cabeçalho são COPIADOS da 1ª etapa para as demais.
        // IDEMPOTÊNCIA: Fluxo/InserirCopiasCampos é append-like (o caminho
        // manual checa copiaJaExiste), então uma RETOMADA não pode re-postar as
        // mesmas cópias. L.copiaFeita marca a conclusão do POST em lote; numa
        // retomada, pula o envio e mantém a configuração já gravada.
        let copiaMsg = '';
        const cabecCopiar = divBase.cabecalho.filter(c => ![1, 6, 16].includes(c.codCampo) &&
          !(L.subforms.modo === 'ignorar' && iaEhSubform(c)));
        if (novoCodFluxo && p.etapas.length > 1 && cabecCopiar.length) {
          if (L.copiaFeita) {
            copiaMsg = '\nCópia de dados (cabeçalho): já aplicada — mantida.';
            iaLog('Cópia de dados do cabeçalho já aplicada numa tentativa anterior — mantida.', 'ok');
          } else {
          try {
            showOv('Copiando dados do cabeçalho entre etapas...');
            iaLog('Preparando cópia dos dados do cabeçalho da 1ª etapa para as demais...');
            const estrutura = await carregarEstruturaCopia(novoCodFluxo);
            const estPorEtapa = {};
            estrutura.forEach(e => { estPorEtapa[nkI(e.nomeEtapa)] = e; });
            const info = {
              codFluxo: novoCodFluxo, codCatalogo: servico.codCatalogo || 0,
              nomeCatalogo: servico.nome || '', codCliente: parseInt(paramClientes[activeClientIdx]?.valor, 10) || 0
            };
            const eF = estPorEtapa[nkI(primeiraEtapa)];
            const objs = []; const falhasCop = [];
            if (eF) {
              const camposF = await camposDeForm(eF.codFormulario);   // reusa o cache
              for (const etNome of p.etapas.slice(1)) {
                const eD = estPorEtapa[nkI(etNome)];
                if (!eD) { falhasCop.push(etNome + ' (etapa não encontrada)'); continue; }
                const camposD = await camposDeForm(eD.codFormulario);
                for (const c of cabecCopiar) {
                  const cF = camposF.find(x => nkI(x.nome) === nkI(c.nome));
                  const cD = camposD.find(x => nkI(x.nome) === nkI(c.nome));
                  if (!cF || !cD) continue;
                  objs.push(montarObjCopia(
                    { codEtapa: eF.codEtapa, nomeEtapa: eF.nomeEtapa }, cF,
                    { codEtapa: eD.codEtapa, nomeEtapa: eD.nomeEtapa }, cD, info));
                }
              }
              // UMA chamada em lote em vez de uma por campo
              iaLog('Enviando ' + objs.length + ' cópia(s) de campo em lote...');
              await postCopiasCampos(objs);
              L.copiaFeita = true;   // só marca APÓS o POST concluir — retomada não re-posta
            } else { falhasCop.push('1ª etapa não localizada na estrutura'); }
            copiaMsg = '\nCópia de dados (cabeçalho): ' + objs.length + ' campo(s)' + (falhasCop.length ? ' — ' + falhasCop.length + ' falha(s)' : ' ✓');
            iaLog('Cópia de dados do cabeçalho: ' + objs.length + ' campo(s) em 1 chamada.', falhasCop.length ? 'aviso' : 'ok');
          } catch (eC) { copiaMsg = '\nAtenção: cópia de dados falhou (' + eC.message + ').'; iaLog('Cópia de dados falhou: ' + eC.message, 'erro'); }
          }
        }

        // 4) ações e condições
        let acoesMsg = '';
        if (p.acoes.length) {
          showOv('Criando ações e condições...');
          iaLog('Criando ' + p.acoes.length + ' ação(ões) e condições...');
          const ar = await iaCriarAcoes(p, novoCodFluxo, formPorEtapa);
          acoesMsg = '\nAções: ' + ar.okAcoes + '/' + p.acoes.length + ', ' + ar.okRegras + ' condição(ões)' +
            (ar.falhas.length ? '\nFalhas: ' + ar.falhas.slice(0, 6).join('; ') : ' ✓');
          iaLog('Ações: ' + ar.okAcoes + '/' + p.acoes.length + ', ' + ar.okRegras + ' condição(ões).', ar.falhas.length ? 'aviso' : 'ok');
        }

        const integMsg = base.integracoes.length
          ? '\nIntegrações padrão: ' + integTot + ' aplicada(s)' + (integFalhas.length ? '\nFalhas: ' + integFalhas.slice(0, 5).join('; ') : ' ✓')
          : '';

        iaLog('Concluído. Fluxo "' + nomeFluxo + '" pronto.', 'ok');
        const totalPulados = Object.keys(L.formPulados).reduce((n, k) => n + L.formPulados[k].length, 0);
        if (totalPulados) {
          iaLog(totalPulados + ' campo(s) pulado(s) por dado inválido — veja as linhas acima.', 'aviso');
        }
        hideOv();
        fecharIaFluxoModal();
        // A CRIAÇÃO ESTÁ CONCLUÍDA AQUI (fluxo + formulários + vínculos gravados
        // no ACTO). Zera o livro-razão e fixa o estado de SUCESSO no painel.
        iaExecLedger = null;   // concluído: nada mais a retomar/recriar
        iaAutosaveLimpar();    // o rascunho virou fluxo no ACTO
        iaAcompTitulo('Fluxo criado ✓');
        iaAcompBusy(false);
        $('iaStatus2').textContent = '✓ Fluxo "' + nomeFluxo + '" criado (cod ' + novoCodFluxo + ') com ' + p.etapas.length + ' etapa(s).';
        // A recarga/seleção pós-sucesso é COSMÉTICA e NÃO faz parte da transação
        // de criação: um erro aqui (rede/502) não pode cair no catch de criação
        // (o ledger já foi zerado — "Tentar novamente" recriaria tudo). Fica em
        // try/catch PRÓPRIO, mantém o resultado como SUCESSO e, se falhar, dá um
        // aviso acionável — nunca ação de recriar.
        try {
          await selectClient(activeClientIdx);
          const idx = allFluxos.findIndex(f => String(f.codFluxo || f.codigo) === String(novoCodFluxo));
          if (idx >= 0) selectFluxo(idx);
          iaAcompAcao([{ texto: 'Fechar', tipo: 'ok', onClick: () => { iaLogFim(); } }]);
        } catch (eReload) {
          iaLog('O fluxo foi criado, mas a lista de fluxos não recarregou sozinha (' + eReload.message +
            '). Recarregue a lista ou atualize a página (F5) para vê-lo.', 'aviso');
          $('iaStatus2').textContent = '✓ Fluxo "' + nomeFluxo + '" criado (cod ' + novoCodFluxo + '). Recarregue a lista para vê-lo.';
          iaAcompAcao([
            { texto: 'Recarregar lista', tipo: 'a', onClick: () => { iaLogFim(); selectClient(activeClientIdx); } },
            { texto: 'Fechar', tipo: 'ok', onClick: () => { iaLogFim(); } }
          ]);
        }
      } catch (e) {
        // Falha no MEIO da criação: NÃO encerra sem saída. Mantém o painel de
        // acompanhamento à FRENTE, com o log do que já foi feito, e oferece
        // AÇÃO EM TELA. Para os DEMAIS erros: "Tentar novamente" retoma
        // preservando o progresso (livro-razão L). Para o erro de INSERÇÃO de
        // formulário por um campo específico, além disso oferece escolher um
        // campo da IA para remover e continuar (reenviar os mesmos campos
        // falharia para sempre).
        hideOv();
        iaLog('Erro: ' + e.message, 'erro');
        iaAcompBusy(false);
        if (L.fluxoIncerto) {
          iaAcompTitulo('Confirme o resultado do cadastro do fluxo');
          iaLog('O pedido foi enviado, mas o resultado é incerto. Não haverá novo envio sem reconciliação.', 'aviso');
          iaAcompAcao([
            { texto: 'Consultar fluxos e confirmar código', tipo: 'a', onClick: () => iaFluxoReverCriacao() },
            { texto: 'Fechar', tipo: 's', onClick: () => iaLogFim() }
          ]);
        } else if (L.subformIncerto) {
          iaAcompTitulo('Confirme o resultado antes de retomar');
          iaLog('Não repetiremos a inserção sem confirmação. Confira o cadastro criado no ACTO e associe seu código.', 'aviso');
          iaAcompAcao([
            { texto: 'Consultar cadastro e confirmar código', tipo: 'a', onClick: () => iaSubformReverCriacao() },
            { texto: 'Fechar', tipo: 's', onClick: () => iaLogFim() }
          ]);
        } else if (e && e.tipo === 'form-insert' && Array.isArray(e.camposEtapa) && e.camposEtapa.length) {
          iaAcompTitulo('O ACTO recusou um formulário');
          iaAcompTratarErroForm(e);
          iaAcompAcao([
            { texto: 'Fechar', tipo: 's', onClick: () => { iaLogFim(); } },
            { texto: 'Tentar novamente', tipo: 's', onClick: () => { iaAcompLimparExtra(); iaExecutarPlano(true); } },
            { texto: 'Remover campo e continuar', tipo: 'a', onClick: () => { iaRemoverCampoSelecionado(); } }
          ]);
        } else if (L.codFluxo == null && (!L.fluxoTentado || L.fluxoRejeitado)) {
          iaAcompTitulo(L.fluxoRejeitado ? 'O ACTO recusou o cadastro — revise os dados' : 'Revise antes de criar — nenhum cadastro foi enviado');
          iaAcompAcao([
            { texto: 'Voltar ao rascunho / revisar vínculos', tipo: 'a', onClick: () => {
              if (iaExecLedger !== L || L.executando || L.codFluxo != null || L.fluxoIncerto ||
                (L.fluxoTentado && !L.fluxoRejeitado)) return;
              iaExecLedger = null; iaLogFim(); iaRenderRascunho();
              $('iaSubformStatus').textContent = e.message;
            } }
          ]);
        } else {
          iaAcompTitulo('Erro ao criar o fluxo');
          iaAcompAcao([
            { texto: 'Fechar', tipo: 's', onClick: () => { iaLogFim(); } },
            { texto: 'Tentar novamente (mantém o já criado)', tipo: 'a', onClick: () => { iaExecutarPlano(true); } }
          ]);
        }
        $('iaStatus2').textContent = 'Erro ao criar: ' + e.message + ' (veja o acompanhamento)';
      } finally {
        L.executando = false;
        $('iaBtnCriar').disabled = false;
      }
    }

    // cria as ações do plano: mapeia o NOME da ação para o codAcao real do fluxo
    // (Fluxo/ObterAcoes), grava a ação (AtualizarEtapaAcao) e depois cada
    // condição (InserirEtapaAcoesRegra), remapeando etapas/campos por nome
    async function iaCriarAcoes(plano, novoCodFluxo, formPorEtapa) {
      const nk = s => String(s || '').trim().toUpperCase();
      const etsNovas = (await etapasDoFluxo(novoCodFluxo)).filter(e => e.codEtapa > 0);
      const codEtapaPorNome = {};
      etsNovas.forEach(e => { codEtapaPorNome[nk(e.nome)] = e.codEtapa; });

      // tipos de ação disponíveis no fluxo → codAcao por nome
      let tipos = [];
      try {
        const rt = await fetchRetry(ACTO + '/api/Fluxo/ObterAcoes?codFluxo=' + novoCodFluxo);
        tipos = rt.ok ? extrairArray(await rt.json()) : [];
      } catch (_) { /* sem tipos: todas as ações falham com aviso */ }
      const codAcaoPorNome = {};
      tipos.forEach(t => { codAcaoPorNome[nk(t.nome || t.descricao)] = t.codAcao ?? t.codigo; });

      const camposCache = {};
      const camposDe = async (codForm) => {
        if (!camposCache[codForm]) {
          const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + codForm);
          camposCache[codForm] = r.ok ? extrairArray(await r.json()) : [];
        }
        return camposCache[codForm];
      };

      let okAcoes = 0, okRegras = 0;
      const falhas = [];
      const gruposVistos = new Set();
      for (const a of plano.acoes) {
        const codEtapa = codEtapaPorNome[nk(a.etapa)];
        const codAcao = codAcaoPorNome[nk(a.acao)];
        if (!codEtapa) { falhas.push(a.acao + ' (etapa ' + a.etapa + ' não encontrada)'); continue; }
        if (!codAcao) { falhas.push(a.acao + ' (tipo de ação inexistente no fluxo)'); continue; }
        const destinos = a.destinos.map(n => codEtapaPorNome[nk(n)]).filter(Boolean);
        try {
          const payload = {
            codFluxo: String(novoCodFluxo), codEtapa: String(codEtapa), seqReprovacao: 0, codCliente: 0,
            codAcao, codEtapaSeguinte: 0, codGrupoRegra: 0, nome: a.acao,
            etapaSeguinteFim: destinos.length ? 0 : 1, regras: [], ordem: 0, criterio: 0,
            nomeEtapaSeguinte: '', etapasDestino: destinos, confirmacao: 0,
            textoConfirmacao: '', textoEtapaNaoEncontrada: '', etapaAcoesIntegracao: []
          };
          const ra = await fetchRetry(ACTO + '/api/Etapa/AtualizarEtapaAcao', {
            method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
          });
          const da = await ra.json().catch(() => ({}));
          if (!ra.ok || da?.result === false) throw new Error(da?.message || 'HTTP ' + ra.status);
          okAcoes++;
          await pausa(200);

          if (!a.condicoes.length) continue;
          // localiza o grupo que o servidor criou para esta ação
          const ro = await fetchRetry(ACTO + '/api/Etapa/ObterEtapaAcoes?codEtapa=' + codEtapa + '&codFluxo=' + novoCodFluxo);
          const novas = ro.ok ? extrairArray(await ro.json()) : [];
          const cand = novas.filter(x => x.codAcao === codAcao && nk(x.nome) === nk(a.acao) && x.codGrupoRegra);
          const alvo = cand.find(x => !gruposVistos.has(x.codGrupoRegra)) || cand[cand.length - 1];
          if (!alvo) { falhas.push(a.acao + ' (grupo p/ condições não localizado)'); continue; }
          gruposVistos.add(alvo.codGrupoRegra);

          for (const c of a.condicoes) {
            const codFormCampo = formPorEtapa[nk(c.etapaCampo)];
            const codEtapaCampo = codEtapaPorNome[nk(c.etapaCampo)];
            if (!codFormCampo || !codEtapaCampo) { falhas.push('condição ' + c.campo + ' (etapa/form do campo não mapeado)'); continue; }
            const campo = (await camposDe(codFormCampo)).find(x => nk(x.nome) === nk(c.campo));
            if (!campo) { falhas.push('condição ' + c.campo + ' (campo não encontrado)'); continue; }
            const pr = {
              codRegra: 0, codGrupoRegra: alvo.codGrupoRegra, codFluxo: 0, codEtapa: codEtapaCampo,
              codCliente: 0, codAcao: 0, codFormularioCampo: campo.codFormularioCampo,
              codFormulario: codFormCampo, valor: c.valor, codEtapaSeguinte: 0, condicao: 1
            };
            const rr = await fetchRetry(ACTO + '/api/Etapa/InserirEtapaAcoesRegra', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pr)
            });
            const dr = await rr.json().catch(() => ({}));
            if (!rr.ok || dr?.result === false) { falhas.push('condição ' + c.campo + ' (' + (dr?.message || 'HTTP ' + rr.status) + ')'); continue; }
            okRegras++;
            await pausa(200);
          }
        } catch (e) { falhas.push(a.acao + ' (' + e.message + ')'); }
      }
      return { okAcoes, okRegras, falhas };
    }

