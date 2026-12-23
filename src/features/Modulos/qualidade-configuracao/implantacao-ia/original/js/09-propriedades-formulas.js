// Implantação IA · propriedades-formulas
// Propriedades por tipo de campo e editor de fórmulas com simulador.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── PROPRIEDADES ESPECÍFICAS POR TIPO (réplica dos form-prop-*.view.html) ──
    // tipo: text | textarea | number | check (1/0) | check01str ('1'/'0') |
    //       select (opts [[valor,label]]) | color
    // mirror: espelha o valor também em propriedade.<k> (padrão do ACTO p/ anexos)
    const TYPE_PROPS = {
      1: [ // Label
        { k: 'valor', label: 'Texto de conteúdo de campo', tipo: 'textarea' },
        { k: 'acordeonWeb', label: 'Acordeon (Acto)', tipo: 'check' },
        { k: 'acordeonPortal', label: 'Acordeon (Portal/App)', tipo: 'check' },
      ],
      2: [ // Textbox
        { k: 'mascaraCustomizada', label: 'Máscara customizada', tipo: 'text', showIf: c => c.mask === 'maskcustom' },
        { k: 'placeholder', label: 'Texto explicativo do campo (placeholder)', tipo: 'text' },
        { k: 'minlength', label: 'Qtd mínima de caracteres', tipo: 'number' },
        { k: 'maxlength', label: 'Qtd máxima de caracteres', tipo: 'number' },
        { k: 'valor', label: 'Texto de conteúdo de campo', tipo: 'text' },
        { btn: 'Faixas de CEP', fn: 'abrirFaixasModal()', showIf: c => c.mask === 'maskcep' },
        {
          nota: 'Preenchimento automático: fonte que preenche o campo sozinho, sem digitação do operador. ' +
            'A lista abaixo cobre os códigos confirmados até agora; se o campo já tiver um código diferente ' +
            'configurado no ACTO, selecione "Outro" e informe o código para não perder o valor original.'
        },
        {
          k: 'tipoObterValor', label: 'Preencher automaticamente o campo com', tipo: 'selectOutro',
          opts: [
            [0, 'Nenhum'],
            [1, 'Login do usuário executor'],
            [6, 'CPF do agente público'],
            [10, 'Nome do serviço/catálogo'],
            [520, 'CPF do interessado/requerente (visto em form-padrão)']
          ]
        },
        { k: 'valorInicial', label: 'Valor inicial / parâmetro da fonte (se aplicável)', tipo: 'text' },
        {
          nota: 'Campo calculado: fórmula lida em "propriedade.formula". Placeholders: {123456} = valor do campo com esse ID, ' +
            '{HOJE} = data de hoje, {CTE valor} = constante. Ex.: {HOJE}-{123456} (com máscara Data, formato abaixo) ' +
            'ou {123456}+{123457} (aritmética). Campo com fórmula fica somente leitura no ACTO. ' +
            'Com máscara Número, Decimal, Moeda, Concatenar ou Diferença de datas, use o "Editor de fórmula" para montá-la.'
        },
        { btn: 'Editor de fórmula…', fn: 'abrirFormulaModal()', showIf: c => fxMostraBotao(c) },
        { k: 'propriedade.formula', label: 'Fórmula', tipo: 'textarea' },
        { k: 'propriedade.formato', label: 'Formato (só p/ máscara Data — 1=dias … 7=anos, meses e dias)', tipo: 'number', showIf: c => c.mask === 'maskdiffdate' },
      ],
      3: [ // Textarea
        { k: 'placeholder', label: 'Texto explicativo do campo (placeholder)', tipo: 'text' },
        { k: 'minlength', label: 'Qtd mínima de caracteres', tipo: 'number' },
        { k: 'maxlength', label: 'Qtd máxima de caracteres', tipo: 'number' },
        { k: 'valor', label: 'Texto de conteúdo de campo', tipo: 'textarea' },
      ],
      4: [ // Checkbox
        { k: 'valor', label: 'Selecionado por padrão', tipo: 'check01str' },
        { k: 'usaCoresActo', label: 'Usar cores (Acto)', tipo: 'check' },
        { k: 'usaCoresPortal', label: 'Usar cores (Portal/App)', tipo: 'check' },
        { k: 'corSelecionado', label: 'Cor quando selecionado', tipo: 'color' },
        { k: 'corNaoSelecionado', label: 'Cor quando não selecionado', tipo: 'color' },
      ],
      5: [ // Radio
        { k: 'concatenarFonteDados', label: 'Concatenar fonte de dados', tipo: 'check' },
        { k: 'localUsuario', label: 'Local/Unidade do usuário logado', tipo: 'check' },
        { k: 'propriedade.sobrescreverAnterior', label: 'Sobrescrever valor anterior', tipo: 'check' },
        { btn: 'Itens / Fonte de Dados', fn: 'abrirItensModal()' },
      ],
      7: [ // Combobox
        { k: 'propriedade.pesquisavel', label: 'Pesquisável', tipo: 'check' },
        { k: 'concatenarFonteDados', label: 'Concatenar fonte de dados', tipo: 'check' },
        { k: 'localUsuario', label: 'Local/Unidade do usuário logado', tipo: 'check' },
        { btn: 'Itens / Fonte de Dados', fn: 'abrirItensModal()' },
      ],
      9: [ // Data
        { k: 'modelExtenso', label: 'Formato do Campo', tipo: 'select', opts: [[0, 'Numérico'], [1, 'Extenso parcial'], [2, 'Extenso total']] },
        { k: 'incluirHora', label: 'Incluir Hora', tipo: 'check' },
        { btn: 'Critérios de Validação', fn: 'abrirCriteriosModal()' },
      ],
      10: [ // Hiperlink
        { k: 'link', label: 'URL', tipo: 'text' },
        { k: 'valorTexto', label: 'Texto do link', tipo: 'text' },
        { k: 'semAba', label: 'Abrir na mesma página', tipo: 'check' },
      ],
      24: [ // Subformulário
        { k: 'codFormularioSub', label: 'Subformulário vinculado (código)', tipo: 'number' },
        { btn: 'Pesquisar Subformulário…', fn: 'abrirSubformModal()' },
        { btn: 'Ver campos do subformulário…', fn: 'abrirSubCamposModal()', showIf: c => (parseInt(c.codFormularioSub, 10) || 0) > 0 },
      ],
      11: [ // Arquivo
        { k: 'qtdMinimaAnexo', label: 'Quantidade mínima de anexos', tipo: 'number', mirror: true },
        { k: 'qtdMaximaAnexo', label: 'Quantidade máxima de anexos', tipo: 'number', mirror: true },
        { k: 'assDigital', label: 'Assinar digitalmente', tipo: 'check' },
        { k: 'carimbarPdf', label: 'Carimbar PDF (primeira página)', tipo: 'check', mirror: true },
        { k: 'carimbarTodas', label: 'Carimbar todas as páginas', tipo: 'check', mirror: true },
        { k: 'exibirUrl', label: 'Exibir URL', tipo: 'check', mirror: true },
        { k: 'ocultarProtocolo', label: 'Ocultar protocolo (nº da OS)', tipo: 'check', mirror: true },
      ],
      30: [ // Consumos
        { k: 'placeholder', label: 'Texto explicativo do campo (placeholder)', tipo: 'text' },
        { k: 'maxlength', label: 'Qtd máxima de caracteres', tipo: 'number' },
        // botão "Dados" do ACTO (modal "Consumo de Dados do Fluxo")
        { btn: 'Dados — conteúdo do consumo…', fn: 'abrirConsumoConteudoModal()' },
        { nota: 'Conteúdo do consumo: escolha o fluxo e monte o texto com as tags dele. Exige o formulário já salvo no ACTO.' },
      ],
      32: [ // Botão Integração (form-prop-botao do ACTO)
        // mostrarGridSempre é máscara de bits em string: 1 = Acto, 2 = Portal/App
        { k: 'propriedade.mostrarGridSempre', label: 'Mostrar grid sempre (Acto)', tipo: 'bitstr', bit: 1 },
        { k: 'propriedade.mostrarGridSempre', label: 'Mostrar grid sempre (Portal/App)', tipo: 'bitstr', bit: 2 },
        { k: 'propriedade.seletorFuncaoBotao', label: 'Seletor de função', tipo: 'select', opts: [[1, 'Integração'], [2, 'Limpeza de campos']] },
        { k: 'propriedade.integracao', label: 'Integração do formulário', tipo: 'integracaoBotao', showIf: c => Number(propObjOf(c)?.seletorFuncaoBotao ?? 1) !== 2 },
        { k: 'propriedade.limpaCampo', label: 'Campos a limpar ao clicar', tipo: 'limpaCampos', showIf: c => Number(propObjOf(c)?.seletorFuncaoBotao) === 2 },
      ],
    };

    // integrações mapeadas por formulário (lista do "Botão Integração");
    // estados: undefined | {carregando} | {erro} | array
    const botaoIntegCache = {};
    // Carrega as integrações disponíveis para o botão de integração.
    async function carregarIntegracoesBotao(codForm) {
      if (botaoIntegCache[codForm]) return;
      botaoIntegCache[codForm] = { carregando: true };
      try {
        botaoIntegCache[codForm] = await intGet('pesquisarIntegracoesMapeamento?codFormulario=' + codForm);
      } catch (e) {
        botaoIntegCache[codForm] = { erro: e.message || String(e) };
      }
      if (selCampo && selCampo.codCampo === 32 && (formRaw?.codFormulario || 0) === codForm) renderTypeProps(selCampo);
    }
    // Recarrega as integrações do botão.
    function recarregarIntegracoesBotao() {
      const codForm = formRaw?.codFormulario || 0;
      if (!codForm || botaoIntegCache[codForm]?.carregando) return;
      delete botaoIntegCache[codForm];
      if (selCampo) renderTypeProps(selCampo);
    }

    // Propriedade do campo como objeto.
    function propObjOf(c) {
      if (!c.propriedade || typeof c.propriedade !== 'object' || Array.isArray(c.propriedade)) return null;
      return c.propriedade;
    }

    // Lê uma propriedade específica do tipo de campo.
    function typePropGet(c, def) {
      if (def.k.startsWith('propriedade.')) {
        const p = propObjOf(c);
        return p ? p[def.k.split('.')[1]] : undefined;
      }
      let v = c[def.k];
      if ((v === undefined || v === null) && def.mirror) {
        const p = propObjOf(c);
        if (p) v = p[def.k];
      }
      return v;
    }

    // Grava uma propriedade específica do tipo de campo.
    function typePropSet(c, def, v) {
      if (def.k.startsWith('propriedade.')) {
        if (!propObjOf(c)) c.propriedade = {};
        c.propriedade[def.k.split('.')[1]] = v;
      } else {
        c[def.k] = v;
        if (def.mirror) {
          if (!propObjOf(c)) c.propriedade = {};
          c.propriedade[def.k] = v;
        }
      }
      c.campoAlterado = true;
    }

    // Desenha as propriedades específicas do tipo.
    function renderTypeProps(c) {
      const wrap = $('pTypeProps');
      const defs = TYPE_PROPS[c.codCampo];
      if (!defs) { wrap.innerHTML = ''; return; }
      wrap.innerHTML = `<div class="prop-divider"></div>
        <span class="prop-label" style="margin-bottom:8px;display:block">Propriedades — ${esc(tipoLabel(c.codCampo))}</span>`
        + defs.map((d, i) => {
          if (d.nota) return `<div style="font-size:11px;color:var(--t3);margin-bottom:10px">${esc(d.nota)}</div>`;
          if (d.btn) {
            const hiddenBtn = d.showIf && !d.showIf(c) ? ' style="display:none"' : '';
            return `<div class="prop-section" id="pTpWrap_${i}"${hiddenBtn}>
              <button class="btn-s" type="button" onclick="${d.fn}" style="width:100%">${esc(d.btn)}</button></div>`;
          }
          const v = typePropGet(c, d);
          const hidden = d.showIf && !d.showIf(c) ? ' style="display:none"' : '';
          const id = 'pTp_' + i;
          switch (d.tipo) {
            case 'check':
              return `<div class="prop-section" id="pTpWrap_${i}"${hidden}><label class="prop-check" style="font-size:12px;gap:6px;cursor:pointer">
                <input type="checkbox" id="${id}" ${flag(v) ? 'checked' : ''} onchange="applyTypeProp(${i}, this)" style="accent-color:var(--blue)"> ${esc(d.label)}</label></div>`;
            case 'check01str':
              return `<div class="prop-section" id="pTpWrap_${i}"${hidden}><label class="prop-check" style="font-size:12px;gap:6px;cursor:pointer">
                <input type="checkbox" id="${id}" ${(v === '1' || v === 1) ? 'checked' : ''} onchange="applyTypeProp(${i}, this)" style="accent-color:var(--blue)"> ${esc(d.label)}</label></div>`;
            case 'number':
              return `<div class="prop-section" id="pTpWrap_${i}"${hidden}><span class="prop-label">${esc(d.label)}</span>
                <input class="prop-input" type="number" id="${id}" value="${esc(v ?? '')}" oninput="applyTypeProp(${i}, this)"></div>`;
            case 'select':
              return `<div class="prop-section" id="pTpWrap_${i}"${hidden}><span class="prop-label">${esc(d.label)}</span>
                <select class="prop-select" id="${id}" onchange="applyTypeProp(${i}, this)">
                ${d.opts.map(([ov, ol]) => `<option value="${ov}"${String(v ?? 0) === String(ov) ? ' selected' : ''}>${esc(ol)}</option>`).join('')}</select></div>`;
            case 'selectOutro': {
              const conhecido = d.opts.some(([ov]) => String(ov) === String(v ?? 0));
              const selVal = conhecido ? String(v ?? 0) : '__outro__';
              return `<div class="prop-section" id="pTpWrap_${i}"${hidden}><span class="prop-label">${esc(d.label)}</span>
                <select class="prop-select" id="${id}" onchange="applyTypeProp(${i}, this)">
                ${d.opts.map(([ov, ol]) => `<option value="${ov}"${selVal === String(ov) ? ' selected' : ''}>${esc(ol)}</option>`).join('')}
                <option value="__outro__"${selVal === '__outro__' ? ' selected' : ''}>Outro (informar código)</option>
                </select>
                <input class="prop-input" type="number" id="${id}_outro"
                  style="margin-top:6px${selVal === '__outro__' ? '' : ';display:none'}"
                  placeholder="Código do tipo (ex.: 520)" value="${conhecido ? '' : esc(v ?? '')}"
                  oninput="applyTypeProp(${i}, this, true)"></div>`;
            }
            case 'bitstr': {
              const on = ((parseInt(v, 10) || 0) & d.bit) !== 0;
              return `<div class="prop-section" id="pTpWrap_${i}"${hidden}><label class="prop-check" style="font-size:12px;gap:6px;cursor:pointer">
                <input type="checkbox" id="${id}" ${on ? 'checked' : ''} onchange="applyTypeProp(${i}, this)" style="accent-color:var(--blue)"> ${esc(d.label)}</label></div>`;
            }
            case 'integracaoBotao': {
              const codForm = formRaw?.codFormulario || 0;
              const atual = v && typeof v === 'object' ? v : null;
              if (codForm && !botaoIntegCache[codForm]) carregarIntegracoesBotao(codForm);
              const lista = codForm ? botaoIntegCache[codForm] : null;
              const itens = Array.isArray(lista) ? lista.slice() : [];
              if (atual && !itens.some(x => String(x.codMapeamentoIntegracao) === String(atual.codMapeamentoIntegracao))) itens.unshift(atual);
              const aviso = !codForm ? 'Salve o formulário no ACTO para listar as integrações mapeadas.'
                : lista?.carregando ? 'Carregando integrações…'
                  : lista?.erro ? 'Erro ao carregar integrações: ' + lista.erro
                    : (Array.isArray(lista) && !lista.length) ? 'Nenhuma integração mapeada neste formulário.' : '';
              return `<div class="prop-section" id="pTpWrap_${i}"${hidden}><span class="prop-label">${esc(d.label)}
                ${codForm ? '<a href="#" onclick="recarregarIntegracoesBotao();return false" title="Recarregar lista" style="margin-left:6px;text-decoration:none">↻</a>' : ''}</span>
                <select class="prop-select" id="${id}" onchange="applyTypeProp(${i}, this)">
                <option value="">Selecione…</option>
                ${itens.map(x => `<option value="${esc(x.codMapeamentoIntegracao)}"${atual && String(atual.codMapeamentoIntegracao) === String(x.codMapeamentoIntegracao) ? ' selected' : ''}>${esc(x.nome || x.integracao || ('Mapeamento ' + x.codMapeamentoIntegracao))}</option>`).join('')}
                </select>${aviso ? `<div style="font-size:11px;color:var(--t3);margin-top:4px">${esc(aviso)}</div>` : ''}</div>`;
            }
            case 'limpaCampos': {
              const marcados = new Set((Array.isArray(v) ? v : []).map(String));
              const lst = campos.filter(x => x !== c && /^\d+$/.test(String(x.codFormularioCampo)) && ![16, 17, 32].includes(x.codCampo));
              return `<div class="prop-section" id="pTpWrap_${i}"${hidden}><span class="prop-label">${esc(d.label)}</span>
                <div style="max-height:180px;overflow:auto;border:1px solid var(--bd);border-radius:4px;padding:4px 6px">
                ${lst.length ? lst.map(x => `<label class="prop-check" style="font-size:12px;gap:6px;cursor:pointer;display:flex">
                  <input type="checkbox" value="${esc(x.codFormularioCampo)}" ${marcados.has(String(x.codFormularioCampo)) ? 'checked' : ''} onchange="applyTypeProp(${i}, this)" style="accent-color:var(--blue)">
                  ${esc(x.legenda || x.nomeCampo || tipoLabel(x.codCampo))}</label>`).join('')
                  : '<div style="font-size:11px;color:var(--t3)">Nenhum campo salvo no ACTO para selecionar.</div>'}
                </div></div>`;
            }
            case 'color':
              return `<div class="prop-section" id="pTpWrap_${i}"${hidden}><span class="prop-label">${esc(d.label)}</span>
                <input class="prop-input" type="color" id="${id}" value="${/^#[0-9a-f]{6}$/i.test(v || '') ? v : '#000000'}" oninput="applyTypeProp(${i}, this)" style="padding:2px;height:32px"></div>`;
            case 'textarea':
              return `<div class="prop-section" id="pTpWrap_${i}"${hidden}><span class="prop-label">${esc(d.label)}</span>
                <textarea class="prop-input" id="${id}" style="height:64px;resize:vertical;padding:6px" oninput="applyTypeProp(${i}, this)">${esc(v ?? '')}</textarea></div>`;
            default:
              return `<div class="prop-section" id="pTpWrap_${i}"${hidden}><span class="prop-label">${esc(d.label)}</span>
                <input class="prop-input" type="text" id="${id}" value="${esc(v ?? '')}" oninput="applyTypeProp(${i}, this)"></div>`;
          }
        }).join('');
    }

    // Atualiza só a visibilidade condicional (ex.: máscara customizada) sem
    // reconstruir os inputs — evita perder o foco durante a digitação
    function updateTypePropsVisibility() {
      if (!selCampo) return;
      const defs = TYPE_PROPS[selCampo.codCampo];
      if (!defs) return;
      defs.forEach((d, i) => {
        if (!d.showIf) return;
        const el = $('pTpWrap_' + i);
        if (el) el.style.display = d.showIf(selCampo) ? '' : 'none';
      });
    }

    // Aplica a alteração de uma propriedade específica.
    function applyTypeProp(i, input, isOutro) {
      if (!selCampo) return;
      const def = (TYPE_PROPS[selCampo.codCampo] || [])[i];
      if (!def) return;
      let v;
      if (def.tipo === 'selectOutro') {
        if (isOutro) {
          v = input.value === '' ? 0 : (parseInt(input.value, 10) || 0);
        } else if (input.value === '__outro__') {
          // troca pro modo "Outro": mostra o campo numérico e mantém 0 até o usuário digitar
          typePropSet(selCampo, def, 0);
          renderTypeProps(selCampo);
          const outroInput = $('pTp_' + i + '_outro');
          if (outroInput) outroInput.focus();
          return;
        } else {
          v = parseInt(input.value, 10) || 0;
        }
      } else {
        switch (def.tipo) {
          case 'check': v = input.checked ? 1 : 0; break;
          case 'check01str': v = input.checked ? '1' : '0'; break;
          case 'number': v = input.value === '' ? 0 : (parseInt(input.value, 10) || 0); break;
          case 'select': v = parseInt(input.value, 10) || 0; break;
          case 'bitstr': {
            const cur = parseInt(typePropGet(selCampo, def), 10) || 0;
            v = String(input.checked ? (cur | def.bit) : (cur & ~def.bit));
            break;
          }
          case 'integracaoBotao': {
            const lista = botaoIntegCache[formRaw?.codFormulario || 0];
            const atual = typePropGet(selCampo, def);
            const achado = (Array.isArray(lista) ? lista : []).concat(atual && typeof atual === 'object' ? [atual] : [])
              .find(x => String(x.codMapeamentoIntegracao) === input.value);
            v = achado ? { ...achado } : null;
            break;
          }
          case 'limpaCampos': {
            const arr = Array.isArray(typePropGet(selCampo, def)) ? typePropGet(selCampo, def).slice() : [];
            const cod = parseInt(input.value, 10);
            const ix = arr.indexOf(cod);
            if (input.checked && ix < 0) arr.push(cod);
            if (!input.checked && ix >= 0) arr.splice(ix, 1);
            v = arr;
            break;
          }
          default: v = input.value;
        }
      }
      typePropSet(selCampo, def, v);
      updateTypePropsVisibility();
      renderCanvas();
    }

    // ── EDITOR DE FÓRMULA ──────────────────────────────────────────────
    // Monta "propriedade.formula" da Caixa de Texto sem decorar a sintaxe do
    // ACTO. Segue a semântica copiada em Operação/formulas.js (simularActo):
    // fora de {} cada caractere vira um pedaço, então número solto tem de ir
    // como {CTE100}; espaços são removidos; FRM no início = JavaScript.
    const FX_LIDOS = new Set([2, 3, 4, 5, 7, 9]);   // tipos que o ACTO lê em fórmula
    const FX_MASCARAS = ['masknumber', 'maskdecimal', 'maskmoney', 'maskConcatenar', 'maskdiffdate'];
    const FX_MIME = 'application/x-siga-fx';
    let fx = null;
    let fxMotorPromessa = null;

    // Diz se o campo aceita o editor de fórmulas.
    function fxMostraBotao(c) {
      return !!c && Number(c.codCampo) === 2 && (FX_MASCARAS.includes(c.mask) || !!propObjOf(c)?.formula);
    }

    // Dialeto da fórmula conforme a máscara.
    function fxDialeto(mask) {
      if (mask === 'maskdiffdate') return 'diffdate';
      if (mask === 'maskConcatenar') return 'concat';
      return 'aritmetica';
    }

    // Classifica uma referência {…} da fórmula.
    function fxClassificarRef(conteudo) {
      const bruto = String(conteudo);
      const s = bruto.split(' ').join('').trim();
      if (s !== '' && [...s].every(ch => ch >= '0' && ch <= '9')) return { t: 'campo', id: s };
      if (s.toUpperCase() === 'HOJE') return { t: 'hoje' };
      if (s.startsWith('CTE')) return { t: 'cte', v: bruto.slice(bruto.indexOf('CTE') + 3) };
      if (s === 'T') return { t: 'total' };
      if (s.startsWith('S')) return { t: 'sub', v: s.slice(1) };
      return { t: 'ref', v: bruto };
    }

    // Texto da fórmula (sem FRM) → pedaços. Espaço fora de {} é descartado,
    // como o ACTO faz; caractere que não é operador fica como "raw".
    function fxTokenizar(texto) {
      const s = String(texto ?? '');
      const tokens = [];
      let i = 0, raw = '', abertoSemFechar = false;
      const fecharRaw = () => { if (raw) { tokens.push({ t: 'raw', v: raw }); raw = ''; } };
      while (i < s.length) {
        const ch = s[i];
        if (ch === '{') {
          const j = s.indexOf('}', i + 1);
          if (j < 0) { abertoSemFechar = true; fecharRaw(); tokens.push({ t: 'raw', v: s.slice(i) }); break; }
          fecharRaw();
          tokens.push(fxClassificarRef(s.slice(i + 1, j)));
          i = j + 1;
          continue;
        }
        if (ch.trim() === '') { fecharRaw(); i++; continue; }
        if ('+-*/()'.includes(ch)) { fecharRaw(); tokens.push({ t: 'op', v: ch }); i++; continue; }
        raw += ch;
        i++;
      }
      fecharRaw();
      return { tokens, abertoSemFechar };
    }

    // Converte as peças visuais de volta em texto.
    function fxSerializar(tokens) {
      return (tokens || []).map(k => {
        switch (k.t) {
          case 'campo': return '{' + k.id + '}';
          case 'hoje': return '{HOJE}';
          case 'cte': return '{CTE' + k.v + '}';
          case 'total': return '{T}';
          case 'sub': return '{S' + k.v + '}';
          case 'ref': return '{' + k.v + '}';
          default: return String(k.v ?? '');
        }
      }).join('');
    }

    // Diferença de datas: {maior}-{menor}. "representavel" diz se a fórmula
    // atual cabe nas duas caixas (campo/HOJE, no máximo um "-", nada mais).
    function fxSlotsDatas(tokens) {
      const ehData = k => !!k && (k.t === 'campo' || k.t === 'hoje');
      const ehMenos = k => !!k && k.t === 'op' && k.v === '-';
      const ts = tokens || [];
      const exato = ts.length === 3 && ehData(ts[0]) && ehMenos(ts[1]) && ehData(ts[2]);
      const representavel = ts.every(k => ehData(k) || ehMenos(k)) &&
        ts.filter(ehMenos).length <= 1 && ts.filter(ehData).length <= 2;
      if (!representavel) return { a: null, b: null, exato: false, representavel: false };
      const iMenos = ts.findIndex(ehMenos);
      let a = null, b = null;
      if (iMenos < 0) a = ts.find(ehData) || null;
      else { a = ts.slice(0, iMenos).find(ehData) || null; b = ts.slice(iMenos + 1).find(ehData) || null; }
      if (iMenos < 0 && ts.filter(ehData).length === 2) b = ts.filter(ehData)[1];
      return { a, b, exato, representavel: true };
    }

    // Monta a fórmula de diferença de datas.
    function fxMontarDatas(a, b) {
      if (!a && !b) return [];
      return [a, { t: 'op', v: '-' }, b].filter(Boolean);
    }

    // Avisos sobre a fórmula. o = { dialeto, idProprio, infoCampo(id), formato }
    function fxValidar(texto, o) {
      const av = [];
      const erro = msg => av.push({ nivel: 'erro', msg });
      const aviso = msg => av.push({ nivel: 'aviso', msg });
      const t = String(texto || '').trim();
      if (!t) { aviso('Fórmula vazia: o campo deixa de ser calculado.'); return av; }
      const nomeDe = id => { const c = o.infoCampo(id); return c ? '"' + c.rotulo + '"' : '#' + id; };
      const checarCampos = ids => {
        for (const id of new Set(ids)) {
          const c = o.infoCampo(id);
          if (String(id) === String(o.idProprio)) erro('A fórmula usa o próprio campo (' + nomeDe(id) + '): o valor dependeria dele mesmo.');
          else if (!c) aviso('#' + id + ' não é campo deste formulário (pode ser de subformulário) — confira o código.');
          else if (!FX_LIDOS.has(Number(c.codCampo))) aviso(nomeDe(id) + ' é do tipo ' + tipoLabel(c.codCampo) + ': o ACTO não lê esse tipo em fórmula.');
        }
      };
      if (t.slice(0, 3).toUpperCase() === 'FRM' && !t.startsWith('FRM')) {
        aviso('"' + t.slice(0, 3) + '" não vale: o ACTO só reconhece FRM em maiúsculas — assim a fórmula é lida como conta.');
      }
      if (t.startsWith('FRM')) {
        const corpo = t.slice(3);
        if (!corpo.trim()) erro('FRM sem expressão depois.');
        const refs = [...corpo.matchAll(new RegExp('\\{([^}]*)\\}', 'g'))].map(m => m[1]);
        const ehId = x => x !== '' && [...x].every(ch => ch >= '0' && ch <= '9');
        refs.filter(x => !ehId(x)).forEach(x => aviso('{' + x + '} não é código de campo: no FRM só {código} é trocado; o texto fica como está.'));
        checarCampos(refs.filter(ehId));
        return av;
      }
      const { tokens, abertoSemFechar } = fxTokenizar(t);
      if (abertoSemFechar) erro('Há "{" sem o "}" correspondente.');
      tokens.forEach(k => {
        if (k.t === 'raw' && !(abertoSemFechar && k.v.startsWith('{'))) {
          const temDigito = [...k.v].some(ch => ch >= '0' && ch <= '9');
          erro(temDigito
            ? '"' + k.v + '" fora de chaves: o ACTO lê cada algarismo como código de campo. Use Número fixo ({CTE' + k.v + '}).'
            : '"' + k.v + '" fora de chaves não é operador: o ACTO o procura como código de campo.');
        }
        if (k.t === 'ref') erro('{' + k.v + '} não é campo nem marcador conhecido.');
      });
      const idsCampo = tokens.filter(k => k.t === 'campo').map(k => k.id);
      checarCampos(idsCampo);

      if (o.dialeto === 'diffdate') {
        const s = fxSlotsDatas(tokens);
        if (!s.exato) erro('Diferença de datas precisa ser exatamente {data maior}-{data menor} (campo de data ou Hoje).');
        else [s.a, s.b].forEach(k => {
          const c = k.t === 'campo' ? o.infoCampo(k.id) : null;
          if (c && Number(c.codCampo) !== 9 && c.mask !== 'maskdate') aviso(nomeDe(k.id) + ' não é campo de data.');
        });
        const f = parseInt(o.formato, 10);
        if (!(f >= 1 && f <= 7)) erro('Escolha o formato do resultado: sem formato o ACTO não calcula.');
        return av;
      }
      if (o.dialeto === 'concat') {
        if (tokens.some(k => k.t === 'op')) aviso('Operadores são ignorados na concatenação: os pedaços só são juntados.');
        tokens.filter(k => k.t === 'cte' && k.v.trim().split(' ').length > 1)
          .forEach(k => aviso('O ACTO remove os espaços: "' + k.v.trim() + '" entra como "' + k.v.split(' ').join('') + '".'));
        return av;
      }

      // aritmética
      const binario = k => !!k && k.t === 'op' && '+-*/'.includes(k.v);
      const abre = k => !!k && k.t === 'op' && k.v === '(';
      const fecha = k => !!k && k.t === 'op' && k.v === ')';
      const valor = k => !!k && ['campo', 'cte', 'hoje', 'ref', 'raw'].includes(k.t);
      const desc = k => k.t === 'campo' ? nomeDe(k.id) : k.t === 'op' ? '"' + k.v + '"' : '"' + fxSerializar([k]) + '"';
      if (tokens.some(k => k.t === 'hoje')) erro('Hoje numa conta vira dd/mm/aaaa e quebra a expressão — para idade ou prazo use a máscara Diferença de datas.');
      tokens.filter(k => k.t === 'cte').forEach(k => {
        const n = k.v.split(' ').join('');
        if (!n || !/^\d+(\.\d+)?$/.test(n)) erro('Número fixo "' + k.v.trim() + '" não é número' + (n.includes(',') ? ' (use ponto como separador decimal).' : '.'));
      });
      let prof = 0;
      for (const k of tokens) {
        if (abre(k)) prof++;
        if (fecha(k)) { prof--; if (prof < 0) break; }
      }
      if (prof !== 0) erro('Parênteses desbalanceados: ' + (prof > 0 ? 'falta fechar' : 'há ")" sobrando') + '.');
      const rel = tokens.filter(k => k.t !== 'total' && k.t !== 'sub');
      for (let i = 1; i < rel.length; i++) {
        const a = rel[i - 1], b = rel[i];
        if ((valor(a) || fecha(a)) && (valor(b) || abre(b))) erro('Falta operador entre ' + desc(a) + ' e ' + desc(b) + '.');
        else if (binario(a) && b.t === 'op' && (b.v === '*' || b.v === '/')) erro('Dois operadores seguidos: "' + a.v + b.v + '".');
        else if (binario(a) && binario(b) && a.v === b.v) erro('"' + a.v + b.v + '" é erro de sintaxe no JavaScript que o ACTO usa para calcular.');
        else if (abre(a) && fecha(b)) erro('Parênteses vazios "()".');
        else if (abre(a) && b.t === 'op' && (b.v === '*' || b.v === '/')) erro('"(' + b.v + '": operador logo depois de abrir parêntese.');
        else if (binario(a) && fecha(b)) erro('Operador "' + a.v + '" logo antes de ")".');
      }
      const ult = rel[rel.length - 1];
      if (binario(ult) || abre(ult)) erro('A fórmula termina em ' + desc(ult) + '.');
      if (rel[0] && rel[0].t === 'op' && (rel[0].v === '*' || rel[0].v === '/')) {
        aviso('Começa com "' + rel[0].v + '": o ACTO põe um 0 na frente, e o resultado vira 0.');
      }
      if (tokens.some(k => k.t === 'total' || k.t === 'sub') && !idsCampo.length) aviso('{T} sem campo de subformulário não soma nada.');
      return av;
    }

    // Conta sem eval: + - * / ( ) e vírgula, com o mesmo resultado do
    // JavaScript (inclusive "(1)(2)", que lá é TypeError).
    function fxAvaliar(expr) {
      const s = String(expr ?? '').split(' ').join('');
      if (!s) throw new SyntaxError('expressão vazia');
      for (const ch of s) {
        if (!((ch >= '0' && ch <= '9') || '.+-*/(),'.includes(ch))) throw new Error('a expressão tem "' + ch + '", que não é conta');
      }
      if (s.includes('++') || s.includes('--')) throw new SyntaxError('"++" ou "--" é erro de sintaxe no JavaScript');
      let i = 0;
      const ver = () => s[i];
      const ehDig = ch => ch >= '0' && ch <= '9';
      const chamada = () => { if (ver() === '(') throw new TypeError('um valor seguido de "(": o JavaScript tenta chamar o número como função'); };
      function virgula() { let v = soma(); while (ver() === ',') { i++; v = soma(); } return v; }
      function soma() {
        let v = prod();
        while (ver() === '+' || ver() === '-') { const o = s[i++]; const d = prod(); v = o === '+' ? v + d : v - d; }
        return v;
      }
      function prod() {
        let v = unario();
        while (ver() === '*' || ver() === '/') { const o = s[i++]; const d = unario(); v = o === '*' ? v * d : v / d; }
        return v;
      }
      function unario() {
        if (ver() === '-') { i++; return -unario(); }
        if (ver() === '+') { i++; return +unario(); }
        return prim();
      }
      function prim() {
        if (ver() === '(') {
          i++;
          const v = virgula();
          if (ver() !== ')') throw new SyntaxError('parêntese sem fechar');
          i++;
          chamada();
          return v;
        }
        const ini = i;
        while (ehDig(ver())) i++;
        if (ver() === '.') { i++; while (ehDig(ver())) i++; }
        const num = s.slice(ini, i);
        if (!num || num === '.') throw new SyntaxError(i >= s.length ? 'a conta termina no meio' : '"' + s[i] + '" fora do lugar');
        chamada();
        return Number(num);
      }
      const v = virgula();
      if (i < s.length) throw new SyntaxError('"' + s[i] + '" fora do lugar');
      return v;
    }

    // ── FRM: JavaScript que o ACTO executa depois de trocar cada {código} ──
    // {HOJE} e {CTE…} NÃO são trocados no FRM; por isso "Hoje" aqui é JavaScript.
    const FX_MACROS = [
      { k: 'hoje', js: "new Date().toLocaleDateString('pt-BR')", rot: 'Hoje', desc: 'a data de hoje (dd/mm/aaaa)' },
      { k: 'ano', js: 'new Date().getFullYear()', rot: 'Ano atual', desc: 'o ano atual' }
    ];
    const FX_OPS_FRM = ['===', '!==', '==', '!=', '>=', '<=', '&&', '||', '??', '+', '-', '*', '/', '%', '(', ')', '?', ':', ',', '!', '<', '>', '=', '[', ']'];
    const FX_OP_INFO = {
      '+': ['+', 'Somar (com texto, junta os textos)'], '-': ['−', 'Subtrair'], '*': ['×', 'Multiplicar'], '/': ['÷', 'Dividir'],
      '%': ['resto', 'Resto da divisão'], '(': ['(', 'Abrir parêntese'], ')': [')', 'Fechar parêntese'],
      '>': ['>', 'Maior que'], '<': ['<', 'Menor que'], '>=': ['≥', 'Maior ou igual a'], '<=': ['≤', 'Menor ou igual a'],
      '==': ['=', 'Igual a'], '===': ['=', 'Igual a (mesmo tipo)'], '!=': ['≠', 'Diferente de'], '!==': ['≠', 'Diferente de (mesmo tipo)'],
      '&&': ['e', 'E: as duas condições'], '||': ['ou', 'Ou: uma das condições'], '!': ['não', 'Não: inverte a condição'],
      '?': ['então', 'Se a condição antes for verdadeira, então…'], ':': ['senão', '…senão'], '??': ['ou, se vazio,', 'Se o valor for vazio, usa o seguinte'],
      ',': [',', 'Separa os valores de uma função']
    };
    const FX_FUNCOES = [
      ['parseInt', 'Parte inteira de um valor (parseInt)'], ['parseFloat', 'Lê o valor como número decimal (parseFloat)'],
      ['Number', 'Converte para número'], ['String', 'Converte para texto'],
      ['Math.round', 'Arredonda'], ['Math.floor', 'Arredonda para baixo'], ['Math.ceil', 'Arredonda para cima'],
      ['Math.abs', 'Valor sem sinal'], ['Math.min', 'O menor entre os valores'], ['Math.max', 'O maior entre os valores'],
      ['.toFixed', 'Fixa as casas decimais do valor antes (ex.: .toFixed(2))']
    ];
    const FX_TEXTUAIS = new Set(['maskdate', 'maskcpf', 'maskcnpj', 'maskcep', 'maskphone', 'maskphonecel', 'maskrg', 'maskConcatenar', 'maskdiffdate']);
    const fxCampoTextual = c => !!c && (c.codCampo === 9 || c.codCampo === 3 || FX_TEXTUAIS.has(c.mask));
    const fxAspas = s => { const b = String.fromCharCode(92); return "'" + String(s).split(b).join(b + b).split("'").join(b + "'") + "'"; };
    const fxMacro = k => FX_MACROS.find(m => m.k === k) || null;

    // Corpo do FRM → pedaços com posição (ini/fim) no texto original.
    function fxLexFrm(corpo) {
      const s = String(corpo ?? '');
      const out = [];
      let i = 0;
      while (i < s.length) {
        const ch = s[i];
        const ini = i;
        if (/\s/.test(ch)) { i++; continue; }
        const mac = FX_MACROS.find(m => s.startsWith(m.js, i));
        if (mac) { out.push({ t: 'macro', v: mac.k, ini, fim: i + mac.js.length }); i += mac.js.length; continue; }
        if (ch === '{') {
          const j = s.indexOf('}', i + 1);
          if (j < 0) { out.push({ t: 'raw', v: s.slice(i), ini, fim: s.length }); break; }
          const dentro = s.slice(i + 1, j);
          out.push(/^\d+$/.test(dentro) ? { t: 'campo', id: dentro, ini, fim: j + 1 } : { t: 'ref', v: dentro, ini, fim: j + 1 });
          i = j + 1;
          continue;
        }
        if (ch === "'" || ch === '"' || ch === '`') {
          let j = i + 1;
          while (j < s.length && s[j] !== ch) j += s.charCodeAt(j) === 92 ? 2 : 1;   // 92 = barra invertida
          if (j >= s.length) { out.push({ t: 'str', v: s.slice(i), ini, fim: s.length, aberta: true }); break; }
          const v = s.slice(i, j + 1);
          const m = /^\{(\d+)\}$/.exec(v.slice(1, -1));
          out.push(m ? { t: 'campo', id: m[1], q: ch, ini, fim: j + 1 } : { t: 'str', v, ini, fim: j + 1 });
          i = j + 1;
          continue;
        }
        const resto = s.slice(i);
        let m = /^(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(resto);
        if (m) { out.push({ t: 'num', v: m[0], ini, fim: i + m[0].length }); i += m[0].length; continue; }
        m = /^\.?[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/.exec(resto);
        if (m) { out.push({ t: 'fn', v: m[0], ini, fim: i + m[0].length }); i += m[0].length; continue; }
        const op = FX_OPS_FRM.find(o => s.startsWith(o, i));
        if (op) { out.push({ t: 'op', v: op, ini, fim: i + op.length }); i += op.length; continue; }
        out.push({ t: 'raw', v: ch, ini, fim: i + 1 });
        i++;
      }
      return out;
    }

    // Texto de uma peça no dialeto FRM.
    function fxTextoTokenFrm(k) {
      switch (k.t) {
        case 'campo': return k.q ? k.q + '{' + k.id + '}' + k.q : '{' + k.id + '}';
        case 'ref': return '{' + k.v + '}';
        case 'macro': { const m = fxMacro(k.v); return m ? m.js : ''; }
        case 'hoje': return fxMacro('hoje').js;
        case 'cte': return k.v;
        default: return String(k.v ?? '');
      }
    }

    // Espaço só onde é preciso: entre palavras/números vizinhos e em "- -"/"+ +".
    function fxSerializarFrm(tokens) {
      let out = '';
      for (const k of tokens || []) {
        const t = fxTextoTokenFrm(k);
        if (out && t) {
          const a = out[out.length - 1], b = t[0];
          if ((/[\w$]/.test(a) && /[\w$]/.test(b)) || (a === b && (a === '+' || a === '-'))) out += ' ';
        }
        out += t;
      }
      return out;
    }

    // Conta simples → FRM, pedaço a pedaço (null se tiver {T}/{S…} ou algo sem equivalente).
    function fxParaFrm(tokens) {
      const out = [];
      for (const k of tokens || []) {
        if (k.t === 'campo') out.push({ t: 'campo', id: k.id });
        else if (k.t === 'op') out.push({ t: 'op', v: k.v });
        else if (k.t === 'hoje') out.push({ t: 'macro', v: 'hoje' });
        else if (k.t === 'cte' || (k.t === 'raw' && /^\d+([.,]\d+)?$/.test(k.v))) {
          const n = k.v.split(' ').join('').replace(',', '.');
          out.push(/^\d+(\.\d+)?$/.test(n) ? { t: 'num', v: n } : { t: 'str', v: fxAspas(k.v) });
        } else return null;
      }
      return out;
    }

    // FRM → conta simples, quando só tem campo, número, texto simples, Hoje e + - * / ( ).
    function fxDeFrm(tokens) {
      const out = [];
      for (const k of tokens || []) {
        if (k.t === 'campo' && !k.q) out.push({ t: 'campo', id: k.id });
        else if (k.t === 'op' && '+-*/()'.includes(k.v) && k.v.length === 1) out.push({ t: 'op', v: k.v });
        else if (k.t === 'num' && /^\d+(\.\d+)?$/.test(k.v)) out.push({ t: 'cte', v: k.v });
        else if (k.t === 'str' && !k.aberta && !/[\\{}]/.test(k.v) && k.v[0] !== '`') out.push({ t: 'cte', v: k.v.slice(1, -1) });
        else if (k.t === 'macro' && k.v === 'hoje') out.push({ t: 'hoje' });
        else return null;
      }
      return out;
    }

    // Autocorretor: só sugere. o = { dialeto, infoCampo(id) } → { texto, correcoes: [msg] }
    function fxAutoCorrigir(texto, o) {
      const correcoes = [];
      const nota = msg => { if (!correcoes.includes(msg)) correcoes.push(msg); };
      let t = String(texto ?? '').trim();
      if (!t) return { texto: t, correcoes };
      if (t.slice(0, 3).toUpperCase() === 'FRM' && !t.startsWith('FRM')) {
        nota('"' + t.slice(0, 3) + '" → "FRM": o ACTO só reconhece FRM em maiúsculas.');
        t = 'FRM' + t.slice(3);
      }
      const frm = t.startsWith('FRM');
      const TROCA = { '×': '*', '÷': '/', '−': '-', '–': '-', '—': '-' };
      let s = '', dentro = null;
      for (const ch of t) {
        if (dentro) { if (ch === dentro) dentro = null; s += ch; continue; }
        if (ch === '{') dentro = '}';
        else if (frm && (ch === "'" || ch === '"')) dentro = ch;
        if (TROCA[ch]) { s += TROCA[ch]; nota('"' + ch + '" → "' + TROCA[ch] + '": só os operadores do teclado funcionam.'); } else s += ch;
      }
      t = s;
      return { texto: frm ? 'FRM' + fxCorrigirFrm(t.slice(3), o, nota) : fxCorrigirConta(t, o, nota), correcoes };
    }

    // Corrige erros comuns de fórmula numérica.
    function fxCorrigirConta(t, o, nota) {
      let lido = fxTokenizar(t);
      if (lido.abertoSemFechar) { nota('Faltava fechar a chave "}".'); t += '}'; lido = fxTokenizar(t); }
      let ks = lido.tokens.map(k => {
        if (k.t === 'ref') {
          const s = k.v.split(' ').join('');
          if (s.toUpperCase().startsWith('CTE')) {
            nota('{' + k.v + '} → {CTE' + s.slice(3) + '}: o ACTO só reconhece CTE em maiúsculas.');
            return { t: 'cte', v: s.slice(3) };
          }
        }
        return k;
      });
      if (o.dialeto === 'concat') {
        return fxSerializar(ks.map(k => {
          if (k.t === 'raw') { nota('"' + k.v + '" fora de chaves → texto fixo {CTE' + k.v + '}: sem chaves o ACTO procura cada caractere como código de campo.'); return { t: 'cte', v: k.v }; }
          if (k.t === 'op') { nota('"' + k.v + '" seria ignorado na concatenação → texto fixo {CTE' + k.v + '}.'); return { t: 'cte', v: k.v }; }
          return k;
        }));
      }
      if (o.dialeto === 'diffdate') return fxSerializar(ks);
      ks = ks.map(k => {
        if (k.t === 'raw' && /^\d+([.,]\d+)?$/.test(k.v)) {
          const n = k.v.replace(',', '.');
          nota('"' + k.v + '" fora de chaves → número fixo {CTE' + n + '}: sem chaves o ACTO lê cada algarismo como código de campo.');
          return { t: 'cte', v: n };
        }
        if (k.t === 'cte') {
          const n = k.v.split(' ').join('');
          if (/^\d+,\d+$/.test(n)) { nota('{CTE' + k.v + '} → {CTE' + n.replace(',', '.') + '}: decimal com ponto.'); return { t: 'cte', v: n.replace(',', '.') }; }
        }
        return k;
      });
      const bin = k => !!k && k.t === 'op' && '+-*/'.includes(k.v);
      const r = [];
      for (const k of ks) {
        const a = r[r.length - 1];
        if (bin(a) && bin(k) && a.v === k.v && k.v !== '*') { nota('"' + a.v + k.v + '" → "' + k.v + '": operador repetido é erro no JavaScript do ACTO.'); continue; }
        if (a && a.t === 'op' && a.v === '(' && k.t === 'op' && k.v === ')') { nota('Parênteses vazios "()" saem.'); r.pop(); continue; }
        r.push(k);
      }
      while (r[0] && r[0].t === 'op' && (r[0].v === '*' || r[0].v === '/')) {
        nota('O "' + r[0].v + '" do início sai: o ACTO poria um 0 na frente e o resultado seria sempre 0.');
        r.shift();
      }
      for (let u = r[r.length - 1]; u && (bin(u) || (u.t === 'op' && u.v === '(')); u = r[r.length - 1]) {
        nota('"' + u.v + '" sobrando no fim sai.');
        r.pop();
      }
      let prof = 0;
      const fim = [];
      for (const k of r) {
        if (k.t === 'op' && k.v === '(') prof++;
        if (k.t === 'op' && k.v === ')') { if (!prof) { nota('")" sem "(" correspondente sai.'); continue; } prof--; }
        fim.push(k);
      }
      if (prof) { nota('Faltava fechar ' + prof + ' parêntese(s): ")" vai no fim.'); for (; prof; prof--) fim.push({ t: 'op', v: ')' }); }
      return fxSerializar(fim);
    }

    // Corrige erros comuns de fórmula FRM.
    function fxCorrigirFrm(corpo, o, nota) {
      const ts = fxLexFrm(corpo);
      const troca = new Map();
      const tira = new Set();
      const hoje = fxMacro('hoje').js;
      ts.forEach((k, i) => {
        let id = k.t === 'campo' ? k.id : null;
        if (k.t === 'ref') {
          const s = k.v.split(' ').join('');
          if (/^\d+$/.test(s)) { nota('{' + k.v + '} → {' + s + '}: no FRM o ACTO só troca o código exato, sem espaços.'); troca.set(i, '{' + s + '}'); id = s; }
          else if (s.toUpperCase() === 'HOJE') { nota('{' + k.v + '} não é trocado no FRM (o JavaScript quebraria) → data de hoje em JavaScript.'); troca.set(i, hoje); }
          else if (s.toUpperCase().startsWith('CTE')) {
            const v = k.v.slice(k.v.toUpperCase().indexOf('CTE') + 3);
            const n = v.trim().replace(',', '.');
            const js = /^-?\d+(\.\d+)?$/.test(n) ? n : fxAspas(v);
            nota('{' + k.v + '} não é trocado no FRM → ' + js + ' direto no JavaScript.');
            troca.set(i, js);
          }
        }
        if (k.t === 'str') {
          if (k.v.slice(1, k.aberta ? undefined : -1).split(' ').join('').toUpperCase() === '{HOJE}') {
            nota(k.v + ' não é trocado no FRM → data de hoje em JavaScript.');
            troca.set(i, hoje);
          } else if (k.aberta) { nota('Faltava fechar as aspas ' + k.v[0] + '.'); troca.set(i, k.v + k.v[0]); }
        }
        if (id && !(k.t === 'campo' && k.q)) {
          const c = o.infoCampo(id);
          if (fxCampoTextual(c)) {
            nota('"' + c.rotulo + '" é texto (ex.: 05/03/2001 viraria uma conta) → entre aspas \'{' + id + '}\'.');
            troca.set(i, "'{" + id + "}'");
          }
        }
        if (k.t === 'op' && k.v === '=') { nota('"=" sozinho atribui valor; para comparar → "==".'); troca.set(i, '=='); }
      });
      const BIN = new Set(['+', '-', '*', '/', '%', '&&', '||', '??', '==', '===', '!=', '!==', '<', '>', '<=', '>=', '?', ':', ',', '!', '=']);
      for (let j = ts.length - 1; j >= 0 && ts[j].t === 'op' && BIN.has(ts[j].v); j--) {
        nota('"' + ts[j].v + '" sobrando no fim sai.');
        tira.add(j);
      }
      let prof = 0;
      ts.forEach((k, i) => {
        if (tira.has(i) || k.t !== 'op') return;
        if (k.v === '(') prof++;
        if (k.v === ')') { if (prof) prof--; else { nota('")" sem "(" correspondente sai.'); tira.add(i); } }
      });
      let out = '', pos = 0;
      ts.forEach((k, i) => {
        out += corpo.slice(pos, k.ini) + (tira.has(i) ? '' : troca.has(i) ? troca.get(i) : corpo.slice(k.ini, k.fim));
        pos = k.fim;
      });
      out = (out + corpo.slice(pos)).trimEnd();
      if (prof > 0) { nota('Faltava fechar ' + prof + ' parêntese(s): ")" vai no fim.'); out += ')'.repeat(prof); }
      return out;
    }

    // Parser de um subconjunto do JavaScript, só para descrever e depurar (nada é executado).
    // Cada nó guarda i0/i1: o primeiro e o último pedaço que ele cobre.
    function fxParseExpr(tokens) {
      const ts = tokens || [];
      let i = 0;
      const ver = () => ts[i];
      const ehOp = (k, v) => !!k && k.t === 'op' && k.v === v;
      const falha = msg => { throw new Error(msg); };
      const PREC = { '||': 2, '??': 2, '&&': 3, '==': 4, '!=': 4, '===': 4, '!==': 4, '<': 5, '>': 5, '<=': 5, '>=': 5, '+': 6, '-': 6, '*': 7, '/': 7, '%': 7 };
      const FOLHAS = ['campo', 'num', 'str', 'macro', 'cte', 'hoje', 'ref', 'total', 'sub'];
      function expr(min) {
        let esq = unario();
        for (;;) {
          const k = ver();
          if (ehOp(k, '?') && min <= 1) {
            i++;
            const a = expr(1);
            if (!ehOp(ver(), ':')) falha('falta o "senão" (:) do "então" (?)');
            i++;
            const b = expr(1);
            esq = { k: 'tern', c: esq, a, b, i0: esq.i0, i1: b.i1 };
            continue;
          }
          const p = k && k.t === 'op' ? PREC[k.v] : undefined;
          if (!p || p < min) return esq;
          i++;
          const dir = expr(p + 1);
          esq = { k: 'bin', op: k.v, a: esq, b: dir, i0: esq.i0, i1: dir.i1 };
        }
      }
      function unario() {
        const k = ver();
        if (k && ((k.t === 'op' && (k.v === '!' || k.v === '-' || k.v === '+')) || (k.t === 'fn' && k.v === 'typeof'))) {
          const i0 = i++;
          const a = unario();
          return { k: 'un', op: k.v, a, i0, i1: a.i1 };
        }
        return posfixo(primario());
      }
      function args() {
        const lst = [];
        i++;
        if (ehOp(ver(), ')')) { i++; return lst; }
        for (;;) {
          lst.push(expr(0));
          if (ehOp(ver(), ',')) { i++; continue; }
          if (!ehOp(ver(), ')')) falha('falta fechar o parêntese da função');
          i++;
          return lst;
        }
      }
      function posfixo(n) {
        for (;;) {
          const k = ver();
          if (ehOp(k, '(')) { const a = args(); n = { k: 'call', f: n, args: a, i0: n.i0, i1: i - 1 }; }
          else if (k && k.t === 'fn' && k.v[0] === '.') { i++; n = { k: 'membro', obj: n, nome: k.v, i0: n.i0, i1: i - 1 }; }
          else if (ehOp(k, '[')) {
            i++;
            const idx = expr(0);
            if (!ehOp(ver(), ']')) falha('falta fechar o "]"');
            i++;
            n = { k: 'membro', obj: n, idx, i0: n.i0, i1: i - 1 };
          } else return n;
        }
      }
      function primario() {
        const k = ver();
        const i0 = i;
        if (!k) falha('a fórmula termina no meio');
        if (ehOp(k, '(')) {
          i++;
          const a = expr(0);
          if (!ehOp(ver(), ')')) falha('falta fechar parêntese');
          i++;
          return { k: 'grupo', a, i0, i1: i - 1 };
        }
        if (k.t === 'fn' && k.v === 'new') {
          i++;
          const f = ver();
          if (!f || f.t !== 'fn' || f.v[0] === '.') falha('"new" sem o nome do que criar');
          i++;
          const a = ehOp(ver(), '(') ? args() : [];
          return { k: 'new', nome: f.v, args: a, i0, i1: i - 1 };
        }
        if (k.t === 'fn' && k.v[0] !== '.') { i++; return { k: 'nome', v: k.v, i0, i1: i0 }; }
        if (FOLHAS.includes(k.t)) { i++; return { k: 'folha', tok: k, i0, i1: i0 }; }
        falha('"' + (k.t === 'op' ? k.v : fxTextoTokenFrm(k)) + '" fora do lugar');
      }
      if (!ts.length) falha('fórmula vazia');
      const raiz = expr(0);
      if (i < ts.length) falha('"' + fxTextoTokenFrm(ts[i]) + '" fora do lugar (falta operador antes?)');
      return raiz;
    }

    const fxLista = a => a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
    const FX_FN_FRASE = {
      parseInt: a => 'a parte inteira de ' + a[0],
      parseFloat: a => a[0] + ' como número decimal',
      Number: a => a[0] + ' como número',
      String: a => a[0] + ' como texto',
      'Math.round': a => a[0] + ' arredondado',
      'Math.floor': a => a[0] + ' arredondado para baixo',
      'Math.ceil': a => a[0] + ' arredondado para cima',
      'Math.abs': a => 'o valor sem sinal de ' + a[0],
      'Math.min': a => 'o menor entre ' + fxLista(a),
      'Math.max': a => 'o maior entre ' + fxLista(a),
      'Math.pow': a => a[0] + ' elevado a ' + a[1],
      'Math.sqrt': a => 'a raiz quadrada de ' + a[0],
      isNaN: a => a[0] + ' não ser número'
    };
    const FX_MET_FRASE = {
      '.toFixed': (o, a) => o + ' com ' + (a[0] || '0') + ' casa(s) decimal(is)',
      '.toString': o => o + ' como texto',
      '.toUpperCase': o => o + ' em maiúsculas',
      '.toLowerCase': o => o + ' em minúsculas',
      '.trim': o => o + ' sem espaços nas pontas',
      '.replace': (o, a) => o + ' trocando ' + a[0] + ' por ' + a[1],
      '.replaceAll': (o, a) => o + ' trocando todo ' + a[0] + ' por ' + a[1],
      '.substring': o => 'um pedaço de ' + o,
      '.slice': o => 'um pedaço de ' + o,
      '.includes': (o, a) => o + ' contém ' + a[0],
      '.padStart': (o, a) => o + ' completado à esquerda até ' + a[0] + ' caractere(s)',
      '.split': (o, a) => o + ' dividido em partes por ' + a[0],
      '.getFullYear': o => 'o ano de ' + o,
      '.getMonth': o => 'o mês (0 a 11) de ' + o,
      '.getDate': o => 'o dia de ' + o,
      '.toLocaleDateString': o => o + ' como dd/mm/aaaa'
    };
    const FX_CMP_FRASE = { '>': 'é maior que', '<': 'é menor que', '>=': 'é maior ou igual a', '<=': 'é menor ou igual a',
      '==': 'é igual a', '===': 'é igual a', '!=': 'é diferente de', '!==': 'é diferente de' };

    // Nó → frase em português. infoCampo(id) dá o rótulo do campo.
    function fxFrase(n, infoCampo) {
      const f = x => fxFrase(x, infoCampo);
      const solto = x => x.k === 'grupo' ? solto(x.a) : x;
      const sub = x => { const s = solto(x); return s.k === 'bin' || s.k === 'tern' ? '(' + f(s) + ')' : f(s); };
      const ehTexto = x => { const s = solto(x); return s.k === 'folha' && (s.tok.t === 'str' || (s.tok.t === 'campo' && !!s.tok.q)); };
      switch (n.k) {
        case 'grupo': return f(n.a);
        case 'folha': {
          const k = n.tok;
          if (k.t === 'campo') { const c = infoCampo(k.id); return c ? '"' + c.rotulo + '"' : 'o campo #' + k.id; }
          if (k.t === 'num') return k.v;
          if (k.t === 'cte') return k.v.trim();
          if (k.t === 'str') return k.v;
          if (k.t === 'macro') return (fxMacro(k.v) || {}).desc || k.v;
          if (k.t === 'hoje') return 'a data de hoje';
          return '{' + (k.v ?? '') + '}';
        }
        case 'nome': return ({ true: 'verdadeiro', false: 'falso', null: 'vazio', undefined: 'vazio' })[n.v] || n.v;
        case 'un':
          if (n.op === '!') return 'não ' + sub(n.a);
          if (n.op === '-') return 'menos ' + sub(n.a);
          if (n.op === '+') return sub(n.a) + ' como número';
          return 'o tipo de ' + sub(n.a);
        case 'tern': return 'se ' + f(n.c) + ', então ' + f(n.a) + '; senão, ' + f(n.b);
        case 'bin': {
          if (n.op === '+') {
            const itens = [];
            const juntar = x => { if (x.k === 'bin' && x.op === '+') { juntar(x.a); juntar(x.b); } else itens.push(x); };
            juntar(n);
            const txt = itens.map(sub);
            return itens.some(ehTexto) ? txt.join(', ') + ' juntos como texto' : 'a soma de ' + fxLista(txt);
          }
          const a = sub(n.a), b = sub(n.b);
          if (n.op === '-') return a + ' menos ' + b;
          if (n.op === '*') return a + ' vezes ' + b;
          if (n.op === '/') return a + ' dividido por ' + b;
          if (n.op === '%') return 'o resto da divisão de ' + a + ' por ' + b;
          if (n.op === '&&') return a + ' e ' + b;
          if (n.op === '||') return a + ' ou ' + b;
          if (n.op === '??') return a + ' (se vazio, ' + b + ')';
          return a + ' ' + (FX_CMP_FRASE[n.op] || n.op) + ' ' + b;
        }
        case 'call': {
          const a = n.args.map(sub);
          if (n.f.k === 'nome' && FX_FN_FRASE[n.f.v]) return FX_FN_FRASE[n.f.v](a.length ? a : ['?']);
          if (n.f.k === 'membro' && n.f.nome && FX_MET_FRASE[n.f.nome]) return FX_MET_FRASE[n.f.nome](sub(n.f.obj), a);
          return 'o resultado de ' + (n.f.k === 'nome' ? n.f.v : n.f.k === 'membro' && n.f.nome ? sub(n.f.obj) + n.f.nome : sub(n.f)) + '(' + a.join(', ') + ')';
        }
        case 'membro':
          if (n.idx) return 'o item ' + f(n.idx) + ' de ' + sub(n.obj);
          if (n.nome === '.length') return 'o tamanho de ' + sub(n.obj);
          return sub(n.obj) + n.nome;
        case 'new':
          if (n.nome === 'Date') return n.args.length ? 'a data ' + fxLista(n.args.map(sub)) : 'a data e hora de agora';
          return 'um novo ' + n.nome;
        default: return '?';
      }
    }

    const FX_FORMATOS = { 1: 'dias', 2: 'meses', 3: 'meses e dias', 4: 'anos', 5: 'anos e dias', 6: 'anos e meses', 7: 'anos, meses e dias' };

    // O que a fórmula faz, numa frase. o = { dialeto, infoCampo, formato, considerar }
    function fxDescrever(texto, o) {
      const t = String(texto ?? '').trim();
      if (!t) return { ok: false, texto: '' };
      const rot = k => k.t === 'campo' ? fxFrase({ k: 'folha', tok: k }, o.infoCampo) : k.t === 'hoje' ? 'a data de hoje' : '"' + k.v + '"';
      try {
        if (t.startsWith('FRM')) {
          const raiz = fxParseExpr(fxLexFrm(t.slice(3)));
          let r = raiz;
          while (r.k === 'grupo') r = r.a;
          if (r.k === 'tern') return { ok: true, texto: 'Se ' + fxFrase(r.c, o.infoCampo) + ', o campo recebe ' + fxFrase(r.a, o.infoCampo) + '; senão, recebe ' + fxFrase(r.b, o.infoCampo) + '.' };
          if ((r.k === 'bin' && (FX_CMP_FRASE[r.op] || r.op === '&&' || r.op === '||')) || (r.k === 'un' && r.op === '!')) {
            return { ok: true, texto: 'O campo recebe "true" se ' + fxFrase(r, o.infoCampo) + '; senão, "false".' };
          }
          return { ok: true, texto: 'O campo recebe ' + fxFrase(raiz, o.infoCampo) + '.' };
        }
        const { tokens } = fxTokenizar(t);
        if (o.dialeto === 'diffdate') {
          const s = fxSlotsDatas(tokens);
          if (!s.exato) return { ok: false, texto: 'Escolha a data maior e a data menor.' };
          const fmt = FX_FORMATOS[parseInt(o.formato, 10)];
          return { ok: true, texto: 'O campo recebe o tempo entre ' + rot(s.b) + ' e ' + rot(s.a) + (fmt ? ', em ' + fmt : ' (escolha o formato)') +
            (o.considerar ? ', contando o dia inicial' : '') + '.' };
        }
        if (o.dialeto === 'concat') {
          const itens = tokens.filter(k => k.t !== 'op').map(k => k.t === 'cte' ? '"' + k.v.split(' ').join('') + '"' : k.t === 'hoje' ? 'a data e hora de hoje' : rot(k));
          return { ok: true, texto: 'O campo recebe ' + fxLista(itens) + (itens.length > 1 ? ' juntos como texto, sem espaços.' : ' como texto.') };
        }
        const totaliza = tokens.some(k => k.t === 'total' || k.t === 'sub');
        if (tokens.some(k => k.t === 'raw' || k.t === 'ref')) return { ok: false, texto: 'Corrija os pedaços em vermelho para ver o que a fórmula faz.' };
        const raiz = fxParseExpr(tokens.filter(k => k.t !== 'total' && k.t !== 'sub'));
        return { ok: true, texto: 'O campo recebe ' + fxFrase(raiz, o.infoCampo) +
          (totaliza ? ', somando cada campo de subformulário em todas as linhas' : '') + '.' };
      } catch (e) {
        return { ok: false, texto: 'Ainda não dá para descrever: ' + e.message + '.' };
      }
    }

    // Depuração do FRM: cada parte da expressão, com os valores trocados como o ACTO troca.
    function fxPassosFrm(corpo, leituras, infoCampo) {
      const ts = fxLexFrm(corpo);
      let raiz;
      try { raiz = fxParseExpr(ts); } catch (e) { return { passos: [], erro: e.message }; }
      const nos = [];
      const coletar = n => {
        switch (n.k) {
          case 'grupo': coletar(n.a); return;
          case 'bin': coletar(n.a); coletar(n.b); break;
          case 'un': coletar(n.a); break;
          case 'tern': coletar(n.c); coletar(n.a); coletar(n.b); break;
          case 'call': if (n.f.k === 'membro') coletar(n.f.obj); n.args.forEach(coletar); break;
          case 'membro': coletar(n.obj); if (n.idx) coletar(n.idx); break;
          case 'new': n.args.forEach(coletar); break;
          case 'folha': if (n.tok.t !== 'macro') return; break;
          default: return;
        }
        nos.push(n);
      };
      coletar(raiz);
      const todo = corpo.slice(ts[raiz.i0].ini, ts[raiz.i1].fim);
      const vistos = new Set();
      const passos = [];
      for (const n of nos) {
        const src = corpo.slice(ts[n.i0].ini, ts[n.i1].fim);
        if (src === todo || vistos.has(src)) continue;
        vistos.add(src);
        let conta = src;
        for (const l of leituras || []) conta = conta.split('{' + l.ref + '}').join(String(l.entrou ?? ''));
        passos.push({ desc: fxFrase(n, infoCampo), trecho: src, conta });
        if (passos.length >= 25) break;
      }
      return { passos, erro: null };
    }

    const fxLimpaRotulo = s => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

    // Dados do campo referenciado pela fórmula.
    function fxInfoCampo(id) {
      const c = fx && fx.mapa ? fx.mapa.get(String(id)) : campos.find(x => String(x.codFormularioCampo) === String(id));
      if (!c) return null;
      const nome = c.nome || c.nomeCampo || '';
      return { codCampo: Number(c.codCampo), mask: c.mask, nome, rotulo: fxLimpaRotulo(c.legenda) || nome || ('#' + id) };
    }

    // Opções de validação da fórmula atual.
    function fxOpcoesValidar() {
      return { dialeto: fx.dialeto, idProprio: fx.campo.codFormularioCampo, infoCampo: fxInfoCampo, formato: $('fxFormato').value,
        considerar: $('fxConsiderar').checked };
    }

    // Abre o editor de fórmulas do campo.
    function abrirFormulaModal() {
      if (!selCampo || Number(selCampo.codCampo) !== 2) return;
      const c = selCampo;
      const p = propObjOf(c) || {};
      fx = { campo: c, dialeto: fxDialeto(c.mask), frm: false, tokens: [], cursor: 0, slotAtivo: 'a', foco: null,
        valoresTeste: {}, paletaChave: null, testeChave: null, camposChave: null,
        mapa: new Map(campos.map(x => [String(x.codFormularioCampo), x])) };
      $('fxTitulo').textContent = 'Editor de fórmula — ' + (fxLimpaRotulo(c.legenda) || c.nome || c.nomeCampo || ('campo ' + c.codFormularioCampo));
      $('fxTexto').value = String(p.formula || '');
      const f = parseInt(p.formato, 10);
      $('fxFormato').value = f >= 1 && f <= 7 ? String(f) : '';
      $('fxConsiderar').checked = flag(p.considerarDataInicio);
      $('fxBusca').value = '';
      $('fxPalMsg').textContent = '';
      $('fxPalInfo').textContent = '';
      $('fxTesteRes').innerHTML = '';
      $('fxTesteWrap').open = false;
      fxTextoEditado();
      if (fx.dialeto === 'diffdate' && !fx.frm) {
        const s = fxSlotsDatas(fx.tokens);
        fx.slotAtivo = s.a && !s.b ? 'b' : 'a';
        fxRenderDatas();
      }
      $('formulaModal').classList.add('on');
    }

    // Fecha o editor de fórmulas.
    function fecharFormulaModal() {
      $('formulaModal').classList.remove('on');
      fx = null;
    }

    // Atualiza as peças após edição do texto.
    function fxTextoEditado() {
      if (!fx) return;
      const t = $('fxTexto').value;
      fx.frm = t.startsWith('FRM');
      fx.tokens = fx.frm ? fxLexFrm(t.slice(3)) : fxTokenizar(t).tokens;
      fx.cursor = fx.tokens.length;
      fxRender();
    }

    // Atualiza o editor com novas peças e cursor.
    function fxAplicarTokens(tokens, cursor) {
      fx.tokens = tokens;
      fx.cursor = Math.max(0, Math.min(cursor ?? tokens.length, tokens.length));
      $('fxTexto').value = fx.frm ? 'FRM' + fxSerializarFrm(tokens) : fxSerializar(tokens);
      $('fxPalMsg').textContent = '';
      fxRender();
    }

    // Alterna entre modo visual e texto.
    function fxTrocarModo(modo) {
      if (!fx) return;
      const ta = $('fxTexto');
      const t = ta.value;
      $('fxPalInfo').textContent = '';
      if (modo === 'frm' && !t.startsWith('FRM')) {
        // Conta vira JavaScript equivalente ({CTE3} → 3, Hoje → data em JS); concatenação e datas só ganham o prefixo.
        const conv = fx.dialeto === 'aritmetica' ? fxParaFrm(fxTokenizar(t).tokens) : null;
        ta.value = 'FRM' + (conv ? fxSerializarFrm(conv) : t.trim());
      }
      if (modo === 'visual' && t.startsWith('FRM')) {
        const conv = fxDeFrm(fxLexFrm(t.slice(3)));
        ta.value = conv ? fxSerializar(conv) : t.slice(3).trim();
        if (!conv) $('fxPalInfo').textContent = 'O JavaScript não tem equivalente na conta simples: confira os avisos abaixo.';
      }
      fxTextoEditado();
    }

    // Item de JavaScript clicado na conta simples: a fórmula passa a ser FRM.
    function fxVirarFrm(oQue) {
      if (fx.frm) return true;
      const conv = fx.dialeto === 'aritmetica' ? fxParaFrm(fx.tokens) : null;
      if (!conv) {
        $('fxPalMsg').textContent = fx.dialeto === 'aritmetica'
          ? 'Esta conta usa soma de subformulário ({T}/{S}) ou pedaços inválidos e não pode virar FRM sozinha.'
          : 'Use o botão "FRM (JavaScript)" para escrever em JavaScript.';
        return false;
      }
      fx.frm = true;
      fx.tokens = conv;
      fx.foco = 'visual';
      $('fxTexto').value = 'FRM' + fxSerializarFrm(conv);
      $('fxPalInfo').textContent = 'A fórmula virou FRM (JavaScript) para usar ' + oQue + '. Números fixos viraram números do JavaScript.';
      return true;
    }

    // Insere trecho JavaScript na fórmula FRM.
    function fxInserirJs(tipo, v) {
      if (!fx) return;
      const rot = tipo === 'fn' ? v : tipo === 'macro' ? (fxMacro(v) || {}).rot : '"' + ((FX_OP_INFO[v] || [v])[0]) + '"';
      if (!fxVirarFrm(rot)) return;
      if (tipo === 'fn') fxInserirFn(v);
      else fxInserirToken({ t: tipo, v });
    }

    // Insere uma função na fórmula FRM.
    function fxInserirFn(nome) {
      if (!fx || !fx.frm) return;
      const metodo = nome[0] === '.';
      const ks = metodo ? [{ t: 'fn', v: nome }, { t: 'op', v: '(' }, { t: 'num', v: '2' }, { t: 'op', v: ')' }]
        : [{ t: 'fn', v: nome }, { t: 'op', v: '(' }, { t: 'op', v: ')' }];
      // Clicada logo depois de um valor, no fim da conta: a função envolve a conta inteira.
      const fimDeValor = k => !!k && (k.t !== 'op' || k.v === ')') && k.t !== 'fn' && k.t !== 'raw';
      const envolver = toks => {
        const grupo = metodo ? [{ t: 'op', v: '(' }, ...toks, { t: 'op', v: ')' }] : toks;
        return metodo ? [...grupo, ...ks] : [ks[0], ks[1], ...toks, ks[2]];
      };
      if (fx.foco === 'texto') {
        const ta = $('fxTexto');
        const corpo = ta.value.replace(/^FRM/, '');
        const lx = fxLexFrm(corpo);
        if (ta.selectionStart === ta.value.length && fimDeValor(lx[lx.length - 1])) {
          ta.value = 'FRM' + fxSerializarFrm(envolver(lx.map(t => ({ ...t }))));
          ta.selectionStart = ta.selectionEnd = ta.value.length;
          fxTextoEditado();
          return;
        }
        fxInserirNoTexto(fxSerializarFrm(ks), metodo ? 0 : 1);
        return;
      }
      if (fx.cursor === fx.tokens.length && fimDeValor(fx.tokens[fx.tokens.length - 1])) {
        const novos = envolver(fx.tokens.slice());
        fxAplicarTokens(novos, novos.length);
        return;
      }
      const tokens = fx.tokens.slice();
      tokens.splice(fx.cursor, 0, ...ks);
      fxAplicarTokens(tokens, fx.cursor + (metodo ? ks.length : 2));
    }

    // Corrige a fórmula automaticamente.
    function fxCorrigir() {
      if (!fx) return;
      const r = fxAutoCorrigir($('fxTexto').value, fxOpcoesValidar());
      if (!r.correcoes.length) return;
      $('fxTexto').value = r.texto;
      fxTextoEditado();
      $('fxPalInfo').textContent = r.correcoes.length + ' correção(ões) aplicada(s).';
    }

    // Redesenha o editor de fórmulas.
    function fxRender() {
      if (!fx) return;
      $('fxModoVisual').classList.toggle('on', !fx.frm);
      $('fxModoFrm').classList.toggle('on', fx.frm);
      $('fxModoVisual').setAttribute('aria-pressed', String(!fx.frm));
      $('fxModoFrm').setAttribute('aria-pressed', String(fx.frm));
      $('fxDialeto').textContent = fx.frm
        ? 'FRM: o que vem depois de "FRM" é JavaScript; cada {código} é trocado pelo valor cru do campo (vazio vira 0). Campo de texto ou data vai entre aspas. Monte com as peças abaixo ou digite no texto (o clique insere onde estiver o cursor).'
        : fx.dialeto === 'diffdate'
          ? 'Diferença de datas: data maior menos data menor, no formato escolhido. Clique numa caixa para escolher onde a data entra.'
          : fx.dialeto === 'concat'
            ? 'Concatenar: junta os pedaços como texto, sem espaços. Datas entram sem barras e CPF, CNPJ, CEP e telefone, sem máscara.'
            : 'Conta: o valor de cada campo entra na conta; campo vazio vale 0. Resultado negativo vira 0 se a máscara não aceitar negativo.';
      fxRenderPaleta();
      $('fxDatasOpcoes').style.display = fx.dialeto === 'diffdate' && !fx.frm ? '' : 'none';
      (fx.dialeto === 'diffdate' && !fx.frm ? fxRenderDatas : fxRenderZona)();
      fxRenderCampos();
      const texto = $('fxTexto').value;
      const o = fxOpcoesValidar();
      const desc = fxDescrever(texto, o);
      $('fxDescricao').innerHTML = desc.texto
        ? `<span class="prop-label" style="margin:0">O que a f&oacute;rmula faz</span><div class="${desc.ok ? '' : 'fx-dica'}">${esc(desc.texto)}</div>` : '';
      $('fxDescricao').style.display = desc.texto ? '' : 'none';
      const av = fxValidar(texto, o);
      $('fxAvisos').innerHTML = av.length
        ? av.map(a => `<div class="fx-aviso-${a.nivel}">${a.nivel === 'erro' ? '✖' : '⚠'} ${esc(a.msg)}</div>`).join('')
        : '<div class="fx-aviso-ok">✓ Nenhum problema encontrado.</div>';
      const cor = fxAutoCorrigir(texto, o);
      $('fxCorrecoes').innerHTML = cor.correcoes.length
        ? `<div class="fx-corr-tit">Autocorretor sugere</div><ul>${cor.correcoes.map(m => '<li>' + esc(m) + '</li>').join('')}</ul>
          <div class="fx-corr-pe"><span class="fx-dica">Fica assim: <code class="fx-mono">${esc(cor.texto)}</code></span>
          <button type="button" class="btn-s" onclick="fxCorrigir()" title="Aplicar as correções sugeridas à fórmula" aria-label="Aplicar as correções sugeridas à fórmula">Corrigir</button></div>` : '';
      $('fxCorrecoes').style.display = cor.correcoes.length ? '' : 'none';
      fxRenderTeste();
    }

    // Desenha a paleta de peças do dialeto.
    function fxRenderPaleta() {
      const chave = (fx.frm ? 'frm' : fx.dialeto);
      if (fx.paletaChave === chave) return;
      fx.paletaChave = chave;
      const bt = (rot, acao, titulo, cls = '') =>
        `<button type="button" class="btn-s ${cls}" title="${esc(titulo)}" aria-label="${esc(titulo)}" onclick="${acao}">${esc(rot)}</button>`;
      const grupo = (id, ph, acao, rot) => `<span class="fx-pal-grupo"><input class="prop-input" type="text" id="${id}" placeholder="${esc(ph)}" aria-label="${esc(ph)}"
        onkeydown="if(event.key==='Enter'){event.preventDefault();${acao}}"><button type="button" class="btn-s" onclick="${acao}">${esc(rot)}</button></span>`;
      const secao = (titulo, corpo) => `<div class="fx-pal-sec"><span class="fx-pal-tit">${esc(titulo)}</span><div class="fx-paleta">${corpo}</div></div>`;
      const ops = (lst, ehJs) => lst.map(v => bt(FX_OP_INFO[v][0], ehJs ? `fxInserirJs('op','${v}')` : `fxInserirOp('${v}')`,
        FX_OP_INFO[v][1] + ' (' + v + ')', 'fx-op')).join('');
      // Itens de JavaScript: na conta simples, usá-los converte a fórmula em FRM.
      const js = () => [
        secao('Comparar', ops(['>', '<', '>=', '<=', '==', '!='], true)),
        secao('Condição', ops(['&&', '||', '!', '?', ':', '??'], true)),
        secao('Funções', FX_FUNCOES.map(([n, t]) => bt(n === '.toFixed' ? '.toFixed(2)' : n + '( )', `fxInserirJs('fn','${n}')`, t, 'fx-fn')).join('')),
        secao('Data', FX_MACROS.map(m => bt(m.rot, `fxInserirJs('macro','${m.k}')`, m.desc[0].toUpperCase() + m.desc.slice(1) + ' — ' + m.js)).join(''))
      ].join('');
      let h = '';
      if (fx.frm) {
        h = secao('Conta', ops(['+', '-', '*', '/', '%', '(', ')', ','])) + js() +
          secao('Valores', grupo('fxCte', 'Número', 'fxAddCte()', 'Inserir') + grupo('fxTxt', 'Texto', 'fxAddTexto()', 'Inserir') +
            grupo('fxCod', 'Código de campo', 'fxAddCodigo()', 'Inserir'));
      } else if (fx.dialeto === 'aritmetica') {
        h = secao('Conta', ops(['+', '-', '*', '/', '(', ')']) + grupo('fxCte', 'Número fixo', 'fxAddCte()', 'Adicionar') +
          bt('Σ Somar linhas do subformulário', "fxInserirToken({t:'total'})", 'Somar todas as linhas do subformulário do campo ao lado ({T})') +
          grupo('fxCod', 'Código de campo', 'fxAddCodigo()', 'Adicionar')) +
          `<details class="fx-pal-mais"><summary>Mais operadores e funções (JavaScript — a fórmula vira FRM)</summary>${js()}</details>`;
      } else if (fx.dialeto === 'concat') {
        h = secao('Pedaços', grupo('fxCte', 'Texto fixo', 'fxAddCte()', 'Adicionar') +
          bt('Data e hora de hoje', "fxInserirToken({t:'hoje'})", 'Data e hora de hoje (ddmmaaaahhmm)') +
          grupo('fxCod', 'Código de campo', 'fxAddCodigo()', 'Adicionar'));
      } else {
        h = bt('Hoje', "fxInserirToken({t:'hoje'})", 'Usar a data de hoje na caixa selecionada');
      }
      $('fxPaleta').innerHTML = h;
    }

    // Rótulo legível de uma peça.
    function fxRotuloToken(k) {
      switch (k.t) {
        case 'campo': { const c = fxInfoCampo(k.id); return (c ? c.rotulo : '#' + k.id) + (k.q ? ' (texto)' : ''); }
        case 'op': return fx && fx.frm ? (FX_OP_INFO[k.v] || [k.v])[0] : (({ '*': '×', '/': '÷', '-': '−' })[k.v] || k.v);
        case 'cte': return fx && fx.dialeto === 'concat' ? '“' + k.v + '”' : k.v.trim();
        case 'hoje': return fx && fx.dialeto === 'concat' ? 'Data e hora de hoje' : 'Hoje';
        case 'macro': return (fxMacro(k.v) || { rot: k.v }).rot;
        case 'total': return 'Σ todas as linhas {T}';
        case 'sub': return 'Σ subformulários {S' + k.v + '}';
        case 'ref': return '{' + k.v + '}';
        default: return k.v;
      }
    }

    // HTML de uma peça da fórmula.
    function fxChipHtml(k, i, extraCls = '') {
      const cls = k.t === 'campo' ? (fxInfoCampo(k.id) ? 'campo' : 'campo erro')
        : k.t === 'op' ? 'op' : k.t === 'fn' ? 'fn' : (k.t === 'raw' || k.t === 'ref') ? 'erro' : 'fixo';
      const c = k.t === 'campo' ? fxInfoCampo(k.id) : null;
      const cod = fx && fx.frm ? fxTextoTokenFrm(k) : fxSerializar([k]);
      const titulo = c ? c.rotulo + (c.nome ? ' · ' + c.nome : '') + ' · cód. ' + k.id + (k.q ? ' · entre aspas (texto)' : '')
        : k.t === 'op' && fx && fx.frm && FX_OP_INFO[k.v] ? FX_OP_INFO[k.v][1] + ' (' + k.v + ')'
          : k.t === 'macro' ? (fxMacro(k.v) || {}).desc + ' — ' + cod : cod;
      return `<span class="fx-chip ${cls} ${extraCls}" draggable="true" tabindex="0" role="button" data-i="${i}"
        title="${esc(titulo)}" ondragstart="fxDragChip(event,${i})" onclick="fxCursorEm(${i})" onkeydown="fxChipTecla(event,${i})"><span>${esc(fxRotuloToken(k))}</span><button
        type="button" class="fx-x" tabindex="-1" aria-label="${esc('Remover ' + fxRotuloToken(k))}" title="Remover" onclick="event.stopPropagation();fxRemover(${i})">×</button></span>`;
    }

    // Desenha a área de montagem da fórmula.
    function fxRenderZona() {
      const partes = fx.tokens.map((k, i) => fxChipHtml(k, i));
      partes.splice(fx.cursor, 0, '<span class="fx-caret" aria-hidden="true"></span>');
      $('fxVisual').innerHTML = `<div class="fx-zona" id="fxZona" ondragover="fxDragOver(event)" ondragleave="fxDragLeave(event)"
        ondrop="fxDrop(event)" onclick="if(event.target===this)fxCursorFim()">${fx.frm ? '<span class="fx-frm-tag" title="Prefixo que liga o JavaScript">FRM</span>' : ''}${fx.tokens.length ? partes.join('')
          : '<span class="fx-dica">Arraste campos para cá ou clique neles na lista à esquerda.</span>'}</div>
        <div class="fx-dica" style="margin-top:4px">Clique numa peça para inserir depois dela · arraste para reordenar · Delete remove · Alt+←/→ move.</div>`;
    }

    // Desenha os dois campos da diferença de datas.
    function fxRenderDatas() {
      const s = fxSlotsDatas(fx.tokens);
      const caixa = (l, rotulo) => {
        const k = s[l];
        const chip = k ? `<span class="fx-chip ${k.t === 'campo' ? (fxInfoCampo(k.id) ? 'campo' : 'campo erro') : 'fixo'}"><span>${esc(fxRotuloToken(k))}</span><button
          type="button" class="fx-x" aria-label="${esc('Remover ' + fxRotuloToken(k))}" title="Remover" onclick="event.stopPropagation();fxLimparSlot('${l}')">×</button></span>`
          : '<span class="fx-dica">Arraste um campo de data ou clique em Hoje.</span>';
        return `<div class="fx-slot ${fx.slotAtivo === l ? 'ativo' : ''}" tabindex="0" role="button" aria-pressed="${fx.slotAtivo === l}"
          onclick="fxSlotAtivo('${l}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();fxSlotAtivo('${l}')}"
          ondragover="fxDragOver(event)" ondragleave="fxDragLeave(event)" ondrop="fxDropSlot(event,'${l}')">
          <span class="prop-label" style="margin:0">${rotulo}</span><div>${chip}</div></div>`;
      };
      $('fxVisual').innerHTML = (s.representavel ? ''
        : '<div class="fx-dica" style="color:var(--warn);margin-bottom:6px">A fórmula atual não segue o padrão {data maior}-{data menor}. Escolha as datas abaixo para substituí-la.</div>') +
        `<div class="fx-slots">${caixa('a', 'Data maior (mais recente)')}<span class="fx-slot-menos" aria-hidden="true">−</span>${caixa('b', 'Data menor (mais antiga)')}</div>`;
    }

    // Campos que podem entrar na fórmula.
    function fxCamposElegiveis() {
      const proprio = String(fx.campo.codFormularioCampo);
      const soData = fx.dialeto === 'diffdate' && !fx.frm;
      return campos.filter(c => /^\d+$/.test(String(c.codFormularioCampo)) && String(c.codFormularioCampo) !== proprio &&
        (soData ? (Number(c.codCampo) === 9 || c.mask === 'maskdate') : FX_LIDOS.has(Number(c.codCampo))));
    }

    // Lista os campos disponíveis com busca.
    function fxRenderCampos() {
      if (!fx) return;
      const q = norm($('fxBusca').value);
      const chave = q + '|' + fx.dialeto + '|' + fx.frm;
      if (fx.camposChave === chave) return;
      fx.camposChave = chave;
      const lst = fxCamposElegiveis().filter(c => !q ||
        norm([fxLimpaRotulo(c.legenda), c.nome, c.nomeCampo, c.codFormularioCampo].join(' ')).includes(q));
      const semCodigo = campos.filter(c => !/^\d+$/.test(String(c.codFormularioCampo)) && FX_LIDOS.has(Number(c.codCampo))).length;
      $('fxListaCampos').innerHTML = (lst.length ? lst.map(c => {
        const id = String(c.codFormularioCampo);
        const info = fxInfoCampo(id);
        return `<div class="fx-campo" draggable="true" tabindex="0" role="button" title="${esc(info.rotulo + ' · cód. ' + id)}"
          ondragstart="fxDragCampo(event,'${id}')" onclick="fxInserirCampo('${id}')"
          onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();fxInserirCampo('${id}')}">
          <div class="fx-campo-rot">${esc(info.rotulo)}</div><small>${esc((info.nome ? info.nome + ' · ' : '') + tipoLabel(c.codCampo) + ' · ' + id)}</small></div>`;
      }).join('') : `<div class="fx-dica" style="padding:10px">${q ? 'Nenhum campo encontrado.'
        : fx.dialeto === 'diffdate' && !fx.frm ? 'Nenhum campo de data neste formulário. Adicione um campo Data, salve o formulário e reabra este editor (ou use Hoje).'
          : 'Nenhum campo disponível. Adicione campos ao formulário, salve e reabra este editor.'}</div>`) +
        (semCodigo ? `<div class="fx-dica" style="padding:8px">${semCodigo} campo(s) novo(s) ainda sem código — salve o formulário para usá-los.</div>` : '');
    }

    // Insere um trecho na posição do cursor.
    function fxInserirNoTexto(trecho, recuo = 0) {
      const ta = $('fxTexto');
      // nunca antes do prefixo FRM
      const ini = Math.max(ta.selectionStart ?? ta.value.length, ta.value.startsWith('FRM') ? 3 : 0);
      const fim = Math.max(ta.selectionEnd ?? ini, ini);
      ta.value = ta.value.slice(0, ini) + trecho + ta.value.slice(fim);
      ta.focus();
      ta.selectionStart = ta.selectionEnd = ini + trecho.length - recuo;
      fxTextoEditado();
    }

    // Insere uma peça na fórmula.
    function fxInserirToken(k) {
      if (!fx) return;
      if (fx.frm) {
        if (k.t === 'total' || k.t === 'sub') { $('fxPalMsg').textContent = '{T} não funciona no FRM.'; return; }
        if (k.t === 'hoje') k = { t: 'macro', v: 'hoje' };
        if (k.t === 'cte') k = /^\d+(\.\d+)?$/.test(k.v) ? { t: 'num', v: k.v } : { t: 'str', v: fxAspas(k.v) };
        if (fx.foco === 'texto') { fxInserirNoTexto(fxSerializarFrm([k])); return; }
        const tokens = fx.tokens.slice();
        tokens.splice(fx.cursor, 0, k);
        fxAplicarTokens(tokens, fx.cursor + 1);
        return;
      }
      if (fx.dialeto === 'diffdate') {
        if (k.t !== 'campo' && k.t !== 'hoje') return;
        const s = fxSlotsDatas(fx.tokens);
        const a = s.representavel ? s.a : null, b = s.representavel ? s.b : null;
        const novo = { a, b, [fx.slotAtivo]: k };
        if (fx.slotAtivo === 'a' && !novo.b) fx.slotAtivo = 'b';
        fxAplicarTokens(fxMontarDatas(novo.a, novo.b));
        return;
      }
      const tokens = fx.tokens.slice();
      tokens.splice(fx.cursor, 0, k);
      fxAplicarTokens(tokens, fx.cursor + 1);
    }

    const fxInserirCampo = id => fxInserirToken({ t: 'campo', id: String(id) });
    const fxInserirOp = v => fxInserirToken({ t: 'op', v });

    // Adiciona um número fixo.
    function fxAddCte() {
      if (!fx) return;
      const inp = $('fxCte');
      const bruto = inp.value;
      const msg = $('fxPalMsg');
      if (!bruto.trim()) { msg.textContent = 'Digite o valor antes de adicionar.'; inp.focus(); return; }
      if (fx.frm || fx.dialeto === 'aritmetica') {
        const n = bruto.trim().replace(',', '.');
        if (!/^\d+(\.\d+)?$/.test(n)) {
          msg.textContent = 'Número fixo aceita só algarismos e um separador decimal (ex.: 100 ou 0.5)' + (fx.frm ? '; para texto use o campo Texto.' : '.');
          inp.focus();
          return;
        }
        fxInserirToken(fx.frm ? { t: 'num', v: n } : { t: 'cte', v: n });
      } else {
        if (bruto.includes('{') || bruto.includes('}')) { msg.textContent = 'O texto fixo não pode ter "{" nem "}".'; inp.focus(); return; }
        fxInserirToken({ t: 'cte', v: bruto });
      }
      inp.value = '';
    }

    // Adiciona um texto fixo.
    function fxAddTexto() {
      if (!fx || !fx.frm) return;
      const inp = $('fxTxt');
      if (!inp.value) { $('fxPalMsg').textContent = 'Digite o texto antes de inserir.'; inp.focus(); return; }
      fxInserirToken({ t: 'str', v: fxAspas(inp.value) });
      inp.value = '';
    }

    // Adiciona um campo pelo código.
    function fxAddCodigo() {
      if (!fx) return;
      const inp = $('fxCod');
      const id = inp.value.trim();
      if (!/^\d+$/.test(id)) { $('fxPalMsg').textContent = 'Informe o código numérico do campo (ex.: de um subformulário).'; inp.focus(); return; }
      fxInserirCampo(id);
      inp.value = '';
    }

    // Remove uma peça.
    function fxRemover(i) {
      const tokens = fx.tokens.slice();
      tokens.splice(i, 1);
      fxAplicarTokens(tokens, fx.cursor > i ? fx.cursor - 1 : fx.cursor);
    }

    // Posiciona o cursor depois da peça.
    function fxCursorEm(i) { fx.cursor = i + 1; fx.foco = 'visual'; fxRenderZona(); fxFocarChip(i); }
    // Leva o cursor ao fim.
    function fxCursorFim() { fx.cursor = fx.tokens.length; fx.foco = 'visual'; fxRenderZona(); }
    // Foca uma peça.
    function fxFocarChip(i) { const el = document.querySelector('#fxZona .fx-chip[data-i="' + i + '"]'); if (el) el.focus(); }

    // Atalhos de teclado nas peças.
    function fxChipTecla(ev, i) {
      const n = fx.tokens.length;
      if (ev.key === 'Delete' || ev.key === 'Backspace') {
        ev.preventDefault();
        fxRemover(i);
        fxFocarChip(Math.min(i, fx.tokens.length - 1));
      } else if (ev.altKey && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
        ev.preventDefault();
        const j = i + (ev.key === 'ArrowLeft' ? -1 : 1);
        if (j < 0 || j >= n) return;
        const t = fx.tokens.slice();
        [t[i], t[j]] = [t[j], t[i]];
        fxAplicarTokens(t, j + 1);
        fxFocarChip(j);
      } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        ev.preventDefault();
        fxFocarChip(i + (ev.key === 'ArrowLeft' ? -1 : 1));
      } else if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        fxCursorEm(i);
      }
    }

    // Define o campo de data ativo.
    function fxSlotAtivo(l) { fx.slotAtivo = l; fxRenderDatas(); }
    // Limpa um campo de data.
    function fxLimparSlot(l) {
      const s = fxSlotsDatas(fx.tokens);
      const novo = { a: s.a, b: s.b, [l]: null };
      fx.slotAtivo = l;
      fxAplicarTokens(fxMontarDatas(novo.a, novo.b));
    }

    // ── arrastar: campo da lista, peça da fórmula, e a área/caixas de destino ──
    function fxDragCampo(ev, id) {
      ev.dataTransfer.setData(FX_MIME, JSON.stringify({ token: { t: 'campo', id: String(id) } }));
      ev.dataTransfer.setData('text/plain', '{' + id + '}');   // no textarea (FRM) entra como texto
      ev.dataTransfer.effectAllowed = 'copyMove';
    }
    // Início do arraste de uma peça.
    function fxDragChip(ev, i) {
      ev.dataTransfer.setData(FX_MIME, JSON.stringify({ mover: i }));
      ev.dataTransfer.setData('text/plain', fx.frm ? fxTextoTokenFrm(fx.tokens[i]) : fxSerializar([fx.tokens[i]]));
      ev.dataTransfer.effectAllowed = 'move';
      ev.stopPropagation();
    }
    // Destaca a área de soltar.
    function fxDragOver(ev) { ev.preventDefault(); ev.currentTarget.classList.add('over'); }
    // Remove o destaque.
    function fxDragLeave(ev) { ev.currentTarget.classList.remove('over'); }
    // Lê o conteúdo arrastado.
    function fxLerDrop(ev) {
      let d = null;
      try { d = JSON.parse(ev.dataTransfer.getData(FX_MIME) || 'null'); } catch (e) { d = null; }
      if (d && Number.isInteger(d.mover)) return { mover: d.mover };
      // tudo que chega é re-lido do texto: nada de objeto vindo de fora entra cru
      const texto = d && d.token ? fxSerializar([d.token]) : ev.dataTransfer.getData('text/plain');
      let tokens = [];
      if (texto && fx && fx.frm) tokens = fxLexFrm(texto).map(({ ini, fim, ...k }) => k);
      else if (texto) {
        tokens = fxTokenizar(texto).tokens;
        // número solto vale como {CTEn} na conta
        if (fx && fx.dialeto === 'aritmetica') tokens = tokens.map(k => k.t === 'raw' && /^\d+([.,]\d+)?$/.test(k.v) ? { t: 'cte', v: k.v.replace(',', '.') } : k);
      }
      return tokens.length ? { tokens } : null;
    }
    // Solta uma peça ou campo na fórmula.
    function fxDrop(ev) {
      ev.preventDefault();
      ev.currentTarget.classList.remove('over');
      if (!fx) return;
      const d = fxLerDrop(ev);
      if (!d) return;
      let idx = fx.tokens.length;
      const chip = ev.target.closest ? ev.target.closest('.fx-chip') : null;
      if (chip) {
        const r = chip.getBoundingClientRect();
        idx = Number(chip.dataset.i) + (ev.clientX > r.left + r.width / 2 ? 1 : 0);
      }
      const tokens = fx.tokens.slice();
      if (d.mover != null) {
        if (d.mover < 0 || d.mover >= tokens.length) return;
        const [k] = tokens.splice(d.mover, 1);
        if (idx > d.mover) idx--;
        tokens.splice(idx, 0, k);
        fxAplicarTokens(tokens, idx + 1);
        return;
      }
      tokens.splice(idx, 0, ...d.tokens);
      fxAplicarTokens(tokens, idx + d.tokens.length);
    }
    // Solta um campo em uma das datas.
    function fxDropSlot(ev, l) {
      ev.preventDefault();
      ev.currentTarget.classList.remove('over');
      if (!fx) return;
      const d = fxLerDrop(ev);
      const k = d && d.tokens ? d.tokens.find(x => x.t === 'campo' || x.t === 'hoje') : null;
      if (!k) return;
      fx.slotAtivo = l;
      fxInserirToken(k);
    }

    // ── testar: reaproveita o simulador da Operação (mesma semântica do ACTO) ──
    function fxRefsTeste() {
      const t = $('fxTexto').value;
      const ids = t.startsWith('FRM')
        ? [...t.slice(3).matchAll(new RegExp('\\{(\\d+)\\}', 'g'))].map(m => m[1])
        : fx.tokens.filter(k => k.t === 'campo').map(k => k.id);
      return [...new Set(ids)];
    }
    const fxTotaliza = () => !!fx && fx.tokens.some(k => k.t === 'total' || k.t === 'sub');

    // Desenha o simulador da fórmula.
    function fxRenderTeste() {
      const refs = fxRefsTeste();
      const tot = fxTotaliza();
      const chave = refs.join(',') + '|' + tot;
      if (chave === fx.testeChave) return;
      fx.testeChave = chave;
      $('fxTesteCampos').innerHTML = refs.length ? refs.map(id => {
        const c = fxInfoCampo(id);
        const ph = !c && tot ? 'valores das linhas, separados por ;'
          : c && (c.codCampo === 9 || c.mask === 'maskdate') ? 'dd/mm/aaaa'
            : c && c.codCampo === 4 ? '1 (marcado) ou 0' : 'valor';
        return `<label class="fx-teste-lin"><span>${esc(c ? c.rotulo : 'Campo #' + id)} <span class="fx-dica">cód. ${esc(id)}</span></span>
          <input class="prop-input" type="text" data-ref="${esc(id)}" value="${esc(fx.valoresTeste[id] || '')}" placeholder="${esc(ph)}"
          oninput="fx.valoresTeste[this.dataset.ref]=this.value"></label>`;
      }).join('') : '<div class="fx-dica" style="margin-top:6px">A fórmula não usa campos: clique em Calcular para ver o resultado.</div>';
    }

    // Carrega o motor de fórmulas da Operação.
    function fxCarregarMotor() {
      if (window.SigaFormulas) return Promise.resolve(window.SigaFormulas);
      if (fxMotorPromessa) return fxMotorPromessa;
      const caminhos = ['compartilhado/formulas.js'];
      const carregar = src => new Promise((ok, falha) => {
        const s = document.createElement('script');
        const tempo = setTimeout(() => { s.remove(); falha(new Error('o simulador demorou demais para carregar')); }, 10000);
        s.src = src;
        s.onload = () => { clearTimeout(tempo); window.SigaFormulas ? ok(window.SigaFormulas)
          : falha(new Error('o simulador não iniciou (a sessão pode ter expirado; recarregue a página)')); };
        s.onerror = () => { clearTimeout(tempo); s.remove(); falha(new Error('não foi possível baixar o simulador')); };
        document.head.appendChild(s);
      });
      fxMotorPromessa = caminhos.slice(1).reduce((p, src) => p.catch(() => carregar(src)), carregar(caminhos[0]))
        .catch(e => { fxMotorPromessa = null; throw e; });
      return fxMotorPromessa;
    }

    // Simula o resultado com os valores de teste.
    async function fxTestar() {
      if (!fx) return;
      const out = $('fxTesteRes');
      const formula = $('fxTexto').value.trim();
      if (!formula) { out.innerHTML = '<div class="fx-dica">Monte a fórmula antes de testar.</div>'; return; }
      out.innerHTML = '<div class="fx-dica">Calculando…</div>';
      const meu = fx;
      const pedido = meu.pedidoTeste = (meu.pedidoTeste || 0) + 1;
      const valores = { ...meu.valoresTeste };
      const tot = fxTotaliza();
      const diff = meu.dialeto === 'diffdate';
      const f = {
        formula, mask: String(meu.campo.mask || ''), codCampo: 2, codSub: null,
        formato: diff ? (parseInt($('fxFormato').value, 10) || 0) : 0,
        considerarInicio: diff && $('fxConsiderar').checked
      };
      let SF;
      try { SF = await fxCarregarMotor(); } catch (e) {
        if (fx !== meu || meu.pedidoTeste !== pedido) return;
        out.innerHTML = '<div style="color:var(--danger)">' + esc(e.message) + '. Verifique a conexão e clique em Calcular de novo.</div>';
        return;
      }
      if (fx !== meu || meu.pedidoTeste !== pedido) return;
      const val = ref => String(valores[ref] ?? '');
      const ctx = {
        campoDe: ref => {
          const c = fxInfoCampo(ref);
          if (c) return { codCampo: c.codCampo, mask: c.mask, codSub: null };
          return tot && /^\d+$/.test(ref) ? { codCampo: 2, mask: '', codSub: 0 } : null;
        },
        valorDe: val,
        valoresLinhas: ref => val(ref).split(';').map(s => s.trim()),
        agora: new Date()
      };
      let r, prep;
      try { prep = SF.simularActo(f, ctx); } catch (e) {
        out.innerHTML = '<div style="color:var(--danger)">Não foi possível simular: ' + esc(e.message) + '</div>';
        return;
      }
      if (prep.precisaAvaliar && prep.dialeto === 'FRM') {
        // Depuração: cada parte do JavaScript roda isolada, com os valores trocados como o ACTO troca.
        const dep = fxPassosFrm(formula.slice(3), prep.leituras, fxInfoCampo);
        out.innerHTML = '<div class="fx-dica">Executando a fórmula…</div>';
        const cancelado = () => fx !== meu || meu.pedidoTeste !== pedido;
        let resps;
        try { resps = await fxAvaliarIsolado(dep.passos.map(p => p.conta).concat(prep.expr), cancelado); } catch (e) { resps = null; }
        if (fx !== meu || meu.pedidoTeste !== pedido) return;
        if (!Array.isArray(resps) || resps.length !== dep.passos.length + 1) {
          out.innerHTML = '<div style="color:var(--danger)">Não foi possível executar o JavaScript da fórmula neste navegador. Clique em Calcular de novo ou recarregue a página.</div>';
          return;
        }
        r = SF.finalizarActo(prep, resps[resps.length - 1]);
        r.passos = dep.passos.map((p, i) => ({ ...p, resp: resps[i] }));
        r.passosErro = dep.erro;
        out.innerHTML = fxHtmlResultado(r);
        return;
      }
      try {
        if (prep.precisaAvaliar) {
          let resp;
          try { resp = SF.descreverValor(fxAvaliar(prep.expr)); } catch (e) { resp = { ok: false, erro: e.message }; }
          r = SF.finalizarActo(prep, resp);
        } else r = prep;
      } catch (e) {
        out.innerHTML = '<div style="color:var(--danger)">Não foi possível simular: ' + esc(e.message) + '</div>';
        return;
      }
      out.innerHTML = fxHtmlResultado(r);
    }

    // HTML do resultado da simulação.
    function fxHtmlResultado(r) {
      const rot = ref => { const c = fxInfoCampo(ref); return c ? c.rotulo : '{' + ref + '}'; };
      let h;
      if (r.mantem) {
        h = '<div style="color:var(--warn)"><strong>O ACTO não mexe no campo:</strong> ' + esc(r.motivo || '') + '</div>' +
          (r.erro ? '<div class="fx-dica">Erro: ' + esc(r.erro) + '</div>' : '');
      } else if (r.resultado == null || r.resultado === '') {
        h = '<div><strong>Resultado: campo vazio.</strong> ' + esc(r.motivo || '') + '</div>';
      } else {
        h = '<div>Resultado: <strong class="fx-mono">' + esc(r.resultado) + '</strong>' +
          (r.motivo ? ' <span class="fx-dica">— ' + esc(r.motivo) + '</span>' : '') + '</div>';
      }
      if (r.expr) h += '<div class="fx-dica">Expressão montada pelo ACTO: <code class="fx-mono">' + esc(fxCurto(r.expr)) + '</code></div>';
      const trocados = (r.leituras || []).filter(l => l.entrou !== '{' + l.ref + '}');
      if (r.dialeto === 'FRM' && trocados.length) {
        h += '<div class="fx-dica">Valores que entraram: ' + trocados.map(l => esc(rot(l.ref)) + ' = <code class="fx-mono">' +
          esc(fxCurto(l.entrou)) + '</code>').join(' · ') + '</div>';
      }
      const notas = (r.leituras || []).filter(l => l.nota);
      if (notas.length) h += '<ul>' + notas.map(l => '<li>' + esc(rot(l.ref)) + ': ' + esc(l.nota) + '</li>').join('') + '</ul>';
      if (r.passos && r.passos.length) {
        h += '<div class="fx-passos-tit">Passo a passo (cada parte executada isolada)</div><table class="fx-passos"><thead><tr><th>#</th><th>O que faz</th>' +
          '<th>Conta</th><th>Resultado</th></tr></thead><tbody>' + r.passos.map((p, i) => {
          const v = p.resp || {};
          const res = v.ok ? '<code class="fx-mono">' + esc(fxCurto(v.texto)) + '</code> <span class="fx-dica">' + esc(FX_TIPOS[v.tipo] || v.tipo || '') + '</span>'
            : '<span style="color:var(--danger)">' + esc(v.tempoEsgotado ? 'não terminou no tempo-limite' : 'erro: ' + fxCurto(v.erro || '')) + '</span>';
          return '<tr><td>' + (i + 1) + '</td><td>' + esc(p.desc) + '</td><td><code class="fx-mono">' + esc(fxCurto(p.conta)) + '</code></td><td>' + res + '</td></tr>';
        }).join('') + '</tbody></table>';
      } else if (r.passosErro) h += '<div class="fx-dica">Sem passo a passo: ' + esc(r.passosErro) + '.</div>';
      return h;
    }

    const FX_TIPOS = { number: 'número', string: 'texto', boolean: 'sim/não', undefined: 'indefinido', object: 'objeto' };
    const fxCurto = v => { const s = String(v ?? ''); return s.length > 200 ? s.slice(0, 200) + '…' : s; };

    /* O FRM é JavaScript: roda num iframe sem origem (sandbox só com scripts, sem
       acesso à página, aos cookies nem à sessão) e, dentro dele, num Worker que é
       encerrado se passar do tempo. Mesmo esquema da Depuração da Operação. */
    const fxIsolado = (() => {
      const LIMITE_MS = 1500, ESPERA_MS = 3000, MAX_TEXTO = 2000;
      let frame = null, pronto = null, seq = 0, ouvindo = false;
      const pendentes = new Map();
      const texto = v => (v === null || v === undefined ? null : String(v).slice(0, MAX_TEXTO + 20));
      function documentoIsolado() {
        const fonteWorker = `'use strict';
const descreverValor = ${String(window.SigaFormulas.descreverValor)};
const MAX = ${MAX_TEXTO};
const curto = (x) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === 'string' && v.length > MAX ? v.slice(0, MAX) + '… (cortado)' : v)));
onmessage = (e) => {
  const d = e.data || {};
  let r;
  try { r = curto(descreverValor((0, eval)(String(d.expr)))); }
  catch (x) { r = curto({ ok: false, erro: (x && x.name ? x.name + ': ' : '') + (x && x.message || String(x)) }); }
  postMessage(r);
};`;
        return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: data:; worker-src blob: data:"><script>
const FONTE = ${JSON.stringify(fonteWorker).replace(/</g, '\\u003c')};
let url = null;
try { url = URL.createObjectURL(new Blob([FONTE], { type: 'text/javascript' })); } catch (e) { url = null; }
const responder = (id, resp) => parent.postMessage({ id, resp }, '*');
onmessage = (ev) => {
  if (ev.source !== parent) return;
  const { id, pedido, limite } = ev.data || {};
  let w = null;
  for (const src of [url, 'data:text/javascript,' + encodeURIComponent(FONTE)]) {
    if (!src) continue;
    try { w = new Worker(src); break; } catch (e) { w = null; }
  }
  if (!w) return responder(id, { ok: false, erro: 'o navegador não permitiu criar o executor da fórmula' });
  const t = setTimeout(() => { w.terminate(); responder(id, { ok: false, tempoEsgotado: true, erro: 'tempo esgotado' }); }, limite);
  w.onmessage = (m) => { clearTimeout(t); w.terminate(); responder(id, m.data); };
  w.onerror = (er) => { er.preventDefault(); clearTimeout(t); w.terminate(); responder(id, { ok: false, erro: er.message || 'o executor da fórmula falhou' }); };
  w.postMessage(pedido);
};
parent.postMessage({ pronto: true }, '*');
<\/script>`;
      }
      function aoReceber(ev) {
        if (!frame || ev.source !== frame.contentWindow) return;
        const d = ev.data;
        if (d && d.pronto) { if (pronto) pronto.liberar(); return; }
        const p = d && pendentes.get(d.id);
        if (!p) return;
        pendentes.delete(d.id);
        clearTimeout(p.t);
        const r = d.resp || {};
        // só os campos esperados, com tipo conferido e tamanho limitado
        p.resolve(r.ok !== true
          ? { ok: false, erro: texto(r.erro) || 'o executor da fórmula falhou', tempoEsgotado: !!r.tempoEsgotado }
          : { ok: true, tipo: String(r.tipo).slice(0, 20), texto: texto(r.texto) ?? '', numero: typeof r.numero === 'number' ? r.numero : null });
      }
      function descartar() { if (frame) frame.remove(); frame = null; pronto = null; }
      function preparar() {
        if (pronto) return pronto.promessa;
        if (!ouvindo) { window.addEventListener('message', aoReceber); ouvindo = true; }
        frame = document.createElement('iframe');
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.setAttribute('aria-hidden', 'true');
        frame.setAttribute('tabindex', '-1');
        frame.title = 'executor isolado de fórmulas';
        frame.hidden = true;
        let liberar, falhar;
        const promessa = new Promise((ok, erro) => { liberar = ok; falhar = erro; });
        const t = setTimeout(() => { descartar(); falhar(new Error('o executor da fórmula não iniciou')); }, ESPERA_MS);
        pronto = { promessa, liberar: () => { clearTimeout(t); liberar(); } };
        frame.srcdoc = documentoIsolado();
        document.body.append(frame);
        return promessa;
      }
      async function enviar(expr) {
        await preparar();
        if (!frame) return { ok: false, erro: 'o executor da fórmula foi reiniciado' };
        const id = ++seq;
        return new Promise(resolve => {
          const t = setTimeout(() => { pendentes.delete(id); descartar(); resolve({ ok: false, erro: 'o executor da fórmula não respondeu' }); }, ESPERA_MS);
          pendentes.set(id, { resolve, t });
          frame.contentWindow.postMessage({ id, pedido: { expr }, limite: LIMITE_MS }, '*');
        });
      }
      // um pedido por vez: o descarte por tempo de um não derruba o outro
      let fila = Promise.resolve();
      const avaliar = expr => { const r = fila.then(() => enviar(String(expr))); fila = r.catch(() => {}); return r; };
      return { avaliar };
    })();

    // A última expressão é a fórmula inteira e sempre roda; os passos param se o teste
    // foi substituído/fechado ou se dois seguidos estouraram o tempo (laço sem fim).
    async function fxAvaliarIsolado(exprs, cancelado = () => false) {
      const out = [];
      let esgotados = 0;
      for (let i = 0; i < exprs.length; i++) {
        if (cancelado()) return null;
        if (esgotados >= 2 && i < exprs.length - 1) {
          out.push({ ok: false, erro: 'não executado: as partes anteriores não terminaram no tempo-limite' });
          continue;
        }
        const r = await fxIsolado.avaliar(exprs[i]);
        esgotados = r && r.tempoEsgotado ? esgotados + 1 : 0;
        out.push(r);
      }
      return out;
    }

    // Aplica a fórmula ao campo.
    function fxAplicar() {
      if (!fx) return;
      const c = fx.campo;
      const texto = $('fxTexto').value.trim();
      const def = (TYPE_PROPS[2] || []).find(d => d.k === 'propriedade.formula');
      typePropSet(c, def, texto);
      if (fx.dialeto === 'diffdate') {
        c.propriedade.formato = parseInt($('fxFormato').value, 10) || 0;
        c.propriedade.considerarDataInicio = $('fxConsiderar').checked ? 1 : 0;
      }
      fecharFormulaModal();
      if (selCampo === c) {
        renderTypeProps(c);
        $('pRowHabilitado').style.display = texto ? 'none' : '';
      }
      renderCanvas();
      showToast('applyToast', texto ? 'Fórmula aplicada ao campo. Salve o formulário para persistir.'
        : 'Fórmula removida do campo. Salve o formulário para persistir.');
    }

