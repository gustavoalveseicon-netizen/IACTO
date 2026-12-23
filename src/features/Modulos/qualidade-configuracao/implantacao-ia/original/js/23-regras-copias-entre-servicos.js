// Implantação IA · regras-copias-entre-servicos
// Regras de invisibilidade (com IA) e cópia de campos entre serviços.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── REGRAS DE INVISIBILIDADE ─────────────────────────────────────────────
    // Réplica do form-regra-invisibilidade do ACTO.
    //   origem     → regra/ObterComponentesSelecionaveis (campos que podem disparar)
    //   destinos   → Regra/ObterComponentes (campos que podem ser ocultados)
    //   valores    → Formulario/ObterValorComponete (checkbox: 0/1 fixos)
    //   gravar     → POST Regra/Incluir  (array, formato formatarRegraInvisivel)
    //   excluir    → DELETE Regra/Excluir (array de {codFormularioCampoRegra})
    let invOrigens = [], invDestinosTodos = [], invDestinosDisp = [], invValores = [];
    let invRegras = [], invSelec = new Set(), invRegrasSelec = new Set();
    let invCheckbox = false;   // origem é checkbox (codCampo 4)

    async function abrirInvModal() {
      if (!intCodForm()) {
        alert('Salve o formulário no ACTO antes de configurar invisibilidade.');
        return;
      }
      $('invModal').classList.add('on');
      $('invStatus').textContent = '';
      Object.keys(opcoesCache).forEach(k => delete opcoesCache[k]);  // valores podem ter mudado
      invLimpar();
      invIaSugestoes = [];
      $('invIaLista').style.display = 'none';
      $('invIaAcoes').style.display = 'none';
      if (!aiConfigLoaded) loadAiConfig();   // garante a config antes de sugerir
      $('invRegras').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando...</div>';
      try {
        const cod = intCodForm();
        const [orig, dest] = await Promise.all([
          jsonArr(ACTO + '/api/regra/ObterComponentesSelecionaveis?codFormulario=' + cod),
          jsonArr(ACTO + '/api/Regra/ObterComponentes?codFormulario=' + cod)
        ]);
        invOrigens = orig;
        invDestinosTodos = dest;
        $('invOrigem').innerHTML = '<option value="">Selecione um campo...</option>' +
          invOrigens.map(c => `<option value="${c.codFormularioCampo}">${esc(invRotulo(c))}</option>`).join('');
        await invCarregarRegras();
      } catch (e) {
        $('invRegras').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }

    // Fecha as invisibilidades.
    function fecharInvModal() { $('invModal').classList.remove('on'); }

    // Lê uma lista JSON do ACTO.
    async function jsonArr(url) {
      const r = await fetchRetry(url);
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
      return extrairArray(d);
    }

    const invRotulo = c => (c.legenda ? c.legenda + ' / ' : '') + (c.nome || '') + ' (' + tipoLabel(c.codCampo) + ')';

    // Carrega as regras do formulário.
    async function invCarregarRegras() {
      invRegras = (await jsonArr(ACTO + '/api/Regra/ObterRegrasFormulario?codFormulario=' + intCodForm()))
        .filter(rg => rg.codRegra === 1);
      invRegrasSelec.clear();
      invRenderRegras();
    }

    // Lista as regras.
    function invRenderRegras() {
      if (!invRegras.length) {
        $('invRegras').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhuma regra de invisibilidade.</div>';
        return;
      }
      $('invRegras').innerHTML = invRegras.map(rg => {
        const valor = String(rg.valorDeAcao) === '-1' ? '-- Sem Valor --' : (rg.descAcao || rg.valorDeAcao);
        const id = rg.codFormularioCampoRegra;
        return `
        <label style="display:flex;align-items:center;gap:8px;padding:7px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer">
          <input type="checkbox" class="inv-rg" data-id="${id}" onchange="invToggleRegra(${id}, this.checked)"
            style="accent-color:var(--blue)">
          <div style="flex:1;min-width:0">
            <div><strong>${esc(rg.formularioCampoRegraOrig || '')}</strong> = ${esc(valor)}
              &nbsp;→&nbsp; oculta <strong>${esc(rg.formularioCampoRegraDest || '')}</strong></div>
            <div style="color:var(--t3);font-size:11px">${esc(rg.tipoOrig || '')} → ${esc(rg.tipoDest === 'FILE' ? 'ARQUIVO' : (rg.tipoDest || ''))}</div>
          </div>
        </label>`;
      }).join('');
    }

    // Marca uma regra.
    function invToggleRegra(id, on) { on ? invRegrasSelec.add(id) : invRegrasSelec.delete(id); }

    // Limpa a criação de regra.
    function invLimpar() {
      $('invOrigem').value = '';
      $('invValor').innerHTML = '<option value="">Selecione um valor...</option>';
      $('invMarcarTodos').checked = false;
      invValores = []; invDestinosDisp = []; invSelec.clear(); invCheckbox = false;
      $('invDestinos').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Selecione o campo de origem e o valor.</div>';
    }

    // Origem checkbox tem valores fixos; os demais vêm de ObterValorComponete
    async function invOrigemChange() {
      const cod = parseInt($('invOrigem').value, 10) || 0;
      invSelec.clear();
      $('invMarcarTodos').checked = false;
      if (!cod) { invLimpar(); return; }
      const campo = invOrigens.find(c => c.codFormularioCampo === cod);
      invCheckbox = campo?.codCampo === 4;
      try {
        invValores = invCheckbox
          ? [{ id: 0, descricao: 'Não Selecionado' }, { id: 1, descricao: 'Selecionado' }]
          : await opcoesDoCampo(cod);
      } catch (_) { invValores = []; }
      $('invValor').innerHTML = '<option value="">Selecione um valor...</option>' +
        (invCheckbox ? '' : '<option value="-1">-- Sem Valor --</option>') +
        invValores.map(v => `<option value="${esc(String(v.id))}">${esc(v.descricao ?? v.nome ?? v.id)}</option>`).join('');
      invFiltrarDestinos();
    }

    // Destinos disponíveis: todos menos a própria origem e menos os que JÁ são
    // destino de OUTRA origem — dois campos ocultando o mesmo destino brigam
    // entre si e o resultado vira ordem de execução (mesmo filtro do ACTO).
    function invFiltrarDestinos() {
      const origem = parseInt($('invOrigem').value, 10) || 0;
      invDestinosDisp = invDestinosTodos.filter(c =>
        c.codFormularioCampo !== origem &&
        !invRegras.some(rg => rg.codFormularioCampo !== origem && rg.codFormularioCampoDest === c.codFormularioCampo)
      );
      invRenderDestinos();
    }

    // Ao escolher o valor, pré-marca os destinos que já têm regra para esse par
    function invValorChange() {
      const origem = parseInt($('invOrigem').value, 10) || 0;
      const valor = $('invValor').value;
      invSelec.clear();
      if (origem && valor !== '') {
        invRegras.forEach(rg => {
          if (rg.codFormularioCampo === origem && String(rg.valorDeAcao) === String(valor)) {
            invSelec.add(rg.codFormularioCampoDest);
          }
        });
      }
      invRenderDestinos();
    }

    // Lista campos destino da regra.
    function invRenderDestinos() {
      if (!$('invOrigem').value) {
        $('invDestinos').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Selecione o campo de origem e o valor.</div>';
        return;
      }
      if (!invDestinosDisp.length) {
        $('invDestinos').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum campo disponível como destino.</div>';
        return;
      }
      $('invDestinos').innerHTML = invDestinosDisp.map(c => `
        <label style="display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer">
          <input type="checkbox" class="inv-dest" data-cod="${c.codFormularioCampo}"
            ${invSelec.has(c.codFormularioCampo) ? 'checked' : ''}
            onchange="invToggleDest(${c.codFormularioCampo}, this.checked)" style="accent-color:var(--blue)">
          <span>${esc(invRotulo(c))}</span>
        </label>`).join('');
      $('invMarcarTodos').checked = invDestinosDisp.length > 0 && invDestinosDisp.every(c => invSelec.has(c.codFormularioCampo));
    }

    // Marca um destino.
    function invToggleDest(cod, on) { on ? invSelec.add(cod) : invSelec.delete(cod); }

    // Marca todos os destinos.
    function invToggleTodos() {
      const on = $('invMarcarTodos').checked;
      invSelec.clear();
      if (on) invDestinosDisp.forEach(c => invSelec.add(c.codFormularioCampo));
      invRenderDestinos();
    }

    // Envia TODOS os destinos disponíveis com selecionado=true/false — é assim
    // que o ACTO grava: desmarcar um campo remove a regra dele para esse par.
    async function invIncluirRegra() {
      const origem = parseInt($('invOrigem').value, 10) || 0;
      const valor = $('invValor').value;
      if (!origem) { $('invStatus').textContent = 'Selecione o campo de origem.'; return; }
      if (valor === '') { $('invStatus').textContent = 'Selecione o valor.'; return; }
      if (!invDestinosDisp.length) { $('invStatus').textContent = 'Não há campos de destino disponíveis.'; return; }

      const opc = invValores.find(v => String(v.id) === String(valor));
      const descricao = String(valor) === '-1' ? '' : (opc ? String(opc.descricao ?? opc.nome ?? '') : '');
      const payload = invDestinosDisp.map(c => ({
        codFormularioCampo: origem,
        codFormularioCampoDest: c.codFormularioCampo,
        codRegra: '1',
        selecionado: invSelec.has(c.codFormularioCampo),
        sequencia: 0,
        valorDeAcao: String(valor),
        descAcao: descricao
      }));

      try {
        showOv('Salvando regras...');
        const r = await fetchRetry(ACTO + '/api/Regra/Incluir', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        await invCarregarRegras();
        invFiltrarDestinos();
        hideOv();
        $('invStatus').textContent = invSelec.size + ' campo(s) marcado(s) como invisível para esse valor.';
      } catch (e) {
        hideOv();
        $('invStatus').textContent = 'Erro ao salvar: ' + e.message;
      }
    }

    // Exclui as regras marcadas.
    async function invExcluirSelecionadas() {
      if (!invRegrasSelec.size) { $('invStatus').textContent = 'Selecione ao menos uma regra na lista.'; return; }
      if (!confirm('Excluir ' + invRegrasSelec.size + ' regra(s) de invisibilidade?')) return;
      const body = [...invRegrasSelec].map(id => ({ codFormularioCampoRegra: id }));
      try {
        showOv('Excluindo regras...');
        const r = await fetchRetry(ACTO + '/api/Regra/Excluir', {
          method: 'DELETE', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        await invCarregarRegras();
        invFiltrarDestinos();
        hideOv();
        $('invStatus').textContent = body.length + ' regra(s) excluída(s).';
      } catch (e) {
        hideOv();
        $('invStatus').textContent = 'Erro ao excluir: ' + e.message;
      }
    }

    // ── SUGESTÃO DE INVISIBILIDADES VIA IA ───────────────────────────────────
    // Envia à IA os campos do formulário (nomes, legendas, tipos) e as opções
    // dos campos que podem disparar regra (combos/radios/checkboxes). A IA
    // devolve sugestões que são VALIDADAS contra os campos e opções reais antes
    // de aparecerem — sugestão com campo ou opção inexistente é descartada com
    // aviso. Nada é gravado sem o usuário marcar e confirmar.
    const PROMPT_INV_SUGESTOES = `Você configura formulários de serviços públicos (prefeituras) no sistema ACTO.
Uma REGRA DE INVISIBILIDADE oculta campos do formulário enquanto um campo de
origem (combo, radio ou checkbox) tiver um determinado valor.

Receberá os campos do formulário; os que podem ser ORIGEM vêm com a lista de
opções. Sugira regras que melhorem o preenchimento: esconder campos que só
fazem sentido para uma resposta específica (ex.: "Possui deficiência? = Não"
oculta os campos de detalhe da deficiência; "Tipo de documento = CPF" oculta
os campos de RG e passaporte; "Recebe benefício? = Não" oculta os campos do
benefício).

Regras da resposta (JSON, somente o array):
[{ "origem": "<nome exato do campo de origem>",
   "opcao": "<descrição exata da opção que dispara>",
   "destinos": ["<nome exato de cada campo a ocultar>"],
   "motivo": "<uma frase curta em português explicando>" }]

- Use SOMENTE nomes de campos e descrições de opções que constam nos dados.
- Não sugira regra que já exista (a lista de regras atuais vai nos dados).
- Um destino não pode ser a própria origem.
- Sugira só o que tiver lógica clara de preenchimento condicional; se nada
  fizer sentido, devolva [].`;

    let invIaSugestoes = [];   // sugestões validadas: { origemCod, origemNome, valorId, valorDesc, destinos:[{cod,nome}], motivo }
    let invIaRodando = false;  // guarda de reentrada — não confia só no disabled do botão
    // Teto só da lista de OPÇÕES dentro de um mesmo campo (não do número de
    // campos, esse é integral). Sem isso, um combo de Município (5.500+
    // opções do IBGE) ou CBO (2.500+) sozinho estoura o prompt — e regra de
    // invisibilidade quase nunca depende de opção rara no fim dessas listas.
    const OPCOES_POR_CAMPO_MAX = 50;

    // IA sugere regras de invisibilidade.
    async function invSugerirIA() {
      if (invIaRodando) return;
      if (!aiConfig.configurada) {
        $('invStatus').textContent = 'Configure a chave de IA no Painel Administrativo do ACTO AI antes de usar as sugestões.';
        return;
      }
      invIaRodando = true;
      const btn = $('invIaBtn');
      btn.disabled = true;
      const txtOriginal = btn.textContent;
      btn.textContent = 'Analisando campos…';
      $('invStatus').textContent = '';
      invIaSugestoes = [];
      $('invIaLista').style.display = 'none';
      $('invIaAcoes').style.display = 'none';

      try {
        // Opções de cada campo que pode ser origem (checkbox tem 0/1 fixos).
        // As chamadas passam pelo cache opcoesDoCampo — a validação adiante
        // reusa o mesmo cache e não repaga. Sequencial e com respiro: o ACTO
        // degrada sob rajada (lição "acto-lento") — mas SEM teto de quantos
        // CAMPOS entram na análise: ela tem que ser integral, só o ritmo das
        // chamadas ao ACTO fica mais lento em formulário grande, nunca
        // incompleto. O que continua limitado é a lista de OPÇÕES *dentro* de
        // um mesmo campo (ver OPCOES_POR_CAMPO_MAX abaixo) — problema diferente:
        // um combo de Município (5.500+ opções do IBGE) ou de CBO (2.500+)
        // sozinho já estoura o prompt, e regra de invisibilidade quase nunca
        // depende de uma opção rara no fim de uma lista desse tamanho.
        const origens = [];
        for (const [i, c] of invOrigens.entries()) {
          $('invStatus').textContent = 'Lendo opções dos campos de origem… (' + (i + 1) + '/' + invOrigens.length + ')';
          const jaEmCache = c.codCampo === 4 || !!opcoesCache[c.codFormularioCampo];
          const opcoes = c.codCampo === 4
            ? [{ id: 0, descricao: 'Não Selecionado' }, { id: 1, descricao: 'Selecionado' }]
            : await opcoesDoCampo(c.codFormularioCampo);
          if (!jaEmCache) await pausa(120);   // respiro só quando houve GET de verdade
          if (opcoes.length) origens.push({
            nome: c.nome || '', legenda: c.legenda || '', tipo: tipoLabel(c.codCampo),
            opcoes: opcoes.map(o => String(o.descricao ?? o.nome ?? o.id)).slice(0, OPCOES_POR_CAMPO_MAX),
            opcoesTotal: opcoes.length,
          });
        }
        if (!origens.length) {
          $('invStatus').textContent = 'Nenhum campo do formulário pode disparar regra (é preciso ter combo, radio ou checkbox com opções).';
          return;
        }
        const insumo = {
          camposOrigemPossiveis: origens,
          camposQuePodemSerOcultados: invDestinosTodos.map(c => ({
            nome: c.nome || '', legenda: c.legenda || '', tipo: tipoLabel(c.codCampo),
          })),
          regrasJaExistentes: invRegras.map(rg => ({
            origem: rg.formularioCampoRegraOrig || '', opcao: rg.descAcao || String(rg.valorDeAcao),
            destino: rg.formularioCampoRegraDest || '',
          })),
        };

        // Aviso (não bloqueia, não trunca): formulário grande gera prompt maior,
        // então demora e consome mais tokens — o usuário decide se espera.
        const totalOpcoes = origens.reduce((n, o) => n + o.opcoes.length, 0);
        btn.textContent = origens.length > 40 || totalOpcoes > 2000
          ? 'Consultando a IA (formulário grande, pode demorar mais)…'
          : 'Consultando a IA…';
        const resposta = await chamarIA(PROMPT_INV_SUGESTOES + '\n\nDADOS DO FORMULÁRIO:\n' + JSON.stringify(insumo));
        let brutas;
        try {
          const s = String(resposta || '').replace(/```(?:json)?/gi, '').trim();
          const i = s.indexOf('['), f = s.lastIndexOf(']');
          brutas = JSON.parse(s.slice(i, f + 1));
        } catch { throw new Error('A IA respondeu, mas sem JSON legível. Tente de novo.'); }
        if (!Array.isArray(brutas)) brutas = [];

        // Valida cada sugestão contra os campos e opções REAIS — a IA pode
        // inventar nome de campo ou opção, e sugestão inválida não pode nem
        // aparecer marcável.
        const nk = s => String(s || '').trim().toUpperCase();
        const origemPorNome = {}; invOrigens.forEach(c => { origemPorNome[nk(c.nome)] = c; });
        const destinoPorNome = {}; invDestinosTodos.forEach(c => { destinoPorNome[nk(c.nome)] = c; });
        const descartadas = [];

        for (const s of brutas) {
          const origem = origemPorNome[nk(s.origem)];
          if (!origem) { descartadas.push('origem "' + (s.origem || '?') + '" não existe'); continue; }
          const opcoes = origem.codCampo === 4
            ? [{ id: 0, descricao: 'Não Selecionado' }, { id: 1, descricao: 'Selecionado' }]
            : await opcoesDoCampo(origem.codFormularioCampo);
          const opcao = opcoes.find(o => nk(o.descricao ?? o.nome ?? o.id) === nk(s.opcao));
          if (!opcao) { descartadas.push('opção "' + (s.opcao || '?') + '" não existe em ' + origem.nome); continue; }
          const destinos = (Array.isArray(s.destinos) ? s.destinos : [])
            .map(n => destinoPorNome[nk(n)])
            .filter(c => c && c.codFormularioCampo !== origem.codFormularioCampo)
            // regra já existente para o trio origem+valor+destino não entra
            .filter(c => !invRegras.some(rg => rg.codFormularioCampo === origem.codFormularioCampo
              && String(rg.valorDeAcao) === String(opcao.id)
              && rg.codFormularioCampoDest === c.codFormularioCampo));
          if (!destinos.length) { descartadas.push('sugestão para ' + origem.nome + ' sem destino válido'); continue; }
          invIaSugestoes.push({
            origemCod: origem.codFormularioCampo, origemNome: origem.nome,
            valorId: String(opcao.id), valorDesc: String(opcao.descricao ?? opcao.nome ?? opcao.id),
            destinos: destinos.map(c => ({ cod: c.codFormularioCampo, nome: c.nome || '' })),
            motivo: String(s.motivo || '').slice(0, 200),
          });
        }

        invIaRender(descartadas);
      } catch (e) {
        $('invStatus').textContent = 'Erro na sugestão: ' + e.message;
      } finally {
        invIaRodando = false;
        btn.disabled = false;
        btn.textContent = txtOriginal;
      }
    }

    // Desenha as sugestões.
    function invIaRender(descartadas) {
      const el = $('invIaLista');
      if (!invIaSugestoes.length) {
        el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">A IA não encontrou nenhuma regra nova que faça sentido para este formulário.'
          + (descartadas && descartadas.length ? '<br>Descartadas por validação: ' + esc(descartadas.join('; ')) : '') + '</div>';
        el.style.display = '';
        $('invIaAcoes').style.display = 'none';
        return;
      }
      el.innerHTML = invIaSugestoes.map((s, i) => `
        <label style="display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer">
          <input type="checkbox" class="inv-ia-chk" data-i="${i}" checked style="accent-color:var(--blue);margin-top:2px">
          <div style="flex:1;min-width:0">
            <div><strong>${esc(s.origemNome)}</strong> = ${esc(s.valorDesc)} &nbsp;→&nbsp; oculta
              <strong>${esc(s.destinos.map(d => d.nome).join(', '))}</strong></div>
            ${s.motivo ? `<div style="color:var(--t3);font-size:11px">${esc(s.motivo)}</div>` : ''}
          </div>
        </label>`).join('')
        + (descartadas && descartadas.length
          ? `<div style="padding:8px 10px;font-size:11px;color:var(--warn,#b26b00)">Descartadas por validação: ${esc(descartadas.join('; '))}</div>`
          : '');
      el.style.display = '';
      $('invIaAcoes').style.display = 'flex';
      $('invStatus').innerHTML = invIaSugestoes.length + ' sugestão(ões) validada(s). Revise, desmarque o que não quiser e grave.' + iaCustoHtml();
    }

    // Grava as sugestões marcadas.
    async function invIaAplicar() {
      const sel = [...document.querySelectorAll('#invIaLista .inv-ia-chk')]
        .filter(c => c.checked)
        .map(c => invIaSugestoes[parseInt(c.dataset.i, 10)]);
      if (!sel.length) { $('invStatus').textContent = 'Marque ao menos uma sugestão para gravar.'; return; }

      // Mesmo payload do invIncluirRegra — só os destinos sugeridos, com
      // selecionado:true (não mexe nas regras que já existem para outros pares).
      const payload = [];
      for (const s of sel) {
        for (const d of s.destinos) {
          payload.push({
            codFormularioCampo: s.origemCod,
            codFormularioCampoDest: d.cod,
            codRegra: '1',
            selecionado: true,
            sequencia: 0,
            valorDeAcao: s.valorId,
            descAcao: String(s.valorId) === '-1' ? '' : s.valorDesc,
          });
        }
      }

      $('invIaAplicarBtn').disabled = true;
      try {
        showOv('Gravando regras sugeridas...');
        const r = await fetchRetry(ACTO + '/api/Regra/Incluir', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        await invCarregarRegras();
        invFiltrarDestinos();
        hideOv();
        invIaSugestoes = [];
        $('invIaLista').style.display = 'none';
        $('invIaAcoes').style.display = 'none';
        $('invStatus').textContent = payload.length + ' regra(s) de invisibilidade gravada(s) a partir das sugestões.';
      } catch (e) {
        hideOv();
        $('invStatus').textContent = 'Erro ao gravar: ' + e.message;
      } finally {
        $('invIaAplicarBtn').disabled = false;
      }
    }

    // fetch com retry para instabilidade momentânea (502/503/504) — a
    // automação dispara muitas chamadas em sequência e o ACTO pode recusar.
    // Timeout de 30s por tentativa: endpoints do ACTO chegam a 20s legítimos
    // (Dossiê 30/07/2026); acima de 30s a chamada tende ao teto de 230s do
    // Azure e esperar só congela a UI sem chance de resposta útil.
    const pausa = ms => new Promise(res => setTimeout(res, ms));
    // fetch com novas tentativas e tempo limite.
    async function fetchRetry(url, opts, tentativas = 3, timeoutMs = 30000) {
      let ultima;
      for (let t = 1; t <= tentativas; t++) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
          const r = await fetch(url, { ...(opts || {}), signal: ctrl.signal });
          if (![502, 503, 504].includes(r.status)) {
            // `clone()` ANTES de qualquer leitura: quem chamou ainda vai
            // consumir o corpo, e um stream só pode ser lido uma vez.
            try {
              r.clone().text()
                .then(txt => copRegistrarChamada(url, opts, r.status, txt))
                .catch(() => { /* corpo binário ou já fechado: sem contexto, tudo bem */ });
            } catch (_) { /* idem */ }
            return r;
          }
          ultima = new Error('HTTP ' + r.status);
        } catch (e) {
          ultima = e.name === 'AbortError'
            ? new Error('O ACTO não respondeu em ' + (timeoutMs / 1000) + 's.')
            : e;
        } finally { clearTimeout(timer); }
        if (t < tentativas) await pausa(700 * t);
      }
      throw ultima;
    }

    // Grava uma cópia de campo.
    async function postCopiaCampo(obj) {
      const r = await fetchRetry(ACTO + '/api/Fluxo/InserirCopiaCampo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(obj)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
    }

    // insere VÁRIAS cópias de campo em uma só chamada (Fluxo/InserirCopiasCampos)
    // — evita centenas de requisições individuais ao ACTO
    async function postCopiasCampos(lista) {
      if (!lista.length) return;
      const r = await fetchRetry(ACTO + '/api/Fluxo/InserirCopiasCampos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(lista)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
    }

    // Inclui a cópia escolhida.
    async function incluirCopiaCampo() {
      const eF = ccEstruturaFonte[parseInt($('ccEtapaFonte').value, 10)];
      const eD = ccEstruturaDestino[parseInt($('ccEtapaDestino').value, 10)];
      const cF = ccCamposFonte[parseInt($('ccCampoFonte').value, 10)];
      const cD = ccCamposDestino[parseInt($('ccCampoDestino').value, 10)];
      if (!eF || !eD || !cF || !cD) { alert('Selecione fluxo, etapa e campo de fonte e destino.'); return; }
      const obj = montarObjCopia(eF, cF, eD, cD, ccInfoFonte, ccInfoDestino);
      if (copiaJaExiste(obj)) { alert('Este campo já foi copiado!'); return; }
      try {
        await postCopiaCampo(obj);
        $('ccStatus').textContent = '✓ Cópia criada.';
        await carregarCopiasExistentes(ccFluxoInfo.codFluxo);
      } catch (e) { alert('Erro ao criar cópia: ' + e.message); }
    }

    // AUTOMAÇÃO em duas fases: 1) analisa os pares por nome e LISTA na tela
    // com checkboxes; 2) cria apenas as cópias que o usuário deixou marcadas.
    async function analisarParesCopia() {
      const eF = ccEstruturaFonte[parseInt($('ccEtapaFonte').value, 10)];
      const eD = ccEstruturaDestino[parseInt($('ccEtapaDestino').value, 10)];
      if (!eF || !eD) { alert('Selecione a etapa fonte e a etapa destino.'); return; }
      if (eF.codEtapa === eD.codEtapa && eF.codFormulario === eD.codFormulario) { alert('Fonte e destino são a mesma etapa/formulário.'); return; }
      $('ccStatus').textContent = 'Analisando campos...';
      $('ccPropostasWrap').style.display = 'none';
      ccPropostas = [];
      try {
        const rF = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + eF.codFormulario);
        const fontes = rF.ok ? extrairArray(await rF.json()) : [];
        // cache dos destinos compatíveis por tipo de campo (menos chamadas)
        const destinosPorTipo = {};
        for (const cF of fontes) {
          const tipoKey = String(cF.codCampo || 0);
          if (!destinosPorTipo[tipoKey]) {
            const rD = await fetchRetry(ACTO + '/api/Formulario/ObterCamposFormularioDestino?codFormulario=' + eD.codFormulario +
              '&codCampo=' + tipoKey + '&codEtapa=' + eD.codEtapa);
            destinosPorTipo[tipoKey] = rD.ok ? extrairArray(await rD.json()) : [];
            await pausa(150);
          }
          const cD = destinosPorTipo[tipoKey].find(x => String(x.nome || '').toUpperCase() === String(cF.nome || '').toUpperCase());
          if (!cD) continue;
          const obj = montarObjCopia(eF, cF, eD, cD, ccInfoFonte, ccInfoDestino);
          ccPropostas.push({ obj, existente: copiaJaExiste(obj), checked: !copiaJaExiste(obj) });
        }
        if (!ccPropostas.length) {
          $('ccStatus').textContent = 'Nenhum par de campos com o mesmo nome/tipo entre as etapas selecionadas.';
          return;
        }
        renderPropostas();
        $('ccMarcarTodos').checked = true;
        $('ccPropostasWrap').style.display = '';
        $('ccStatus').textContent = ccPropostas.length + ' par(es) encontrados — desmarque o que não deve ser copiado.';
      } catch (e) {
        $('ccStatus').textContent = 'Erro na análise: ' + e.message;
      }
    }

    // Lista cópias sugeridas.
    function renderPropostas() {
      $('ccPropostas').innerHTML = ccPropostas.map((p, i) => `
        <label style="display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:${p.existente ? 'default' : 'pointer'};opacity:${p.existente ? '.55' : '1'}">
          <input type="checkbox" ${p.checked ? 'checked' : ''} ${p.existente ? 'disabled' : ''}
            onchange="ccPropostas[${i}].checked = this.checked" style="accent-color:var(--blue)">
          <span style="flex:1"><b>${esc(p.obj.nomeFonte)}</b> → <b>${esc(p.obj.nomeDestino)}</b></span>
          ${p.existente ? '<span style="color:var(--t3)">já existe</span>' : ''}
        </label>`).join('');
    }

    // Marca todas as sugestões.
    function ccToggleTodos() {
      const marcar = $('ccMarcarTodos').checked;
      ccPropostas.forEach(p => { if (!p.existente) p.checked = marcar; });
      renderPropostas();
    }

    // Grava as cópias marcadas.
    async function criarCopiasSelecionadas() {
      const selecionadas = ccPropostas.filter(p => p.checked && !p.existente);
      if (!selecionadas.length) { alert('Nenhum par marcado para copiar.'); return; }
      let criadas = 0;
      const falhas = [];
      try {
        for (const p of selecionadas) {
          $('ccStatus').textContent = 'Criando cópia de "' + (p.obj.nomeFonte || '?') + '"... (' + (criadas + 1) + '/' + selecionadas.length + ')';
          try {
            await postCopiaCampo(p.obj);
            ccCopias.push(p.obj);
            p.existente = true;
            criadas++;
          } catch (e) { falhas.push(p.obj.nomeFonte + ' (' + e.message + ')'); }
          await pausa(200);
        }
        $('ccStatus').textContent = '✓ ' + criadas + ' cópia(s) criada(s)' +
          (falhas.length ? ' — falhas: ' + falhas.slice(0, 5).join('; ') + (falhas.length > 5 ? '…' : '') : '.');
        renderPropostas();
        await carregarCopiasExistentes(ccFluxoInfo.codFluxo);
      } catch (e) {
        $('ccStatus').textContent = 'Erro: ' + e.message;
      }
    }

    // ── COPIAR CAMPOS ENTRE SERVIÇOS (modal grande, standalone) ─────────────
    // Reaproveita as chamadas já testadas da tela de Cópias de Campo do ACTO
    // (carregarInfoFluxo / carregarEstruturaCopia / montarObjCopia /
    //  postCopiasCampos / ObterCopiaCampo / ExcluirCopiaCampo). A diferença é a
    // UX: seleção livre de serviço origem/destino, listas lado a lado, sugestão
    // por nome e um bloco à parte com as cópias que JÁ existem no destino.
    let cpsInfoFonte = null, cpsInfoDestino = null;
    let cpsEstruturaFonte = [], cpsEstruturaDestino = [];
    let cpsCamposFonte = [], cpsCamposDestino = [];
    let cpsSelFonte = -1, cpsSelDestino = -1;
    let cpsFila = [];          // [{obj, fonteNome, destNome, tipoOk, checked}]
    let cpsExistentes = [];    // cópias já configuradas no fluxo de destino

    function cpsFiltrarFluxo(lado) {
      const termo = norm($(lado === 'fonte' ? 'cpsBuscaFonte' : 'cpsBuscaDestino').value || '');
      const sel = $(lado === 'fonte' ? 'cpsFluxoFonte' : 'cpsFluxoDestino');
      const atual = sel.value;
      const lista = (allFluxos || []).filter(f => {
        if (!termo) return true;
        const cod = String(f.codFluxo || f.codigo || '');
        return norm(f.nome || '').includes(termo) || cod.includes(termo);
      });
      sel.innerHTML = lista.map(f => {
        const cod = f.codFluxo || f.codigo;
        return `<option value="${esc(String(cod))}"${String(cod) === String(atual) ? ' selected' : ''}>${esc(f.nome || ('Fluxo ' + cod))}</option>`;
      }).join('') || '<option value="" disabled>Nenhum serviço encontrado</option>';
    }

    // Abre a cópia de campos entre serviços.
    async function abrirCopiaServicos() {
      if (!allFluxos || !allFluxos.length) { alert('Aguarde os fluxos carregarem (ou faça login).'); return; }
      $('cpsModal').classList.add('on');
      ['cpsBuscaFonte', 'cpsBuscaDestino', 'cpsFonteFiltro', 'cpsDestinoFiltro'].forEach(id => { const e = $(id); if (e) e.value = ''; });
      cpsInfoFonte = cpsInfoDestino = null;
      cpsEstruturaFonte = []; cpsEstruturaDestino = [];
      cpsCamposFonte = []; cpsCamposDestino = [];
      cpsSelFonte = -1; cpsSelDestino = -1;
      cpsFila = []; cpsExistentes = [];
      cpsFiltrarFluxo('fonte'); cpsFiltrarFluxo('destino');
      $('cpsFluxoFonte').value = ''; $('cpsFluxoDestino').value = '';
      $('cpsEtapaFonte').innerHTML = '<option value="">Selecione o serviço...</option>';
      $('cpsEtapaDestino').innerHTML = '<option value="">Selecione o serviço...</option>';
      cpsRenderFonte(); cpsRenderDestino(); cpsRenderFila(); cpsRenderExistentes();
      $('cpsStatus').textContent = '';
    }
    // Fecha a cópia entre serviços.
    function fecharCopiaServicos() { $('cpsModal').classList.remove('on'); }

    // Carrega as etapas do fluxo.
    async function cpsFluxoChange(lado) {
      const sel = $(lado === 'fonte' ? 'cpsFluxoFonte' : 'cpsFluxoDestino');
      const etapaSel = $(lado === 'fonte' ? 'cpsEtapaFonte' : 'cpsEtapaDestino');
      const fluxoId = parseInt(sel.value, 10);
      if (!fluxoId) return;
      etapaSel.innerHTML = '<option value="">Carregando...</option>';
      try {
        const info = await carregarInfoFluxo(fluxoId);
        const estrutura = await carregarEstruturaCopia(fluxoId);
        if (lado === 'fonte') {
          cpsInfoFonte = info; cpsEstruturaFonte = estrutura;
          cpsCamposFonte = []; cpsSelFonte = -1; cpsRenderFonte();
          await cpsCarregarExistentes();
        } else {
          cpsInfoDestino = info; cpsEstruturaDestino = estrutura;
          cpsCamposDestino = []; cpsSelDestino = -1; cpsRenderDestino();
          await cpsCarregarExistentes();
        }
        etapaSel.innerHTML = '<option value="">Selecione a etapa...</option>' + estrutura.map((e, i) =>
          `<option value="${i}">${esc(e.nomeEtapa)} — ${esc(e.nomeFormulario || ('form ' + e.codFormulario))}</option>`).join('');
      } catch (e) {
        etapaSel.innerHTML = '<option value="">Erro: ' + esc(e.message) + '</option>';
      }
    }

    // Carrega os campos da etapa.
    async function cpsEtapaChange(lado) {
      const idx = parseInt($(lado === 'fonte' ? 'cpsEtapaFonte' : 'cpsEtapaDestino').value, 10);
      const estrutura = lado === 'fonte' ? cpsEstruturaFonte : cpsEstruturaDestino;
      const e = estrutura[idx];
      const alvo = lado === 'fonte' ? 'cpsListaFonte' : 'cpsListaDestino';
      if (!e) {
        if (lado === 'fonte') { cpsCamposFonte = []; cpsSelFonte = -1; cpsRenderFonte(); }
        else { cpsCamposDestino = []; cpsSelDestino = -1; cpsRenderDestino(); cpsRenderExistentes(); }
        return;
      }
      $(alvo).innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando campos...</div>';
      try {
        const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + e.codFormulario);
        const arr = (r.ok ? extrairArray(await r.json()) : []).filter(c => c.nome);
        if (lado === 'fonte') { cpsCamposFonte = arr; cpsSelFonte = -1; cpsRenderFonte(); }
        else { cpsCamposDestino = arr; cpsSelDestino = -1; cpsRenderDestino(); cpsRenderExistentes(); }
      } catch (err) {
        $(alvo).innerHTML = '<div style="padding:10px;font-size:12px;color:#c0392b">Erro: ' + esc(err.message) + '</div>';
      }
    }

    // HTML de um campo na lista.
    function cpsItemHtml(c, i, lado) {
      const on = (lado === 'fonte' ? cpsSelFonte : cpsSelDestino) === i;
      return `<div onclick="cpsSelecionar('${lado}',${i})"
        style="display:flex;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer;${on ? 'background:var(--blue-l)' : ''}">
        <span style="flex:1;${on ? 'font-weight:600;color:var(--blue)' : ''}">${esc(c.nome || c.legenda || '?')}</span>
        <span style="font-size:10px;color:var(--t3)">${esc(tipoLabel(c.codCampo))}</span>
      </div>`;
    }

    // Desenha os campos de um lado.
    function cpsRenderLista(lado) {
      const isFonte = lado === 'fonte';
      const el = $(isFonte ? 'cpsListaFonte' : 'cpsListaDestino');
      if (!el) return;
      const campos2 = isFonte ? cpsCamposFonte : cpsCamposDestino;
      const termo = norm($(isFonte ? 'cpsFonteFiltro' : 'cpsDestinoFiltro').value || '');
      $(isFonte ? 'cpsFonteCount' : 'cpsDestinoCount').textContent = campos2.length ? (campos2.length + ' campo(s)') : '';
      if (!campos2.length) {
        el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Selecione serviço e etapa.</div>';
        return;
      }
      const linhas = campos2.map((c, i) => ({ c, i }))
        .filter(({ c }) => !termo || norm(c.nome || '').includes(termo) || norm(c.legenda || '').includes(termo));
      el.innerHTML = linhas.length
        ? linhas.map(({ c, i }) => cpsItemHtml(c, i, lado)).join('')
        : '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum campo com esse filtro.</div>';
    }
    // Desenha os campos de origem.
    function cpsRenderFonte() { cpsRenderLista('fonte'); }
    // Desenha os campos de destino.
    function cpsRenderDestino() { cpsRenderLista('destino'); }

    // Seleciona um campo.
    function cpsSelecionar(lado, i) {
      if (lado === 'fonte') {
        cpsSelFonte = i;
        // auto-casa o destino pelo mesmo nome (agiliza o pareamento manual)
        const nome = String(cpsCamposFonte[i]?.nome || '').toUpperCase();
        const j = cpsCamposDestino.findIndex(c => String(c.nome || '').toUpperCase() === nome);
        if (j >= 0) cpsSelDestino = j;
      } else {
        cpsSelDestino = i;
      }
      cpsRenderFonte(); cpsRenderDestino();
    }

    // Diz se a cópia já existe.
    function cpsJaExiste(obj) {
      return cpsExistentes.some(s =>
        String(s.codEtapa) === String(obj.codEtapa) &&
        String(s.codEtapaFonte) === String(obj.codEtapaFonte) &&
        String(s.codFormularioCampoDestino) === String(obj.codFormularioCampoDestino) &&
        String(s.codFormularioCampoFonte) === String(obj.codFormularioCampoFonte));
    }
    // Diz se já está na fila.
    function cpsNaFila(obj) {
      return cpsFila.some(p =>
        String(p.obj.codEtapa) === String(obj.codEtapa) &&
        String(p.obj.codEtapaFonte) === String(obj.codEtapaFonte) &&
        String(p.obj.codFormularioCampoDestino) === String(obj.codFormularioCampoDestino) &&
        String(p.obj.codFormularioCampoFonte) === String(obj.codFormularioCampoFonte));
    }

    // Coloca uma cópia na fila.
    function cpsEnfileirar(eF, cF, eD, cD, avisar) {
      const obj = montarObjCopia(eF, cF, eD, cD, cpsInfoFonte, cpsInfoDestino);
      if (cpsJaExiste(obj)) { if (avisar) alert('Essa cópia já existe no destino.'); return false; }
      if (cpsNaFila(obj)) { if (avisar) alert('Esse par já está na fila.'); return false; }
      const tipoOk = String(cF.codCampo || 0) === String(cD.codCampo || 0);
      if (avisar && !tipoOk && !confirm('Os tipos são diferentes (' + tipoLabel(cF.codCampo) + ' → ' + tipoLabel(cD.codCampo) + '). Adicionar mesmo assim?')) return false;
      cpsFila.push({ obj, fonteNome: cF.nome, destNome: cD.nome, tipoOk, checked: true });
      return true;
    }

    // Enfileira o par escolhido.
    function cpsAddPar() {
      const eF = cpsEstruturaFonte[parseInt($('cpsEtapaFonte').value, 10)];
      const eD = cpsEstruturaDestino[parseInt($('cpsEtapaDestino').value, 10)];
      if (!eF || !eD) { alert('Selecione as etapas de origem e destino.'); return; }
      if (cpsSelFonte < 0 || cpsSelDestino < 0) { alert('Selecione um campo na origem e um no destino.'); return; }
      if (cpsEnfileirar(eF, cpsCamposFonte[cpsSelFonte], eD, cpsCamposDestino[cpsSelDestino], true)) {
        cpsRenderFila();
        $('cpsStatus').textContent = 'Par adicionado à fila.';
      }
    }

    // Sugere cópias pelos nomes.
    function cpsSugerir() {
      const eF = cpsEstruturaFonte[parseInt($('cpsEtapaFonte').value, 10)];
      const eD = cpsEstruturaDestino[parseInt($('cpsEtapaDestino').value, 10)];
      if (!eF || !eD) { alert('Selecione as etapas de origem e destino.'); return; }
      if (!cpsCamposFonte.length || !cpsCamposDestino.length) { alert('Carregue os campos das duas etapas.'); return; }
      const destPorNome = {};
      cpsCamposDestino.forEach(c => { destPorNome[String(c.nome || '').toUpperCase()] = c; });
      let add = 0, jaEx = 0;
      cpsCamposFonte.forEach(cF => {
        const cD = destPorNome[String(cF.nome || '').toUpperCase()];
        if (!cD) return;
        if (String(cF.codCampo || 0) !== String(cD.codCampo || 0)) return; // só mesmo nome E tipo
        const obj = montarObjCopia(eF, cF, eD, cD, cpsInfoFonte, cpsInfoDestino);
        if (cpsJaExiste(obj)) { jaEx++; return; }
        if (cpsNaFila(obj)) return;
        cpsFila.push({ obj, fonteNome: cF.nome, destNome: cD.nome, tipoOk: true, checked: true });
        add++;
      });
      cpsRenderFila();
      $('cpsStatus').textContent = add + ' sugestão(ões) por nome adicionada(s) à fila' +
        (jaEx ? (' · ' + jaEx + ' já existiam no destino') : '') + '.';
    }

    // Desenha a fila.
    function cpsRenderFila() {
      const el = $('cpsFila');
      $('cpsFilaCount').textContent = cpsFila.length ? (cpsFila.length + ' par(es)') : '';
      if (!cpsFila.length) {
        el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhuma cópia na fila. Selecione um campo de cada lado e clique ➔, ou use ✨ para sugerir pelos nomes.</div>';
        return;
      }
      el.innerHTML = cpsFila.map((p, i) => `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--bd);font-size:12px">
          <input type="checkbox" ${p.checked ? 'checked' : ''} onchange="cpsFila[${i}].checked=this.checked" style="accent-color:var(--blue)">
          <span style="flex:1"><b>${esc(p.fonteNome)}</b> → <b>${esc(p.destNome)}</b>${p.tipoOk ? '' : ' <span style="color:#c47f17">(tipos diferentes)</span>'}</span>
          <button type="button" class="cols-move-btn" title="Remover da fila" onclick="cpsRemover(${i})">✕</button>
        </div>`).join('');
    }
    // Remove item da fila.
    function cpsRemover(i) { cpsFila.splice(i, 1); cpsRenderFila(); }
    // Esvazia a fila.
    function cpsLimparFila() { cpsFila = []; cpsRenderFila(); $('cpsStatus').textContent = ''; }

    // Grava as cópias da fila.
    async function cpsCriar() {
      const sel = cpsFila.filter(p => p.checked);
      if (!sel.length) { alert('Marque ao menos uma cópia na fila.'); return; }
      $('cpsStatus').textContent = 'Criando ' + sel.length + ' cópia(s)...';
      const criadas = new Set();
      const falhas = [];
      try {
        // tenta em lote (uma requisição só)
        await postCopiasCampos(sel.map(p => p.obj));
        sel.forEach(p => criadas.add(p));
      } catch (_) {
        // fallback item a item para reportar falhas parciais
        for (let k = 0; k < sel.length; k++) {
          const p = sel[k];
          $('cpsStatus').textContent = 'Criando cópia ' + (k + 1) + '/' + sel.length + ' (' + (p.fonteNome || '?') + ')...';
          try { await postCopiaCampo(p.obj); criadas.add(p); }
          catch (err) { falhas.push(p.fonteNome + ' → ' + p.destNome + ' (' + err.message + ')'); }
          await pausa(150);
        }
      }
      cpsFila = cpsFila.filter(p => !criadas.has(p));
      cpsRenderFila();
      await cpsCarregarExistentes();
      $('cpsStatus').textContent = '✓ ' + criadas.size + ' cópia(s) criada(s)' +
        (falhas.length ? (' · ' + falhas.length + ' falha(s): ' + falhas.slice(0, 3).join('; ') + (falhas.length > 3 ? '…' : '')) : '.');
    }

    // As cópias ficam no campoCopia de UM fluxo — o ACTO ora as guarda no fluxo
    // fonte, ora no destino (cópia entre fluxos). Para reconhecer o que já
    // existe em qualquer direção, consultamos os DOIS fluxos e deduplicamos.
    async function cpsCarregarExistentes() {
      const fluxoIds = [];
      if (cpsInfoDestino) fluxoIds.push(cpsInfoDestino.codFluxo);
      if (cpsInfoFonte && !fluxoIds.includes(cpsInfoFonte.codFluxo)) fluxoIds.push(cpsInfoFonte.codFluxo);
      if (!fluxoIds.length) { cpsExistentes = []; cpsRenderExistentes(); return; }
      const vistos = new Set();
      const merged = [];
      for (const fid of fluxoIds) {
        try {
          const r = await fetchRetry(ACTO + '/api/Fluxo/ObterCopiaCampo?codFluxo=' + fid);
          const arr = r.ok ? extrairArray(await r.json()) : [];
          for (const c of arr) {
            const k = [c.codFluxoFonte, c.codFluxoDestino, c.codEtapaFonte, c.codEtapa,
              c.codFormularioCampoFonte, c.codFormularioCampoDestino].join('|');
            if (vistos.has(k)) continue;
            vistos.add(k);
            merged.push(c);
          }
        } catch (_) { /* segue com o outro fluxo */ }
      }
      cpsExistentes = merged;
      cpsRenderExistentes();
    }

    // Lista cópias existentes.
    function cpsRenderExistentes() {
      const el = $('cpsExistentes');
      if (!el) return;
      if (!cpsInfoFonte || !cpsInfoDestino) {
        el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Selecione os serviços de origem e destino para ver as cópias entre eles.</div>';
        return;
      }
      // apenas as cópias ENTRE os dois fluxos selecionados (fonte → destino)
      const lista = cpsExistentes.filter(c =>
        String(c.codFluxoFonte) === String(cpsInfoFonte.codFluxo) &&
        String(c.codFluxoDestino) === String(cpsInfoDestino.codFluxo));
      if (!lista.length) {
        el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhuma cópia configurada entre estes dois serviços.</div>';
        return;
      }
      el.innerHTML = lista.map(c => {
        const externo = String(c.codFluxoFonte) !== String(c.codFluxoDestino);
        const gi = cpsExistentes.indexOf(c);
        return `<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--bd);font-size:12px">
          <span style="flex:1">${externo ? '🔗 ' : ''}${esc(c.etapaFonte || '?')} · <b>${esc(c.nomeFonte || '?')}</b> → ${esc(c.etapaDestino || '?')} · <b>${esc(c.nomeDestino || '?')}</b>${externo ? ' <span style="color:var(--t3)">(entre fluxos)</span>' : ''}</span>
          <button type="button" class="cols-move-btn" title="Excluir cópia" onclick="cpsExcluir(${gi})">✕</button>
        </div>`;
      }).join('');
    }

    // Exclui uma cópia existente.
    async function cpsExcluir(i) {
      const item = cpsExistentes[i];
      if (!item || !confirm('Excluir esta cópia de campo?')) return;
      try {
        const r = await fetchRetry(ACTO + '/api/Fluxo/ExcluirCopiaCampo', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify([item])
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        await cpsCarregarExistentes();
        $('cpsStatus').textContent = '✓ Cópia excluída.';
      } catch (e) { alert('Erro ao excluir cópia: ' + e.message); }
    }

