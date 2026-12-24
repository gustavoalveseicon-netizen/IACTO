// Implantação IA · assistente-ia
// Assistente de IA: chamada ao provedor, custo estimado e geração de campos.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── ASSISTENTE IA ────────────────────────────────────────────────────────
    // `configurada` no lugar de `apiKey`: o hub informa SE existe chave, nunca qual é.
    let aiConfig = { provider: 'gemini', configurada: false, model: 'gemini-flash-latest' };
    let aiConfigLoaded = false;

    // Consulta no servidor se há IA configurada.
    async function loadAiConfig() {
      try {
        const tok = localStorage.getItem(SIGA_TOKEN_KEY);
        if (!tok) return;
        const r = await fetch(SIGA_API + '/api/siga/ai-config', {
          headers: { 'Authorization': 'Bearer ' + tok }
        });
        if (r.ok) {
          aiConfig = await r.json();
          aiConfigLoaded = true;
        }
      } catch { /* silencioso — config indisponível */ }
    }

    // ── custo estimado da chamada de IA ──
    // Preços de tabela (US$ por 1M de tokens, [entrada, saída]) e câmbio fixo
    // aproximado — o valor mostrado é uma ESTIMATIVA, não fatura.
    const IA_PRECOS_USD = [
      [/gemini.*flash-lite/i, [0.10, 0.40]],
      [/gemini.*flash/i, [0.30, 2.50]],
      [/gemini.*pro/i, [1.25, 10.00]],
      [/gpt-4o-mini/i, [0.15, 0.60]],
      [/gpt-4o/i, [2.50, 10.00]],
      [/gpt-4\.1-nano/i, [0.10, 0.40]],
      [/gpt-4\.1-mini/i, [0.40, 1.60]],
      [/gpt-4\.1/i, [2.00, 8.00]],
      [/gpt-5-nano/i, [0.05, 0.40]],
      [/gpt-5-mini/i, [0.25, 2.00]],
      [/gpt-5/i, [1.25, 10.00]],
      [/o[13](-mini)?/i, [1.10, 4.40]],
    ];
    const IA_USD_BRL = 5.50; // câmbio estimado US$ → R$

    let iaUltimoUso = null; // { entrada, saida } da última chamada

    // linha "Tokens: … · custo estimado R$ …" da última chamada (ou '')
    function iaCustoHtml() {
      if (!iaUltimoUso) return '';
      const { entrada, saida } = iaUltimoUso;
      const fmtTok = n => n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + ' mil' : String(n);
      let custo = '';
      if (aiConfig.provider === 'copilot') {
        // Copilot cobra por assinatura, não por token — não há custo unitário.
        custo = ' · incluído na assinatura do GitHub Copilot';
      } else {
        const preco = (IA_PRECOS_USD.find(([re]) => re.test(aiConfig.model || '')) || [])[1];
        custo = preco
          ? (() => {
              const brl = ((entrada * preco[0] + saida * preco[1]) / 1e6) * IA_USD_BRL;
              return ' · custo estimado <b>R$ ' + (brl < 0.01 ? brl.toFixed(4) : brl.toFixed(2)).replace('.', ',') + '</b>';
            })()
          : ' · preço do modelo "' + esc(aiConfig.model || '?') + '" desconhecido';
      }
      return '<div style="font-size:11px;color:var(--t3);margin-top:4px">Tokens: '
        + fmtTok(entrada) + ' entrada + ' + fmtTok(saida) + ' saída' + custo + '</div>';
    }

    // Chama o LLM configurado e devolve o texto cru da resposta (espera-se JSON).
    // Extraída de generateFormFromAI para servir também o gerador de fluxo.
    // Guarda os tokens consumidos em iaUltimoUso para o cálculo de custo.
    // Confirmação assíncrona por modal — substitui confirm() nativo (trava a
    // aba e a automação do navegador; proibido pelo padrão visual do ACTO AI).
    let _confirmResolve = null;
    // Confirmação em janela própria (substitui confirm()).
    function confirmarAsync(mensagem, titulo) {
      $('confirmTitulo').textContent = titulo || 'Confirmar';
      $('confirmMsg').textContent = mensagem;
      $('confirmModal').classList.add('on');
      return new Promise(res => { _confirmResolve = res; });
    }
    // Responde a confirmação aberta.
    function confirmResolver(valor) {
      $('confirmModal').classList.remove('on');
      if (_confirmResolve) { _confirmResolve(valor); _confirmResolve = null; }
    }

    // Envia o prompt à IA configurada e devolve o texto.
    async function chamarIA(prompt) {
      iaUltimoUso = null;
      // Chamada de IA sem retry (evitar cobrar 2x o provedor) mas com o mesmo
      // timeout de 30s usado em fetchRetry — sem isso, uma IA que não responde
      // trava a UI indefinidamente.
      const fetchIA = async (url, opts) => {
        const ctrl = new AbortController();
        // 115s: acima dos 110s que o hub espera do provedor, para receber o
        // erro tratado dele em vez de desistir antes; e abaixo dos 120s de
        // `proxy_read_timeout` do nginx. Gerar o plano de um fluxo inteiro
        // passa fácil dos 30s que valiam aqui antes.
        const timer = setTimeout(() => ctrl.abort(), 115000);
        try {
          return await fetch(url, { ...(opts || {}), signal: ctrl.signal });
        } catch (e) {
          if (e.name === 'AbortError') throw new Error('O provedor de IA não respondeu em 115s. '
            + 'Tente de novo com um pedido menor (menos etapas ou menos campos por etapa) '
            + 'ou configure outro modelo no Painel Administrativo.');
          throw e;
        } finally { clearTimeout(timer); }
      };
      // Gemini, OpenAI, Anthropic e Groq passam pelo hub, como o Copilot sempre
      // passou. Até 12/08/2026 o navegador recebia a apiKey e chamava o
      // provedor direto — qualquer usuário do ACTO AI extraía a chave pelo
      // DevTools. O hub guarda a chave, aplica o mesmo timeout e registra quem
      // consumiu.
      if (['gemini', 'openai', 'anthropic', 'groq'].includes(aiConfig.provider)) {
        const res = await fetchIA(SIGA_API + '/api/siga/ia', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + (localStorage.getItem(SIGA_TOKEN_KEY) || '')
          },
          body: JSON.stringify({ prompt })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Erro na chamada de IA');
        if (data.usage) iaUltimoUso = {
          entrada: data.usage.entrada || 0,
          saida: data.usage.saida || 0
        };
        return data.text || '';
      }
      if (aiConfig.provider === 'copilot') {
        // A API do Copilot não aceita chamadas do browser (CORS) — o hub troca
        // o token do GitHub pelo token de sessão e faz a chamada de chat.
        const res = await fetchIA(SIGA_API + '/api/siga/ia-copilot', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + (localStorage.getItem(SIGA_TOKEN_KEY) || '')
          },
          body: JSON.stringify({ prompt })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Erro na API do GitHub Copilot');
        if (data.usage) iaUltimoUso = {
          entrada: data.usage.entrada || 0,
          saida: data.usage.saida || 0
        };
        return data.text || '';
      }
      throw new Error('Provedor de IA não suportado: ' + aiConfig.provider);
    }

    // A IA às vezes embrulha o JSON em markdown, escreve texto antes/depois ou
    // — pior — para no meio quando bate o limite de tokens. `JSON.parse` cru
    // nesses casos estoura com "Unterminated string in JSON at position N",
    // que não diz ao usuário nem o que houve nem o que fazer. Aqui limpa o que
    // dá para limpar e, quando o JSON está mesmo incompleto, explica o motivo.
    function iaParseJson(bruto) {
      const bruto2 = String(bruto || '').replace(/```(?:json)?/gi, '').trim();
      if (!bruto2) throw new Error('A IA devolveu uma resposta vazia. Tente novamente.');
      const s = iaEscaparControleEmStrings(bruto2);
      try { return JSON.parse(s); } catch (_) { /* tenta recortar abaixo */ }
      // recorta do primeiro delimitador de objeto/array até o último fechamento
      const cand = ['{', '['].map(c => s.indexOf(c)).filter(i => i >= 0);
      const ini = cand.length ? Math.min(...cand) : -1;
      const fim = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
      if (ini >= 0 && fim > ini) {
        try { return JSON.parse(s.slice(ini, fim + 1)); } catch (_) { /* segue para o erro */ }
      }
      throw new Error('A IA devolveu um JSON incompleto — a resposta provavelmente foi cortada por limite de tokens. '
        + 'Peça menos etapas/campos de uma vez, ou peça ao administrador um modelo com saída maior no Painel Administrativo.');
    }

    // O modelo às vezes devolve texto com quebra de linha CRUA dentro de uma
    // string JSON (em vez de "\n" escapado) — comum em legendas/descrições
    // longas. `JSON.parse` rejeita isso com "Bad control character in string
    // literal", sem indicar a causa. Só mexe no que está DENTRO de aspas (o
    // resto do documento — chaves, vírgulas — segue intacto).
    function iaEscaparControleEmStrings(s) {
      let out = '';
      let dentroDeString = false;
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (dentroDeString) {
          if (c === '\\') { out += c + (s[i + 1] || ''); i++; continue; }
          if (c === '"') { dentroDeString = false; out += c; continue; }
          if (c === '\n') { out += '\\n'; continue; }
          if (c === '\r') { out += '\\r'; continue; }
          if (c === '\t') { out += '\\t'; continue; }
          out += c;
          continue;
        }
        if (c === '"') dentroDeString = true;
        out += c;
      }
      return out;
    }

    // Abre o assistente de IA de formulário.
    async function openAiModal() {
      $('aiPurpose').value = '';
      $('aiDataDict').value = '';
      $('aiLayoutRef').value = '';
      refFormReset('ai');
      $('aiEditarWrap').style.display = campos.length ? '' : 'none';
      $('aiEditarAtual').checked = false;
      $('aiStatus').innerHTML = '';
      $('btnGenerateAi').disabled = false;
      $('aiModal').classList.add('on');
      // tenta (re)carregar a config na abertura — o load inicial pode ter
      // ocorrido antes do login ou falhado
      if (!aiConfigLoaded || !aiConfig.configurada) {
        $('aiStatus').innerHTML = '<span style="color:var(--t3)">Carregando configuração da IA...</span>';
        await loadAiConfig();
        $('aiStatus').innerHTML = (!aiConfigLoaded || !aiConfig.configurada)
          ? '<span style="color:var(--danger)">⚠ A IA não está configurada. Peça ao administrador para configurar no Painel Administrativo.</span>'
          : '';
      }
    }
    // Fecha o assistente de IA.
    function closeAiModal() {
      $('aiModal').classList.remove('on');
    }

    // Regras de campo do ACTO. Vivem fora de `generateFormFromAI` porque o
    // painel do Copilot monta o MESMO prompt para o modo copiar e colar — duas
    // cópias divergiriam na primeira correção.
    const AI_REGRAS_OPCOES = `- OPÇÕES de Radio (tipoCampo 5) e Combobox (7): use "opcoes": [{"descricao":"Opção exata","valor":"Opção exata"}].
  "descricao" DENTRO do item é o Texto em Itens/Fontes de Dados (interno); "valor" é o Valor.
  Quando o usuário determinar as opções, copie Texto e Valor EXATAMENTE como solicitados,
  preservando acentos, maiúsculas/minúsculas, espaços e pontuação. Se só determinar nomes, use cada
  nome nos dois atributos. Não abrevie nem invente códigos; preserve valores distintos quando pedidos.
  Nunca coloque a lista na "descricao" DO CAMPO: ela é somente texto de ajuda, independente das opções.
  Em campos novos de lista fixa, sempre informe "opcoes". Em ajustes, omita "opcoes" para manter a fonte
  e seus valores; "opcoes":[] limpa explicitamente todos os itens. Uma lista fornecida substitui a lista
  interna inteira e também substitui um vínculo externo SOMENTE quando o usuário pedir opções internas.
  "origemFonte" e "codDomProcesso" no resumo são contexto somente: preserve fontes externas, não copie
  seus valores resolvidos como opções internas. Não invente IDs de itens nem codFonte.`;

    // Regras de campo do ACTO. Vivem fora de `generateFormFromAI` porque o
    // painel do Copilot monta o MESMO prompt para o modo copiar e colar — duas
    // cópias divergiriam na primeira correção.
    const AI_REGRAS_CAMPOS = `
REGRAS:
${AI_REGRAS_OPCOES}
- "tipoCampo" usa os códigos do ACTO: 1 = Label (texto fixo/título), 2 = Caixa de Texto,
  3 = Área de Texto (texto longo), 4 = Checkbox (sim/não), 5 = Radio, 7 = Combobox (lista de opções
  fixas cadastradas manualmente), 9 = Data, 11 = Arquivo (anexo/upload),
  21 = Entidade de Negócio (campo de BUSCA/vínculo a um cadastro já existente no ACTO —
  ex.: cliente, servidor, unidade, processo — NÃO é uma lista de opções fixas; use 21 em vez
  de 7 sempre que o campo for para pesquisar/selecionar um registro já cadastrado no sistema,
  e use 7/Combobox só quando as opções forem um conjunto fixo e pequeno definido por você).
- "nome" em MAIÚSCULAS, sem espaços/acentos, com prefixo pelo tipo: LBL_ (1), TXT_ (2), TXA_ (3),
  CHK_ (4), RAD_ (5), CBO_ (7), DT_ (9), ARQ_ (11), ENT_ (21). Nomes devem ser únicos.
- "largura" na grade de 1 a 12 (12 = linha inteira, 6 = metade); os campos fluem em sequência
  na grade, quebrando de linha quando a soma passa de 12.
- Campos Caixa de Texto (tipoCampo 2) podem ter "mascara" quando o conteúdo tiver formato
  conhecido: maskcpf (CPF), maskcnpj (CNPJ), maskcep (CEP), maskphone (telefone fixo),
  maskphonecel (celular), maskrg (RG), masknumber (número), maskdecimal (decimal),
  maskmoney (moeda), maskdate (data digitada). Ex.: campo CPF → "mascara": "maskcpf".
  Sem formato conhecido, omita "mascara".
- Endereço nunca é um campo só: TXT_CEP (maskcep), TXT_TIPO_LOGRADOURO, TXT_LOGRADOURO, TXT_NUMERO,
  TXT_COMPLEMENTO, TXT_BAIRRO, TXT_CIDADE, TXT_UF.
- Liste os campos na ordem lógica de preenchimento.`;

    // Contrato de ajuste: a IA devolve só o que muda, nunca o formulário inteiro.
    const AI_CONTRATO_AJUSTE = `{"criar":[{"nome":"TXT_NOME_COMPLETO","legenda":"Nome Completo","tipoCampo":2,"largura":6,"obrigatorio":true}],"alterar":[{"codFormularioCampo":123,"legenda":"Novo rótulo"}],"excluir":[124]}
- Use só as chaves necessárias. NUNCA devolva campo que não muda: o que você não citar fica como está.
- "alterar": "codFormularioCampo" (ou "campo":"<nome>") + somente as propriedades que mudam (legenda, descricao, obrigatorio, largura, mascara, opcoes).
- "excluir": códigos ou nomes, só quando eu pedir para remover.
- "criar": só os campos novos; omita "descricao" vazia. Trocar nome ou tipo de um campo existente = excluir e criar (avise).`;
    const AI_FORMATO_LINHA = 'uma linha por campo: codFormularioCampo|nome|legenda|tipoCampo|largura|extras';

    const AI_TIPOS_VALIDOS = [1, 2, 3, 4, 5, 7, 9, 11, 21];
    const AI_MASCARAS_VALIDAS = ['maskcpf', 'maskcnpj', 'maskcep', 'maskphone', 'maskphonecel', 'maskrg',
      'masknumber', 'maskdecimal', 'maskmoney', 'maskdate', 'maskboletobancario'];

    // Resumo das opções de um campo de lista para o prompt.
    function aiResumoOpcoes(c) {
      if (![5, 7].includes(Number(c.codCampo))) return {};
      if (campoTemFonteExterna(c)) return { origemFonte: Number(c.origemFonte) || Number(c.externo) || 2, codDomProcesso: c.codDomProcesso || 0 };
      return {
        origemFonte: 0,
        ...(Array.isArray(c.opcoes) ? { opcoes: c.opcoes.map(it => ({ descricao: it.descricao, valor: it.valor })) } : {})
      };
    }

    // Valida as opções devolvidas pela IA.
    function aiValidarOpcoes(item) {
      if (!Object.hasOwn(item, 'opcoes')) return;
      if (!Array.isArray(item.opcoes) || item.opcoes.some(it =>
        typeof (typeof it === 'string' ? it : it?.descricao) !== 'string' ||
        !(typeof it === 'string' ? it : it.descricao).trim() ||
        (typeof it !== 'string' && Object.hasOwn(it, 'valor') && typeof it.valor !== 'string'))) {
        throw new Error('Opções inválidas: use opcoes como lista de itens com descricao e valor, ou [] para limpar. Não use a descrição do campo como lista.');
      }
    }

    // Aplica as opções da IA ao campo.
    function aiAplicarOpcoes(c, item, resumo = aiResumoOpcoes(c)) {
      aiValidarOpcoes(item);
      if (!Object.hasOwn(item, 'opcoes') || ![5, 7].includes(Number(c.codCampo))) return;
      // Eco do contexto não é substituição. Preserva valores distintos de Texto,
      // seleção padrão e IDs locais. A ordem das chaves do JSON não é alteração.
      const assinatura = lista => JSON.stringify(lista.map(it =>
        typeof it === 'string' ? [it, it] : [it?.descricao, it?.valor]));
      if (item.opcoes.length && Array.isArray(resumo.opcoes) && assinatura(item.opcoes) === assinatura(resumo.opcoes)) return;
      const anteriores = campoTemFonteExterna(c) ? [] : (c.opcoes || []);
      const usados = new Set();
      const itens = item.opcoes.map(it => {
        const texto = typeof it === 'string' ? it : it.descricao;
        const candidatos = anteriores.filter(o => o.descricao === texto);
        const anterior = candidatos.length === 1 && !usados.has(candidatos[0]) ? candidatos[0] : null;
        if (anterior) usados.add(anterior);
        const selecionado = anterior && flag(anterior.selecionado) ? 1 : 0;
        return {
          ...(anterior || {}), descricao: texto, valor: typeof it === 'string' ? it : (it.valor ?? texto), externo: 0,
          selecionado, selecionadoDesc: selecionado ? 'Sim' : 'Não'
        };
      });
      aplicarItensInternos(c, itens);
    }

    // Resumo do formulário aberto, no mesmo formato que a IA devolve. Serve de
    // contexto tanto para o modal quanto para o prompt base do Copilot.
    function aiResumoFormularioAtual() {
      return campos.map(c => ({
        codFormularioCampo: c.codFormularioCampo,
        nome: c.nome || '',
        legenda: c.legenda || '',
        descricao: c.descricao || '',
        tipoCampo: c.codCampo,
        largura: campoLargura(c),
        obrigatorio: flag(c.mandatoryActo),
        ...aiResumoOpcoes(c),
        ...(c.codCampo === 2 && c.mask && c.mask !== '0' ? { mascara: c.mask } : {}),
        secao: c.codFormularioCampoPai,
        ordem: c.ordenacao || 0,
        ...(c.codCampo === 24 && parseInt(c.codFormularioSub, 10) > 0 ? { subformulario: parseInt(c.codFormularioSub, 10) } : {})
      }));
    }

    // Versão enxuta do resumo para o prompt: só o que difere do padrão.
    function aiLinhasCampos(lista) {
      const texto = v => (/[|\n\r]/.test(v) ? JSON.stringify(v) : v);
      return lista.map(c => {
        const extras = [
          c.obrigatorio ? 'obrig' : '',
          c.mascara ? 'mascara=' + c.mascara : '',
          c.subformulario ? 'subformulario=' + c.subformulario : '',
          c.origemFonte ? 'fonte=externa' : '',
          c.descricao ? 'descricao=' + JSON.stringify(c.descricao) : '',
          c.opcoes && c.opcoes.length
            ? 'opcoes=' + JSON.stringify(c.opcoes.map(o => (o.descricao === o.valor ? o.descricao : o))) : '',
        ].filter(Boolean);
        return [c.codFormularioCampo, c.nome, texto(c.legenda), c.tipoCampo, c.largura, ...extras]
          .filter(v => v !== undefined).join('|');
      });
    }

    // Resposta no formato de ajuste: {"criar":[],"alterar":[],"excluir":[]}.
    function aiEhAjuste(o) {
      return !!o && typeof o === 'object' && !Array.isArray(o)
        && !o.etapas && !o.formularios && !o.acao && !o.consulta
        && ['criar', 'alterar', 'excluir'].some(k => Array.isArray(o[k]));
    }

    // Localiza o campo citado pela IA por código, nome ou legenda, sem ambiguidade.
    function aiAcharCampo(ref) {
      const alvo = String((ref && typeof ref === 'object' ? ref.codFormularioCampo ?? ref.campo ?? ref.nome : ref) ?? '').trim();
      const iguais = valor => String(valor ?? '').trim().toLowerCase() === alvo.toLowerCase();
      let achados = alvo ? campos.filter(c => String(c.codFormularioCampo) === alvo) : [];
      if (alvo && !achados.length) achados = campos.filter(c => iguais(c.nome));
      if (alvo && !achados.length) achados = campos.filter(c => iguais(c.legenda));
      if (achados.length !== 1) {
        throw new Error(achados.length
          ? `Há mais de um campo "${alvo}" no formulário: informe o nome do campo. Nada foi alterado.`
          : `Não achei o campo "${alvo}" no formulário. Nada foi alterado.`);
      }
      return achados[0];
    }

    // Altera só o que veio diferente do resumo atual; devolve se o campo mudou de fato.
    function aiAlterarCampo(c, item, atual) {
      const muda = (chave, vazio = '') => item[chave] !== undefined && String(item[chave]) !== String(atual[chave] ?? vazio);
      const foto = () => JSON.stringify([c.legenda, c.descricao, c.mandatoryActo, c.mandatoryPortal,
        c.colbsxs, c.colbssm, c.colbsmd, c.colbslg, c.colbsxl, c.mask, c.opcoes, c.origemFonte, c.externo, c.codDomProcesso]);
      const antes = foto();
      if (muda('legenda') && c.legenda !== undefined) c.legenda = item.legenda;
      if (muda('descricao') && c.descricao !== undefined) c.descricao = item.descricao;
      if (item.obrigatorio !== undefined && !!item.obrigatorio !== atual.obrigatorio) {
        c.mandatoryActo = c.mandatoryPortal = item.obrigatorio ? 1 : 0;
      }
      if (item.largura && muda('largura')) {
        const w = Math.min(12, Math.max(1, parseInt(item.largura, 10) || 12));
        c.colbsxs = c.colbssm = c.colbsmd = c.colbslg = c.colbsxl = w;
      }
      if (c.codCampo === 2 && muda('mascara')) {
        c.mask = AI_MASCARAS_VALIDAS.includes(String(item.mascara)) ? String(item.mascara) : '0';
      }
      aiAplicarOpcoes(c, item);
      return foto() !== antes;
    }

    // Aplica no canvas os campos devolvidos pela IA. Extraída de
    // `generateFormFromAI` para o painel do Copilot poder aplicar a MESMA
    // resposta — vinda do modal ou colada à mão — sem duplicar a lógica.
    // Aceita o ajuste {criar, alterar, excluir} ou um array de campos; um array
    // nunca exclui: omitir um campo não pode apagá-lo. Devolve a frase de
    // status; lança sem alterar nada quando a resposta não é aproveitável.
    // `protegidos`: ids que não podem ser excluídos (cabeçalho/rodapé do base
    // no formulário do rascunho).
    function aiAplicarCampos(resposta, editarAtual, protegidos) {
      const objetos = lista => (Array.isArray(lista) ? lista : []).filter(i => i && typeof i === 'object');
      let criar = [], alterar = [], excluir = [];
      if (aiEhAjuste(resposta)) {
        criar = objetos(resposta.criar);
        alterar = objetos(resposta.alterar);
        excluir = Array.isArray(resposta.excluir) ? resposta.excluir : [];
      } else {
        objetos(resposta).forEach(item => {
          const existe = editarAtual && item.codFormularioCampo != null
            && campos.some(c => String(c.codFormularioCampo) === String(item.codFormularioCampo));
          (existe ? alterar : criar).push(item);
        });
      }
      // Valida e resolve tudo antes de mexer: erro não pode deixar metade aplicada.
      [...criar, ...alterar].forEach(aiValidarOpcoes);
      const alvos = alterar.map(item => [aiAcharCampo(item), item]);
      const remover = new Set(excluir.map(ref => aiAcharCampo(ref)));
      if (!criar.length && !alvos.length && !remover.size) {
        throw new Error('A resposta da IA não trouxe nenhuma mudança — nada foi alterado.');
      }
      const clampW = v => Math.min(12, Math.max(1, parseInt(v, 10) || 12));
      const criarCampoIA = (item, pai, ordem) => {
        let cod = parseInt(item.tipoCampo, 10);
        if (!AI_TIPOS_VALIDOS.includes(cod)) cod = 2;
        const campo = novoCampoActo(cod);
        let nome = String(item.nome || campo.nome).toUpperCase()
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .replace(/[^A-Z0-9_]/g, '_').replace(/_{2,}/g, '_');
        let sufixo = 1;
        const base = nome;
        while (campos.some(c => String(c.nome || '').toUpperCase() === nome)) { nome = base + '_' + (++sufixo); }
        campo.nome = campo.title = nome;
        if (campo.legenda !== undefined) campo.legenda = item.legenda || nome;
        if (campo.descricao !== undefined) campo.descricao = item.descricao || '';
        campo.mandatoryActo = campo.mandatoryPortal = item.obrigatorio ? 1 : 0;
        const w = clampW(item.largura);
        campo.colbsxs = campo.colbssm = campo.colbsmd = campo.colbslg = campo.colbsxl = w;
        if (cod === 2 && item.mascara && AI_MASCARAS_VALIDAS.includes(String(item.mascara))) {
          campo.mask = String(item.mascara);
        }
        campo.codFormularioCampoPai = pai;
        campo.ordenacao = ordem;
        aiAplicarOpcoes(campo, item);
        campo.campoNovoIA = true;   // pinta de verde no canvas até o próximo pedido (ver fieldColHtml)
        return campo;
      };

      // Só o lote MAIS RECENTE fica verde: sem limpar, cada pedido somaria
      // destaque e em duas rodadas o formulário inteiro estaria verde.
      campos.forEach(c => { delete c.campoNovoIA; });

      // Só o que mudou de fato é marcado, para o salvamento não reenviar o resto ao ACTO.
      const atuais = aiResumoFormularioAtual();
      let alterados = 0;
      alvos.forEach(([c, item]) => {
        if (!aiAlterarCampo(c, item, atuais[campos.indexOf(c)])) return;
        c.campoAlterado = true;
        alterados++;
      });
      const antes = campos.length;
      campos = campos.filter(c => !remover.has(c) || (protegidos && protegidos.has(c.codFormularioCampo)));
      const excluidos = antes - campos.length;
      if (selCampo && !campos.includes(selCampo)) { selCampo = null; clearProps(); }
      selCampos = selCampos.filter(c => campos.includes(c));
      renderMultiBar();
      // Campos novos vão juntos para uma seção nova no fim.
      const pais = campos.map(c => parseInt(c.codFormularioCampoPai, 10) || 0);
      const paiNovo = (pais.length ? Math.max(...pais) : 0) + 1;
      criar.forEach((item, i) => campos.push(criarCampoIA(item, paiNovo, i + 1)));
      const statusMsg = editarAtual
        ? alterados + ' alterado(s), ' + excluidos + ' excluído(s), ' + criar.length + ' criado(s).'
        : criar.length + ' campo(s) gerados e adicionados na mesma seção.';

      buildTree();
      renderCanvas();
      if (selCampo) fillProps(selCampo);
      return statusMsg;
    }

    // Normaliza a resposta da IA para um array de campos (ela às vezes embrulha
    // em {"campos":[...]}).
    function aiExtrairCampos(bruto) {
      let parsed = iaParseJson(bruto);
      if (aiEhAjuste(parsed)) return parsed;
      if (parsed && !Array.isArray(parsed)) {
        if (parsed.campos) parsed = parsed.campos;
        else parsed = Object.values(parsed)[0];
      }
      if (!Array.isArray(parsed) || !parsed.length) throw new Error('A IA não retornou um array de campos válido.');
      return parsed;
    }

    // Gera campos do formulário a partir do pedido.
    async function generateFormFromAI() {
      if (!aiConfig.configurada) {
        alert('A IA não está configurada. Peça ao administrador para configurar o Assistente de IA no Painel Administrativo (admin).');
        return;
      }
      const purpose = $('aiPurpose').value.trim();
      const dict = $('aiDataDict').value.trim();
      const layout = $('aiLayoutRef').value.trim();
      const refCtx = refFormContexto('ai');

      if (!purpose) {
        alert('Descreva para que serve o formulário.');
        return;
      }

      const editarAtual = campos.length > 0 && $('aiEditarAtual').checked;

      $('btnGenerateAi').disabled = true;
      $('aiStatus').innerHTML = '<span style="color:var(--blue)">' + (editarAtual ? 'Editando formulário' : 'Gerando formulário') + '... aguarde.</span>';

      const REGRAS = AI_REGRAS_CAMPOS;

      let prompt;
      if (editarAtual) {
        // cópia resumida do formulário atual para a IA editar
        const resumo = aiResumoFormularioAtual();
        prompt = `
Você é um assistente especializado em formulários do sistema ACTO.
O usuário quer ALTERAR o formulário existente abaixo conforme o pedido dele.
Seu retorno DEVE SER EXCLUSIVAMENTE um JSON válido, SÓ com o que muda, neste formato:
${AI_CONTRATO_AJUSTE}
${REGRAS}

Pedido do usuário:
${purpose}
${dict ? '\nDicionário de Dados:\n' + dict : ''}
${layout ? '\nLayout de Referência:\n' + layout : ''}
${refCtx}

Formulário atual (${AI_FORMATO_LINHA}):
${aiLinhasCampos(resumo).join('\n')}
      `;
      } else {
        prompt = `
Você é um assistente especializado na criação de formulários para um sistema chamado ACTO.
O usuário descreveu a finalidade do formulário abaixo. Gere a lista de campos adequada a essa finalidade${dict ? ', usando o dicionário de dados fornecido' : ''}${layout ? ' e seguindo o layout de referência' : ''}.
Seu retorno DEVE SER EXCLUSIVAMENTE um array JSON válido, sem markdown ou formatações extras.

Formato esperado de cada objeto campo no array:
{
  "nome": "TXT_NOME_COMPLETO",
  "legenda": "Rótulo que o usuário lerá (ex: Nome Completo)",
  "descricao": "Descrição curta do campo",
  "obrigatorio": true,
  "tipoCampo": 2,
  "largura": 6
}
${REGRAS}
- Comece com um Label de título quando fizer sentido.

Finalidade do formulário (pedido do usuário):
${purpose}
${dict ? '\nDicionário de Dados:\n' + dict : ''}
${layout ? '\nLayout de Referência:\n' + layout : ''}
${refCtx}
      `;
      }

      try {
        let jsonResponse = await chamarIA(prompt);
        const parsed = aiExtrairCampos(jsonResponse);
        const statusMsg = aiAplicarCampos(parsed, editarAtual);
        $('aiStatus').innerHTML = `<span style="color:var(--ok)">${statusMsg} Revise e clique em "Salvar Formulário" para enviar ao ACTO.</span>` + iaCustoHtml();
        setTimeout(() => closeAiModal(), 2500);

      } catch (err) {
        // esc(): a mensagem carrega texto vindo do provedor e o nome do modelo
        // salvo nas configurações — sem escape, um valor com HTML executaria
        // aqui. Todos os outros sinks de erro do editor já usam esc().
        $('aiStatus').innerHTML = `<span style="color:var(--danger)">Erro: ${esc(err.message)}</span>`;
      } finally {
        $('btnGenerateAi').disabled = false;
      }
    }

