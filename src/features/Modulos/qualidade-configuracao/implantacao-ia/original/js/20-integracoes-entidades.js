// Implantação IA · integracoes-entidades
// Entidades de negócio (De/Para com IA), clone/cópia de integrações e entidade composta.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── ENTIDADE DE NEGÓCIO ACTO — catálogo + De/Para nativo + IA ───────────
    // Diferente da sugestão acima (que só aparece para integração nova), este
    // painel fica sempre visível/habilitado, mesmo com parâmetros já mapeados
    // — o usuário pode querer completar ou revisar a qualquer momento.
    let intEntCatalogo = [];      // [{codEntidadeNegocio, nome, catalogo, entidadeCmb}, ...]
    let intEntCampos = [];        // campos da entidade selecionada (ObterConfigCamposEntidadeNegocio)
    let intEntDePara = [];        // De/Para nativo do ACTO (EntidadeComposta/ObterCampoOrigem)
    let intEntSugestoesAuto = []; // [{campoOrigemNome, codFormularioCampo, campoNome}]
    let intEntFaltantes = [];     // campos da entidade sem correspondência automática
    let intEntCamposDest = [];
    let intEntSugestoesIA = [];
    let intEntSelecionado = null; // entidade escolhida no <select> — precisa do .nome para gravar a seleção no ACTO

    // Reseta o painel inteiro (select de entidade + sugestões) ao abrir uma
    // integração — nova ou existente. Diferente de intSugWrap, este painel
    // fica sempre visível e habilitado.
    function intEntResetPainel() {
      $('intEntSelect').style.display = 'none';
      $('intEntSelect').innerHTML = '<option value="">Selecione a entidade...</option>';
      $('intEntSelect').value = '';
      intEntCatalogo = [];
      intEntCampos = [];
      intEntDePara = [];
      intEntSelecionado = null;
      intEntFechar();
    }

    // Fecha o De/Para de entidade.
    function intEntFechar() {
      $('intEntStatus').textContent = '';
      $('intEntLista').style.display = 'none';
      $('intEntLista').innerHTML = '';
      $('intEntAcoes').style.display = 'none';
      $('intEntFaltWrap').style.display = 'none';
      $('intEntIaLista').style.display = 'none';
      $('intEntIaLista').innerHTML = '';
      $('intEntIaAcoes').style.display = 'none';
      intEntSugestoesAuto = [];
      intEntFaltantes = [];
      intEntCamposDest = [];
      intEntSugestoesIA = [];
    }

    // Carrega as entidades de negócio.
    async function intEntCarregarCatalogo() {
      const btn = $('intEntBtn');
      btn.disabled = true;
      const txtOriginal = btn.textContent;
      btn.textContent = 'Carregando catálogo...';
      $('intEntStatus').textContent = '';
      try {
        const r = await fetchRetry(ACTO + '/api/EntidadeNegocio/Obter?ativo=1&filtro=');
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        intEntCatalogo = extrairArray(d)
          .slice()
          .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', { sensitivity: 'base' }));
        const sel = $('intEntSelect');
        sel.innerHTML = '<option value="">Selecione a entidade...</option>' +
          intEntCatalogo.map(e => `<option value="${e.codEntidadeNegocio}">${esc(e.entidadeCmb || e.nome || ('#' + e.codEntidadeNegocio))}</option>`).join('');
        sel.style.display = '';
        sel.value = '';
        intEntFechar();
        $('intEntStatus').textContent = intEntCatalogo.length + ' entidade(s) de negócio encontrada(s).';
      } catch (e) {
        $('intEntStatus').textContent = 'Erro ao listar entidades: ' + e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = txtOriginal;
      }
    }

    // Monta o De/Para da entidade escolhida.
    async function intEntSelecionar() {
      const codEntidadeNegocio = parseInt($('intEntSelect').value, 10) || 0;
      intEntFechar();
      intEntSelecionado = intEntCatalogo.find(e => e.codEntidadeNegocio === codEntidadeNegocio) || null;
      if (!codEntidadeNegocio) return;
      $('intEntStatus').textContent = 'Analisando campos da entidade...';
      try {
        const [rCampos, rDePara] = await Promise.all([
          fetchRetry(ACTO + '/api/EntidadeNegocio/ObterConfigCamposEntidadeNegocio?codEntidadeNegocio=' + codEntidadeNegocio),
          fetchRetry(ACTO + '/api/EntidadeComposta/ObterCampoOrigem?codEntidadeNegocioDestino=' + codEntidadeNegocio)
        ]);
        const dCampos = await rCampos.json().catch(() => ({}));
        if (!rCampos.ok || dCampos?.result === false) throw new Error(dCampos?.message || 'HTTP ' + rCampos.status);
        intEntCampos = extrairArray(dCampos);

        const dDePara = await rDePara.json().catch(() => ({}));
        intEntDePara = (rDePara.ok && dDePara?.result !== false) ? extrairArray(dDePara) : [];

        // mesmo filtro do <select> de destino (intEntCamposDest, abaixo) —
        // garante que toda correspondência automática aponte para um campo
        // que também existe como opção no dropdown de destino
        const idPorNome = {};
        campos.filter(c => c.codFormularioCampo && c.codCampo !== 27)
          .forEach(c => { idPorNome[String(c.nome || '').trim().toUpperCase()] = c; });

        // 1º: De/Para nativo do ACTO — nomeCampoDestino aponta o campo da
        // entidade; buscamos o mesmo nome nos campos deste formulário.
        const dopParaPorCampoDestino = {};
        intEntDePara.forEach(m => {
          const k = String(m.nomeCampoDestino || '').trim().toUpperCase();
          if (k) dopParaPorCampoDestino[k] = m;
        });

        intEntSugestoesAuto = [];
        intEntFaltantes = [];
        intEntCampos.forEach(ec => {
          const nomeCampoEnt = String(ec.campo || '').trim();
          if (!nomeCampoEnt) return;
          const kUpper = nomeCampoEnt.toUpperCase();
          const dp = dopParaPorCampoDestino[kUpper];
          // candidato: nome do campo da origem no De/Para nativo, ou o próprio
          // nome do campo da entidade — cruzado contra os campos do formulário
          const candidatoNome = dp ? String(dp.nomeCampoOrigem || '').trim().toUpperCase() : kUpper;
          const cf = idPorNome[candidatoNome] || idPorNome[kUpper];
          if (cf) {
            intEntSugestoesAuto.push({
              campoEntNome: nomeCampoEnt, legenda: ec.legenda || ec.descLegendaCampo || '',
              codFormularioCampo: cf.codFormularioCampo, campoNome: cf.nome,
              viaDePara: !!dp
            });
          } else {
            intEntFaltantes.push({ campo: nomeCampoEnt, legenda: ec.legenda || ec.descLegendaCampo || '' });
          }
        });

        // candidatos de campo do formulário — usado tanto no <select> de
        // destino das linhas com correspondência automática (o usuário pode
        // trocar) quanto na sugestão de IA para os faltantes
        intEntCamposDest = campos
          .filter(c => c.codFormularioCampo && c.codCampo !== 27)
          .map(c => ({ nome: c.nome, legenda: c.legenda, codCampo: c.codCampo, codFormularioCampo: c.codFormularioCampo }));

        if (intEntSugestoesAuto.length) {
          $('intEntLista').innerHTML = iaCorrespHtml(
            intEntSugestoesAuto.map(s => ({ origemNome: s.campoEntNome, destinoCod: s.codFormularioCampo, motivo: s.viaDePara ? 'De/Para nativo do ACTO' : 'nome equivalente' })),
            [], intEntCamposDest, 'int-ent', { editavelOrigem: true, entradaSaida: true }
          );
          $('intEntLista').style.display = '';
          $('intEntAcoes').style.display = 'flex';
        }
        if (intEntFaltantes.length) {
          $('intEntFaltQtd').textContent = intEntFaltantes.length + ' campo(s) da entidade sem correspondência automática neste formulário.';
          $('intEntFaltWrap').style.display = '';
        }
        $('intEntStatus').textContent = !intEntSugestoesAuto.length && !intEntFaltantes.length
          ? 'Entidade sem campos configurados.'
          : (intEntSugestoesAuto.length + ' campo(s) com correspondência automática, ' + intEntFaltantes.length + ' sem correspondência.');
      } catch (e) {
        $('intEntStatus').textContent = 'Erro ao analisar entidade: ' + e.message;
      }
    }

    // Grava, como parâmetro de valor fixo "EntidadeNegocio", qual entidade foi
    // associada a esta integração — é assim que o ACTO nativo registra a
    // seleção (confirmado em HAR de referência: parametroHttp "EntidadeNegocio",
    // valorFixo = nome técnico da entidade, codFormularioCampo "0", tipoValor 2).
    // Sem isso, o painel salva os campos mas "esquece" qual entidade os gerou.
    async function intEntGravarSelecao(codIntegracao, nome) {
      if (!intEntSelecionado) return;
      const existente = intParams.find(p => String(p.parametroHttp || '').trim().toUpperCase() === 'ENTIDADENEGOCIO');
      const maxOrdem = intParams.length ? Math.max(...intParams.map(p => p.ordem || 0)) : 0;
      const payload = {
        codIntegracao,
        codFormularioCampo: '0',
        parametroHttp: 'EntidadeNegocio',
        entrada: 1, saida: 0,
        integracao: 1,
        codFormulario: String(intCodForm()),
        tipoArray: 0, parseValor: 0, numerico: 0, obrigatorio: 0,
        valorFixo: intEntSelecionado.nome || '',
        codMapeamentoIntegracao: intCur.codMapeamentoIntegracao || null,
        codMapeamentoParametro: existente ? existente.codMapeamentoParametro : null,
        nome,
        configValorEnvio: '',
        tipoExecucao: $('intTipoExecucao').checked ? 1 : 0,
        consultaLike: 0,
        gridVisivel: existente ? (existente.gridVisivel ?? 0) : 1,
        vazioSobrescrever: existente ? (existente.vazioSobrescrever ?? 0) : 0,
        ordem: existente ? (existente.ordem || maxOrdem + 1) : maxOrdem + 1,
        tipoValor: 2
      };
      const r = await fetchRetry(ACTO + '/api/Integracao/InserirMapeamentoParametro', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
      if (!intCur.codMapeamentoIntegracao && d?.data?.codMapeamentoIntegracao) {
        intCur.codMapeamentoIntegracao = d.data.codMapeamentoIntegracao;
        intCur.codIntegracao = codIntegracao;
        $('intCodIntegracao').disabled = true;
        $('intTitle').textContent = 'Editar Integração';
      }
      intCur.nome = nome;
      await intCarregarParams();
    }

    // Salva os campos de correspondência automática marcados. Reaproveita o
    // mesmo endpoint/payload de InserirMapeamentoParametro — o parametroHttp
    // vem do texto editável (o usuário pode ajustar o nome) e entrada/saída
    // vêm dos checkboxes de cada linha.
    async function intEntAplicar() {
      const marcados = iaLinhasMarcadas('intEntLista', 'int-ent', intEntSugestoesAuto);
      if (!marcados.length) { $('intEntStatus').textContent = 'Marque ao menos um campo para salvar.'; return; }
      if (marcados.some(s => !s.origemNome)) { $('intEntStatus').textContent = 'O nome do parâmetro (origem) não pode ficar vazio.'; return; }
      if (marcados.some(s => !s.entrada && !s.saida)) { $('intEntStatus').textContent = 'Marque Entrada e/ou Saída em cada campo selecionado.'; return; }
      const codIntegracao = parseInt($('intCodIntegracao').value, 10) || 0;
      if (!intCur || !codIntegracao) { $('intEntStatus').textContent = 'Selecione a integração de serviços antes de salvar.'; return; }
      const nome = $('intNome').value.trim();
      if (!nome) { $('intEntStatus').textContent = 'Informe o nome da integração antes de salvar.'; return; }
      try {
        showOv('Salvando campos da entidade...');
        let falhas = 0, salvos = 0;
        for (const s of marcados) {
          const maxOrdem = intParams.length ? Math.max(...intParams.map(p => p.ordem || 0)) : 0;
          const payload = {
            codIntegracao,
            codFormularioCampo: String(s.codFormularioCampo),
            parametroHttp: s.origemNome,
            entrada: s.entrada, saida: s.saida,
            integracao: 1,
            codFormulario: String(intCodForm()),
            tipoArray: 0, parseValor: 0, numerico: 0, obrigatorio: 0,
            valorFixo: '',
            codMapeamentoIntegracao: intCur.codMapeamentoIntegracao || null,
            codMapeamentoParametro: null,
            nome,
            configValorEnvio: '',
            tipoExecucao: $('intTipoExecucao').checked ? 1 : 0,
            consultaLike: 0, gridVisivel: 1, vazioSobrescrever: 0,
            ordem: maxOrdem + 1, tipoValor: 1
          };
          try {
            const r = await fetchRetry(ACTO + '/api/Integracao/InserirMapeamentoParametro', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
            });
            const d = await r.json().catch(() => ({}));
            if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
            if (!intCur.codMapeamentoIntegracao && d?.data?.codMapeamentoIntegracao) {
              intCur.codMapeamentoIntegracao = d.data.codMapeamentoIntegracao;
              intCur.codIntegracao = codIntegracao;
              $('intCodIntegracao').disabled = true;
              $('intTitle').textContent = 'Editar Integração';
            }
            intCur.nome = nome;
            await intCarregarParams();
            salvos++;
          } catch (_) { falhas++; }
          await pausa(100);
        }
        let entMsg = '';
        try { await intEntGravarSelecao(codIntegracao, nome); }
        catch (e) { entMsg = ' A entidade selecionada não pôde ser gravada: ' + e.message; }
        hideOv();
        await intRecarregarListagem();
        $('intStatus').textContent = (falhas
          ? salvos + ' campo(s) salvo(s) da entidade; ' + falhas + ' falha(s).'
          : salvos + ' campo(s) salvo(s) a partir da Entidade de Negócio.') + entMsg;
        intEntSugestoesAuto = [];
        $('intEntLista').style.display = 'none';
        $('intEntAcoes').style.display = 'none';
      } catch (e) {
        hideOv();
        $('intEntStatus').textContent = 'Erro ao salvar: ' + e.message;
      }
    }

    // Para os campos da entidade sem correspondência automática, reaproveita o
    // mesmo núcleo de IA usado nas outras sugestões de campo.
    async function intEntAskIA() {
      if (!aiConfig.configurada) {
        $('intEntStatus').textContent = 'Configure a chave de IA no Painel Administrativo do ACTO AI antes de usar as sugestões.';
        return;
      }
      if (!intEntFaltantes.length) return;
      const btn = $('intEntIaBtn');
      btn.disabled = true;
      const txtOriginal = btn.textContent;
      btn.textContent = 'Consultando a IA...';
      try {
        const r = await iaCorrespondenciasCampos(intEntFaltantes, [], intEntCamposDest, 'este formulário');
        intEntSugestoesIA = r.sugestoes;
        const el = $('intEntIaLista');
        if (!intEntSugestoesIA.length) {
          el.innerHTML = '<div style="padding:8px 0;font-size:12px;color:var(--t3)">A IA não encontrou correspondência para nenhum campo.'
            + (r.descartadas.length ? '<br>Descartadas: ' + esc(r.descartadas.join('; ')) : '') + '</div>';
          el.style.display = '';
          $('intEntIaAcoes').style.display = 'none';
          return;
        }
        el.innerHTML = iaCorrespHtml(intEntSugestoesIA, r.descartadas, intEntCamposDest, 'int-ent-ia', { editavelOrigem: true, entradaSaida: true });
        el.style.display = '';
        $('intEntIaAcoes').style.display = 'flex';
      } catch (e) {
        $('intEntStatus').textContent = 'Erro na sugestão de IA: ' + e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = txtOriginal;
      }
    }

    // Aplica o De/Para sugerido pela IA.
    async function intEntIaAplicar() {
      const marcados = iaLinhasMarcadas('intEntIaLista', 'int-ent-ia', intEntSugestoesIA);
      if (!marcados.length) { $('intEntStatus').textContent = 'Marque ao menos uma correspondência para usar.'; return; }
      if (marcados.some(s => !s.origemNome)) { $('intEntStatus').textContent = 'O nome do parâmetro (origem) não pode ficar vazio.'; return; }
      if (marcados.some(s => !s.entrada && !s.saida)) { $('intEntStatus').textContent = 'Marque Entrada e/ou Saída em cada campo selecionado.'; return; }
      const codIntegracao = parseInt($('intCodIntegracao').value, 10) || 0;
      if (!intCur || !codIntegracao) { $('intEntStatus').textContent = 'Selecione a integração de serviços antes de salvar.'; return; }
      const nome = $('intNome').value.trim();
      if (!nome) { $('intEntStatus').textContent = 'Informe o nome da integração antes de salvar.'; return; }
      try {
        showOv('Salvando correspondências confirmadas...');
        let falhas = 0, salvos = 0;
        for (const s of marcados) {
          const maxOrdem = intParams.length ? Math.max(...intParams.map(p => p.ordem || 0)) : 0;
          const payload = {
            codIntegracao,
            codFormularioCampo: String(s.codFormularioCampo),
            parametroHttp: s.origemNome,
            entrada: s.entrada, saida: s.saida,
            integracao: 1,
            codFormulario: String(intCodForm()),
            tipoArray: 0, parseValor: 0, numerico: 0, obrigatorio: 0,
            valorFixo: '',
            codMapeamentoIntegracao: intCur.codMapeamentoIntegracao || null,
            codMapeamentoParametro: null,
            nome,
            configValorEnvio: '',
            tipoExecucao: $('intTipoExecucao').checked ? 1 : 0,
            consultaLike: 0, gridVisivel: 1, vazioSobrescrever: 0,
            ordem: maxOrdem + 1, tipoValor: 1
          };
          try {
            const r = await fetchRetry(ACTO + '/api/Integracao/InserirMapeamentoParametro', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
            });
            const d = await r.json().catch(() => ({}));
            if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
            if (!intCur.codMapeamentoIntegracao && d?.data?.codMapeamentoIntegracao) {
              intCur.codMapeamentoIntegracao = d.data.codMapeamentoIntegracao;
              intCur.codIntegracao = codIntegracao;
              $('intCodIntegracao').disabled = true;
              $('intTitle').textContent = 'Editar Integração';
            }
            intCur.nome = nome;
            await intCarregarParams();
            salvos++;
          } catch (_) { falhas++; }
          await pausa(100);
        }
        let entMsg = '';
        try { await intEntGravarSelecao(codIntegracao, nome); }
        catch (e) { entMsg = ' A entidade selecionada não pôde ser gravada: ' + e.message; }
        hideOv();
        await intRecarregarListagem();
        $('intStatus').textContent = (falhas
          ? salvos + ' campo(s) salvo(s) via IA; ' + falhas + ' falha(s).'
          : salvos + ' campo(s) salvo(s) a partir da correspondência da IA.') + entMsg;
        intEntSugestoesIA = [];
        $('intEntIaLista').style.display = 'none';
        $('intEntIaAcoes').style.display = 'none';
      } catch (e) {
        hideOv();
        $('intEntStatus').textContent = 'Erro ao salvar: ' + e.message;
      }
    }

    // Inicia uma integração nova.
    function intNova() {
      intCur = { codMapeamentoIntegracao: 0, codIntegracao: 0, nome: '', tipoExecucao: 0 };
      intParams = [];
      $('intTitle').textContent = 'Nova Integração';
      $('intListPane').style.display = 'none';
      $('intEditPane').style.display = '';
      $('intNome').value = '';
      $('intCodIntegracao').value = '';
      $('intCodIntegracao').disabled = false;
      $('intTipoExecucao').checked = false;
      $('intUrlHint').textContent = '';
      $('intStatus').textContent = 'Preencha os dados e salve o primeiro parâmetro — a integração é criada nesse momento.';
      $('intParamsFiltro').value = '';
      intRenderCampos();
      intRenderParams();
      intResetParamForm();
      intSugFechar();
      intSugAtualizarVisibilidade();
      intEntResetPainel();
    }

    // Edita uma integração.
    async function intEditar(i) {
      const m = intListagem[i];
      intCur = {
        codMapeamentoIntegracao: m.codMapeamentoIntegracao,
        codIntegracao: m.codIntegracao,
        nome: m.nome,
        tipoExecucao: m.tipoExecucao || 0
      };
      $('intTitle').textContent = 'Editar Integração';
      $('intListPane').style.display = 'none';
      $('intEditPane').style.display = '';
      $('intNome').value = m.nome || '';
      $('intCodIntegracao').value = String(m.codIntegracao);
      $('intCodIntegracao').disabled = true;   // trocar o tipo exigiria remapear tudo
      $('intTipoExecucao').checked = !!m.tipoExecucao;
      $('intParamsFiltro').value = '';
      intCatalogoChange();
      intRenderCampos();
      intResetParamForm();
      intEntResetPainel();
      await intCarregarParams();
    }

    // Carrega os parâmetros.
    async function intCarregarParams() {
      $('intParams').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando...</div>';
      try {
        intParams = (await intGet('pesquisarMapeamentosParametroPorIntegracao?codMapeamentoIntegracao=' +
          intCur.codMapeamentoIntegracao + '&codFormulario=' + intCodForm() + '&codIntegracao=' + intCur.codIntegracao))
          .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
        intRenderParams();
      } catch (e) {
        $('intParams').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }

    // Nome do campo pelo código.
    function intNomeCampo(codFormularioCampo) {
      const c = campos.find(x => x.codFormularioCampo === codFormularioCampo);
      return c ? (c.nome || c.legenda || ('#' + codFormularioCampo)) : ('#' + codFormularioCampo);
    }

    // Só esconde linhas do que já está salvo — os botões ↑/↓ continuam operando
    // pelo índice real em `intParams`, então o filtro não atrapalha a reordenação.
    function intFiltrarParams(valor) {
      const q = String(valor || '').trim().toLowerCase();
      document.querySelectorAll('#intParams .int-param-row').forEach(row => {
        row.style.display = (!q || (row.dataset.filtro || '').includes(q)) ? '' : 'none';
      });
    }

    // Lista os parâmetros.
    function intRenderParams() {
      $('intParamsFiltro').style.display = intParams.length > 1 ? '' : 'none';
      if (!intParams.length) {
        $('intParams').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum parâmetro.</div>';
        return;
      }
      $('intParams').innerHTML = intParams.map((p, i) => {
        const dir = [p.entrada ? 'Entrada' : '', p.saida ? 'Saída' : ''].filter(Boolean).join(' + ') || '—';
        const origem = p.tipoValor === 2 ? ('valor fixo: ' + esc(p.valorFixo || ''))
          : p.tipoValor === 3 ? 'estrutura JSON'
            : (p.codFormularioCampo ? esc(intNomeCampo(p.codFormularioCampo)) : '—');
        return `
        <div class="int-param-row" data-filtro="${esc(String(p.parametroHttp || '').toLowerCase())}" style="display:flex;align-items:center;gap:8px;padding:7px 10px;border-bottom:1px solid var(--bd);font-size:12px">
          <span style="color:var(--t3);width:18px;text-align:right">${p.ordem || i + 1}</span>
          <div style="flex:1;min-width:0">
            <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.parametroHttp || '(sem nome)')}</div>
            <div style="color:var(--t3);font-size:11px">${dir} &middot; ${origem}</div>
          </div>
          <button class="btn-s" onclick="intMoverParam(${i},-1)" ${i === 0 ? 'disabled' : ''} title="Subir">↑</button>
          <button class="btn-s" onclick="intMoverParam(${i},1)" ${i === intParams.length - 1 ? 'disabled' : ''} title="Descer">↓</button>
          <button class="btn-s" onclick="intEditarParam(${i})">Editar</button>
          <button class="btn-s" onclick="intExcluirParam(${i})" style="color:var(--danger);border-color:var(--danger)">✕</button>
        </div>`;
      }).join('');
    }

    // Ajusta a origem do valor do parâmetro.
    function intOrigemChange() {
      const t = $('intTipoValor').value;
      $('intCampoWrap').style.display = t === 'campoFormulario' ? '' : 'none';
      $('intValorFixoWrap').style.display = t === 'valorFixo' ? '' : 'none';
    }
    // Mostra a regra do parâmetro.
    function intRegraChange() { $('intRegraWrap').style.display = $('intChkRegra').checked ? '' : 'none'; }

    // Limpa o formulário de parâmetro.
    function intResetParamForm() {
      intParamEdit = null;
      $('intParamFormTitle').textContent = 'Novo parâmetro';
      $('intCancelParam').style.display = 'none';
      $('intParametro').value = '';
      $('intTipoValor').value = 'campoFormulario';
      $('intCampo').value = '0';
      $('intValorFixo').value = '';
      $('intConfigValorEnvio').value = '';
      $('intEntrada').checked = true;
      $('intSaida').checked = false;
      ['intConsultaLike', 'intTipoArray', 'intObrigatorio', 'intParseValor', 'intNumerico', 'intChkRegra'].forEach(id => $(id).checked = false);
      $('intTipoRegra').value = '';
      ['intFiltro', 'intMapeamento', 'intTratarResposta'].forEach(id => $(id).value = '');
      intOrigemChange();
      intRegraChange();
    }

    // Edita um parâmetro.
    function intEditarParam(i) {
      const p = intParams[i];
      intParamEdit = p.codMapeamentoParametro;
      $('intParamFormTitle').textContent = 'Editando parâmetro "' + (p.parametroHttp || '') + '"';
      $('intCancelParam').style.display = '';
      $('intParametro').value = p.parametroHttp || '';
      $('intTipoValor').value = p.tipoValor === 2 ? 'valorFixo' : p.tipoValor === 3 ? 'estrutura' : 'campoFormulario';
      $('intCampo').value = String(p.codFormularioCampo || 0);
      $('intValorFixo').value = p.valorFixo || '';
      $('intConfigValorEnvio').value = p.configValorEnvio || '';
      $('intEntrada').checked = p.entrada === 1;
      $('intSaida').checked = p.saida === 1;
      $('intConsultaLike').checked = p.consultaLike === 1;
      $('intTipoArray').checked = p.tipoArray === 1;
      $('intObrigatorio').checked = p.obrigatorio === 1;
      $('intParseValor').checked = p.parseValor === 1;
      $('intNumerico').checked = p.numerico === 1;

      let regra = null;
      try { regra = p.regra ? JSON.parse(p.regra) : null; } catch (_) { regra = null; }
      $('intChkRegra').checked = !!regra;
      $('intTipoRegra').value = regra?.concatenar === 1 ? 'regraConcatenar' : regra?.primeiro === 1 ? 'primeiroValor' : '';
      $('intFiltro').value = regra?.filtro || '';
      $('intMapeamento').value = regra?.mapeamento || '';
      $('intTratarResposta').value = regra?.tratarResposta || '';

      intOrigemChange();
      intRegraChange();
      $('intEditPane').scrollTop = $('intEditPane').scrollHeight;
    }

    // Monta o payload do prepararData/inserirMapeamentoParametro do ACTO
    async function intSalvarParam() {
      const nome = $('intNome').value.trim();
      const codIntegracao = parseInt($('intCodIntegracao').value, 10) || 0;
      const parametro = $('intParametro').value.trim();
      const tipoValorStr = $('intTipoValor').value;
      const campo = parseInt($('intCampo').value, 10) || 0;
      const valorFixo = $('intValorFixo').value;

      if (!nome) { $('intStatus').textContent = 'Informe o nome da integração.'; return; }
      if (!codIntegracao) { $('intStatus').textContent = 'Selecione a integração de serviços.'; return; }
      if (!parametro) { $('intStatus').textContent = 'Informe o nome do parâmetro.'; return; }
      if (tipoValorStr === 'campoFormulario' && !campo) { $('intStatus').textContent = 'Selecione o campo do formulário.'; return; }
      if (tipoValorStr === 'valorFixo' && !valorFixo) { $('intStatus').textContent = 'Informe o valor fixo.'; return; }
      if (!$('intEntrada').checked && !$('intSaida').checked) { $('intStatus').textContent = 'Marque Entrada e/ou Saída.'; return; }

      const tipoValor = tipoValorStr === 'valorFixo' ? 2 : tipoValorStr === 'estrutura' ? 3 : 1;
      const maxOrdem = intParams.length ? Math.max(...intParams.map(p => p.ordem || 0)) : 0;
      const atual = intParamEdit ? intParams.find(p => p.codMapeamentoParametro === intParamEdit) : null;

      const payload = {
        codIntegracao,
        codFormularioCampo: String(tipoValorStr === 'campoFormulario' ? campo : 0),
        parametroHttp: parametro,
        entrada: $('intEntrada').checked ? 1 : 0,
        saida: $('intSaida').checked ? 1 : 0,
        integracao: 1,
        codFormulario: String(intCodForm()),
        tipoArray: $('intTipoArray').checked ? 1 : 0,
        parseValor: $('intParseValor').checked ? 1 : 0,
        numerico: $('intNumerico').checked ? 1 : 0,
        obrigatorio: $('intObrigatorio').checked ? 1 : 0,
        valorFixo: tipoValor === 1 ? '' : valorFixo,
        codMapeamentoIntegracao: intCur.codMapeamentoIntegracao || null,
        codMapeamentoParametro: intParamEdit || null,
        nome,
        configValorEnvio: $('intConfigValorEnvio').value || '',
        tipoExecucao: $('intTipoExecucao').checked ? 1 : 0,
        consultaLike: $('intConsultaLike').checked ? 1 : 0,
        gridVisivel: atual ? (atual.gridVisivel ?? 0) : 1,
        vazioSobrescrever: atual ? (atual.vazioSobrescrever ?? 0) : 0,
        ordem: atual ? (atual.ordem || maxOrdem + 1) : maxOrdem + 1,
        tipoValor
      };

      if ($('intChkRegra').checked) {
        const regra = {};
        if ($('intTipoRegra').value === 'regraConcatenar') regra.concatenar = 1;
        if ($('intTipoRegra').value === 'primeiroValor') regra.primeiro = 1;
        if ($('intFiltro').value.trim()) regra.filtro = $('intFiltro').value.trim();
        if ($('intMapeamento').value.trim()) regra.mapeamento = $('intMapeamento').value.trim();
        if ($('intTratarResposta').value.trim()) regra.tratarResposta = $('intTratarResposta').value.trim();
        payload.regra = JSON.stringify(regra);
      }

      try {
        showOv('Salvando parâmetro...');
        const r = await fetchRetry(ACTO + '/api/Integracao/InserirMapeamentoParametro', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);

        // integração nova: o ACTO devolve o código do mapeamento criado
        if (!intCur.codMapeamentoIntegracao && d?.data?.codMapeamentoIntegracao) {
          intCur.codMapeamentoIntegracao = d.data.codMapeamentoIntegracao;
          intCur.codIntegracao = codIntegracao;
          $('intCodIntegracao').disabled = true;
          $('intTitle').textContent = 'Editar Integração';
        }
        intCur.nome = nome;
        hideOv();
        intResetParamForm();
        intSugAtualizarVisibilidade();
        await intCarregarParams();
        await intRecarregarListagem();
        $('intStatus').textContent = 'Parâmetro salvo.';
      } catch (e) {
        hideOv();
        $('intStatus').textContent = 'Erro ao salvar: ' + e.message;
      }
    }

    // Recarrega as integrações.
    async function intRecarregarListagem() {
      try {
        intListagem = await intGet('pesquisarIntegracoesMapeamento?codFormulario=' + intCodForm());
        intRenderLista();
      } catch (_) { /* a lista é revalidada na próxima abertura */ }
    }

    // Exclui um parâmetro.
    async function intExcluirParam(i) {
      const p = intParams[i];
      if (!confirm('Excluir o parâmetro "' + (p.parametroHttp || '') + '"?')) return;
      try {
        showOv('Excluindo...');
        const r = await fetchRetry(ACTO + '/api/Integracao/excluirMapeamentoParametro?codMapeamentoParametro=' + p.codMapeamentoParametro,
          { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        hideOv();
        if (intParamEdit === p.codMapeamentoParametro) intResetParamForm();
        await intCarregarParams();
        await intRecarregarListagem();
        $('intStatus').textContent = 'Parâmetro excluído.';
      } catch (e) {
        hideOv();
        $('intStatus').textContent = 'Erro ao excluir: ' + e.message;
      }
    }

    // Reordena e persiste via SalvarParametrosRegistrados (mesmo endpoint do
    // elevarOrdem/baixarOrdem da grid nativa)
    async function intMoverParam(i, dir) {
      const j = i + dir;
      if (j < 0 || j >= intParams.length) return;
      [intParams[i], intParams[j]] = [intParams[j], intParams[i]];
      intParams.forEach((p, idx) => { p.ordem = idx + 1; });
      intRenderParams();
      try {
        const r = await fetchRetry(ACTO + '/api/Integracao/SalvarParametrosRegistrados', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(intParams)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        $('intStatus').textContent = 'Ordem atualizada.';
      } catch (e) {
        $('intStatus').textContent = 'Erro ao reordenar: ' + e.message;
        await intCarregarParams();
      }
    }

    // Exclusão do mapeamento inteiro — DELETE com o item no corpo e ativo=0,
    // como o apagarIntegracaoFormulario do ACTO
    async function intExcluir(i) {
      const m = intListagem[i];
      if (!confirm('Excluir a integração "' + m.nome + '" e todos os seus parâmetros?')) return;
      try {
        showOv('Excluindo integração...');
        const body = { ...m, ativo: 0, codFormulario: String(intCodForm()) };
        const r = await fetchRetry(ACTO + '/api/Integracao/excluirMapeamentoIntegracaoParametro', {
          method: 'DELETE', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        hideOv();
        await intRecarregarListagem();
        $('intListStatus').textContent = 'Integração excluída.';
      } catch (e) {
        hideOv();
        $('intListStatus').textContent = 'Erro ao excluir: ' + e.message;
      }
    }

    // Duplica a integração NESTE formulário: os campos são os mesmos, então os
    // codFormularioCampo são reaproveitados sem remapeamento
    async function intDuplicar(i) {
      const m = intListagem[i];
      const nome = prompt('Nome da nova integração:', (m.nome || '') + ' (cópia)');
      if (!nome || !nome.trim()) return;
      try {
        showOv('Duplicando integração...');
        const params = (await intGet('pesquisarMapeamentosParametroPorIntegracao?codMapeamentoIntegracao=' +
          m.codMapeamentoIntegracao + '&codFormulario=' + intCodForm() + '&codIntegracao=' + m.codIntegracao))
          .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
        if (!params.length) throw new Error('A integração de origem não tem parâmetros.');

        const res = await clonarIntegracoes([{
          nome: nome.trim(),
          codIntegracao: m.codIntegracao,
          tipoExecucao: m.tipoExecucao || 0,
          parametros: params
        }], intCodForm(), null);
        hideOv();
        await intRecarregarListagem();
        $('intListStatus').textContent = res.falhas.length
          ? res.integParams + ' parâmetro(s) copiado(s); falhas: ' + res.falhas.join(' | ')
          : 'Integração duplicada com ' + res.integParams + ' parâmetro(s).';
      } catch (e) {
        hideOv();
        $('intListStatus').textContent = 'Erro ao duplicar: ' + e.message;
      }
    }

    // ── CLONAR INTEGRAÇÕES DE OUTRO FORMULÁRIO ──────────────────────────────
    let icForms = [], icFormSel = null, icIntegracoes = [];
    let icFormsCache = null;

    // Abre o clone de integrações de outro formulário.
    async function abrirIntCloneModal() {
      $('intCloneModal').classList.add('on');
      $('icIntegWrap').style.display = 'none';
      $('icStatus').textContent = '';
      $('icBusca').value = '';
      icFormSel = null;
      icIntegracoes = [];
      icCamposOrigem = []; icMapaManual = {}; icSugestoesIA = [];
      icIaEsconder();
      $('icLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando formulários...</div>';
      try {
        if (!icFormsCache) {
          const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarFormulario?dataCriacaoFim=&dataCriacaoIni=&nome=');
          if (!r.ok) throw new Error('PesquisarFormulario HTTP ' + r.status);
          icFormsCache = extrairArray(await r.json())
            .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
        }
        icForms = icFormsCache.filter(f => f.codFormulario !== intCodForm());
        renderIcForms('');
      } catch (e) {
        $('icLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }

    // Fecha o clone de integrações.
    function fecharIntCloneModal() { $('intCloneModal').classList.remove('on'); }

    // Lista formulários de origem.
    function renderIcForms(filtro) {
      const q = norm(filtro || '');
      const lista = (q ? icForms.filter(f => norm(f.nome).includes(q) || String(f.codFormulario).includes(q)) : icForms).slice(0, 120);
      $('icLista').innerHTML = lista.length
        ? lista.map(f => `
          <div style="padding:8px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer"
            onclick="icSelecionarForm(${f.codFormulario})"
            onmouseover="this.style.background='var(--bg)'" onmouseout="this.style.background=''">
            <div style="font-weight:600">${esc(f.nome)}</div>
            <div style="color:var(--t3);font-size:11px">cód. ${f.codFormulario}</div>
          </div>`).join('')
        : '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum formulário encontrado.</div>';
    }
    // Filtra a lista de origem.
    function filtrarIcForms() { renderIcForms($('icBusca').value); }

    // Lê as integrações do formulário de origem, com os parâmetros e o NOME do
    // campo de cada um (o remapeamento no destino é por nome)
    async function icSelecionarForm(codFormulario) {
      const f = icForms.find(x => x.codFormulario === codFormulario);
      icFormSel = f;
      $('icStatus').textContent = '';
      $('icFormNome').textContent = f?.nome || ('#' + codFormulario);
      $('icInteg').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando integrações...</div>';
      $('icIntegWrap').style.display = '';
      // trocar de origem invalida qualquer correspondência já confirmada
      icMapaManual = {}; icSugestoesIA = [];
      icIaEsconder();
      try {
        const rc = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + codFormulario);
        const camposOrigem = rc.ok ? extrairArray(await rc.json()) : [];
        icCamposOrigem = camposOrigem;   // legenda/tipo de cada campo, para a IA
        const extras = await coletarExtrasFormulario(codFormulario, camposOrigem);
        icIntegracoes = extras.integracoes || [];
        renderIcIntegracoes();
      } catch (e) {
        $('icInteg').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }

    // Lista integrações para clonar.
    function renderIcIntegracoes() {
      if (!icIntegracoes.length) {
        $('icInteg').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Este formulário não tem integrações.</div>';
        icIaEsconder();
        return;
      }
      // campos do formulário atual, para avisar antes do que não vai casar
      const idPorNome = icIdPorNome();
      $('icInteg').innerHTML = icIntegracoes.map((g, i) => {
        const faltando = g.parametros
          .filter(p => p.codFormularioCampo && !idPorNome[String(p.campoNome || '').trim().toUpperCase()])
          .map(p => p.campoNome || ('#' + p.codFormularioCampo));
        const aviso = faltando.length
          ? `<div style="color:var(--danger);font-size:11px">${faltando.length} campo(s) sem correspondência: ${esc([...new Set(faltando)].slice(0, 4).join(', '))}${faltando.length > 4 ? '…' : ''}</div>`
          : '';
        return `
        <label style="display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer">
          <input type="checkbox" class="ic-chk" data-i="${i}" checked onchange="icIaAtualizarPainel()" style="accent-color:var(--blue);margin-top:2px">
          <div style="flex:1;min-width:0">
            <div style="font-weight:600">${esc(g.nome)}</div>
            <div style="color:var(--t3);font-size:11px">${g.parametros.length} parâmetro(s)</div>
            ${aviso}
          </div>
        </label>`;
      }).join('');
      icIaAtualizarPainel();
    }

    // Marca todas as integrações.
    function icToggleTodos() {
      const on = $('icMarcarTodos').checked;
      document.querySelectorAll('#icInteg .ic-chk').forEach(c => { c.checked = on; });
      icIaAtualizarPainel();
    }

    // ── SUGESTÃO DE CAMPOS VIA IA (clonar para o formulário ABERTO) ──────────
    // Mesmo núcleo do "Copiar Integrações entre Formulários": o destino aqui é
    // sempre o formulário aberto (`campos`). As correspondências confirmadas
    // entram em icMapaManual, lido por icIdPorNome() — então a clonagem já cria
    // o parâmetro com o campo certo, sem gravar nada antes da confirmação.
    let icCamposOrigem = [];   // campos do formulário de origem (nome/legenda/tipo)
    let icMapaManual = {};     // NOME campo origem (upper) → codFormularioCampo daqui
    let icSugestoesIA = [];
    let icIaRodando = false;

    const icIdPorNome = () => {
      const m = {};
      campos.forEach(c => { m[String(c.nome || '').trim().toUpperCase()] = c.codFormularioCampo; });
      Object.assign(m, icMapaManual);
      return m;
    };

    // Integrações marcadas.
    function icSelecionadas() {
      return [...document.querySelectorAll('#icInteg .ic-chk')]
        .filter(c => c.checked)
        .map(c => icIntegracoes[parseInt(c.dataset.i, 10)]);
    }

    // Campos sem par nas integrações marcadas agora, no formato { integracao, campo, parametro }.
    function icFaltantes() {
      return ciNaoLocalizados(icSelecionadas(), icIdPorNome());
    }

    // Esconde sugestões de campos.
    function icIaEsconder() {
      $('icIaPre').style.display = 'none';
      $('icIaLista').style.display = 'none';
      $('icIaAcoes').style.display = 'none';
      $('icIaLista').innerHTML = '';
    }

    // Mostra campos sem correspondência.
    function icIaAtualizarPainel() {
      const nomes = new Set(icFaltantes().map(n => String(n.campo || '').trim().toUpperCase()));
      if (!nomes.size) { icIaEsconder(); return; }
      $('icIaPre').style.display = '';
      $('icIaQtd').textContent = nomes.size;
    }

    // IA sugere campos correspondentes.
    async function icSugerirIA() {
      if (icIaRodando) return;
      if (!aiConfig.configurada) {
        $('icStatus').textContent = 'Configure a chave de IA no Painel Administrativo do ACTO AI antes de usar as sugestões.';
        return;
      }
      const faltantes = icFaltantes();
      if (!faltantes.length) {
        $('icStatus').textContent = 'Não há campo sem correspondência para a IA resolver.';
        return;
      }
      icIaRodando = true;
      const btn = $('icIaBtn');
      btn.disabled = true;
      const txtOriginal = btn.textContent;
      // Aviso (não bloqueia, não trunca): formulário grande gera prompt maior.
      btn.textContent = (faltantes.length > 40 || campos.length > 300)
        ? 'Consultando a IA (formulário grande, pode demorar mais)…'
        : 'Consultando a IA…';
      icSugestoesIA = [];
      $('icIaLista').style.display = 'none';
      $('icIaAcoes').style.display = 'none';
      try {
        const r = await iaCorrespondenciasCampos(faltantes, icCamposOrigem, campos, 'este formulário');
        icSugestoesIA = r.sugestoes;
        const el = $('icIaLista');
        if (!icSugestoesIA.length) {
          el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">A IA não encontrou correspondência para nenhum campo.'
            + (r.descartadas.length ? '<br>Descartadas por validação: ' + esc(r.descartadas.join('; ')) : '') + '</div>';
          el.style.display = '';
          $('icIaAcoes').style.display = 'none';
          return;
        }
        el.innerHTML = iaCorrespHtml(icSugestoesIA, r.descartadas, campos, 'ic-ia');
        el.style.display = '';
        $('icIaAcoes').style.display = 'flex';
        $('icStatus').innerHTML = icSugestoesIA.length +
          ' correspondência(s) sugerida(s). Revise, ajuste o campo se quiser e confirme — a clonagem já usará esses campos.' + iaCustoHtml();
      } catch (e) {
        $('icStatus').textContent = 'Erro na sugestão: ' + e.message;
      } finally {
        icIaRodando = false;
        btn.disabled = false;
        btn.textContent = txtOriginal;
      }
    }

    // Nada é gravado no ACTO aqui: as correspondências só alimentam o
    // remapeamento usado por intCloneExecutar().
    function icIaAplicar() {
      const mapa = iaMapaMarcado('icIaLista', 'ic-ia', icSugestoesIA);
      const qtd = Object.keys(mapa).length;
      if (!qtd) { $('icStatus').textContent = 'Marque ao menos uma correspondência para usar.'; return; }
      Object.assign(icMapaManual, mapa);
      icSugestoesIA = [];
      icIaEsconder();
      renderIcIntegracoes();   // os avisos vermelhos somem dos campos resolvidos
      $('icStatus').textContent = qtd +
        ' correspondência(s) confirmada(s). Clique em "Clonar selecionadas" para criar as integrações com esses campos.';
    }

    // Clona as integrações marcadas.
    async function intCloneExecutar() {
      const sel = icSelecionadas();
      if (!sel.length) { $('icStatus').textContent = 'Selecione ao menos uma integração.'; return; }
      try {
        showOv('Clonando integrações...');
        // remapeia os campos por nome nos campos do formulário ABERTO, já com as
        // correspondências que o usuário confirmou na sugestão da IA
        const idPorNome = icIdPorNome();
        const res = await clonarIntegracoes(sel, intCodForm(), idPorNome);
        hideOv();
        await intRecarregarListagem();
        $('icStatus').textContent = (res.falhas.length ? '⚠ Clonagem concluída com falhas: ' : '✓ Clonagem concluída com sucesso: ') +
          res.integ + ' integração(ões) e ' + res.integParams + ' parâmetro(s) criados.' +
          (res.falhas.length ? ' Falhas (' + res.falhas.length + '): ' + res.falhas.join(' | ') : '');
        $('intListStatus').textContent = res.integ + ' integração(ões) clonada(s) de "' + (icFormSel?.nome || '') + '".';
      } catch (e) {
        hideOv();
        $('icStatus').textContent = '✗ Falha ao clonar integração(ões): ' + e.message;
      }
    }

    // ── COPIAR INTEGRAÇÕES ENTRE DOIS FORMULÁRIOS ────────────────────────────
    // Diferente de "Clonar de outro formulário" (que sempre grava no formulário
    // ABERTO), aqui origem e destino são escolhidos. A escrita reaproveita
    // clonarIntegracoes() — contrato conferido no HAR "CRIAR INTEGRACAO":
    // InserirMapeamentoParametro em sequência, a 1ª resposta devolve o
    // codMapeamentoIntegracao que os parâmetros seguintes reutilizam.
    // Regra: integração cujo NOME já exista no destino não é copiada (nunca
    // sobrescreve). Campo do parâmetro é remapeado pelo nome; sem par no
    // destino, o parâmetro é pulado e o campo entra no relatório final.
    let ciForms = [], ciOrig = null, ciDest = null;
    let ciIntegracoes = [];        // integrações lidas da origem
    let ciCamposOrigem = [];       // campos do formulário origem (nome/legenda/tipo p/ IA)
    let ciCamposDest = [];         // campos do formulário destino
    let ciNomesDest = new Set();   // nomes de integração já existentes no destino
    let ciUltimoSel = [];          // integrações copiadas na última execução (p/ o patch de IA)
    let ciNaoLocalizadosAtual = []; // relatório corrente, para a IA saber o que falta
    let ciSugestoesIA = [];        // sugestões validadas: { origemNome, destinoCod, destinoNome, motivo }
    let ciMapaManual = {};         // NOME campo origem (upper) → codFormularioCampo destino, confirmado pelo usuário
    let ciIaRodando = false;

    // Abre a cópia de integrações entre formulários.
    async function abrirCopiaIntegModal() {
      $('copiaIntegModal').classList.add('on');
      ciOrig = ciDest = null;
      ciIntegracoes = []; ciCamposOrigem = []; ciCamposDest = []; ciNomesDest = new Set();
      ciUltimoSel = []; ciNaoLocalizadosAtual = []; ciSugestoesIA = []; ciMapaManual = {};
      ciIaEsconder();
      $('ciIntegWrap').style.display = 'none';
      $('ciStatus').textContent = '';
      $('ciRelatorio').innerHTML = '';
      $('ciBuscaOrig').value = ''; $('ciBuscaDest').value = '';
      $('ciSelOrig').textContent = ''; $('ciSelDest').textContent = '';
      try {
        if (!icFormsCache) {
          const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarFormulario?dataCriacaoFim=&dataCriacaoIni=&nome=');
          if (!r.ok) throw new Error('PesquisarFormulario HTTP ' + r.status);
          icFormsCache = extrairArray(await r.json())
            .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
        }
        ciForms = icFormsCache;
        ciRenderForms('orig'); ciRenderForms('dest');
      } catch (e) {
        const err = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
        $('ciListaOrig').innerHTML = err; $('ciListaDest').innerHTML = err;
      }
    }

    // Fecha a cópia de integrações.
    function fecharCopiaIntegModal() { $('copiaIntegModal').classList.remove('on'); }

    // Lista formulários de um lado.
    function ciRenderForms(lado) {
      const orig = lado === 'orig';
      const q = norm($(orig ? 'ciBuscaOrig' : 'ciBuscaDest').value);
      const sel = orig ? ciOrig : ciDest;
      const outro = orig ? ciDest : ciOrig;   // não deixa escolher o mesmo dos dois lados
      const base = ciForms.filter(f => !outro || f.codFormulario !== outro.codFormulario);
      const lista = (q ? base.filter(f => norm(f.nome).includes(q) || String(f.codFormulario).includes(q)) : base).slice(0, 120);
      $(orig ? 'ciListaOrig' : 'ciListaDest').innerHTML = lista.length
        ? lista.map(f => {
          const on = sel && sel.codFormulario === f.codFormulario;
          return `
          <div style="padding:7px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer;${on ? 'background:var(--blue);color:#fff' : ''}"
            onclick="ciSelecionar('${lado}',${f.codFormulario})"
            onmouseover="if(!${on})this.style.background='var(--bg)'" onmouseout="if(!${on})this.style.background=''">
            <div style="font-weight:600">${esc(f.nome)}</div>
            <div style="font-size:11px;${on ? 'color:#e8e8e8' : 'color:var(--t3)'}">cód. ${f.codFormulario}</div>
          </div>`;
        }).join('')
        : '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum formulário encontrado.</div>';
    }

    // Escolhe origem ou destino.
    async function ciSelecionar(lado, codFormulario) {
      const f = ciForms.find(x => x.codFormulario === codFormulario);
      if (!f) return;
      if (lado === 'orig') { ciOrig = f; $('ciSelOrig').textContent = 'Origem: ' + f.nome + ' (cód. ' + f.codFormulario + ')'; }
      else { ciDest = f; $('ciSelDest').textContent = 'Destino: ' + f.nome + ' (cód. ' + f.codFormulario + ')'; }
      $('ciRelatorio').innerHTML = '';
      ciRenderForms('orig'); ciRenderForms('dest');
      if (ciOrig && ciDest) await ciCarregar();
    }

    // Lê integrações da origem, campos do destino e os nomes de integração que o
    // destino já possui (para bloquear sobrescrita).
    async function ciCarregar() {
      $('ciIntegWrap').style.display = '';
      $('ciStatus').textContent = '';
      // troca de origem/destino invalida qualquer correspondência já confirmada
      ciUltimoSel = []; ciNaoLocalizadosAtual = []; ciSugestoesIA = []; ciMapaManual = {};
      ciIaEsconder();
      $('ciInteg').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando integrações e campos...</div>';
      try {
        const rc = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + ciOrig.codFormulario);
        const camposOrigem = rc.ok ? extrairArray(await rc.json()) : [];
        ciCamposOrigem = camposOrigem;
        const extras = await coletarExtrasFormulario(ciOrig.codFormulario, camposOrigem);
        ciIntegracoes = extras.integracoes || [];

        const rd = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + ciDest.codFormulario);
        ciCamposDest = rd.ok ? extrairArray(await rd.json()) : [];

        const ri = await fetchRetry(ACTO + '/api/Integracao/pesquisarIntegracoesMapeamento?codFormulario=' + ciDest.codFormulario);
        ciNomesDest = new Set((ri.ok ? extrairArray(await ri.json()) : [])
          .map(m => String(m.nome || '').trim().toUpperCase()));

        ciRenderIntegracoes();
      } catch (e) {
        $('ciInteg').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }

    // Nome do campo da origem → campo do destino. Além do casamento por nome
    // igual, entram as correspondências que o usuário confirmou na sugestão da
    // IA (ciMapaManual) — por isso a cópia já cria o parâmetro certo.
    const ciIdPorNome = () => {
      const m = {};
      ciCamposDest.forEach(c => { m[String(c.nome || '').trim().toUpperCase()] = c.codFormularioCampo; });
      Object.assign(m, ciMapaManual);
      return m;
    };

    // Parâmetros cujo campo de origem não tem campo de mesmo nome no destino.
    function ciNaoLocalizados(integs, idPorNome) {
      const nk = s => String(s || '').trim().toUpperCase();
      const out = [];
      (integs || []).forEach(g => (g.parametros || []).forEach(p => {
        if (p.codFormularioCampo && !idPorNome[nk(p.campoNome)]) {
          out.push({ integracao: g.nome, campo: p.campoNome || ('#' + p.codFormularioCampo), parametro: p.parametroHttp || '—' });
        }
      }));
      return out;
    }

    // Lista integrações da origem.
    function ciRenderIntegracoes() {
      if (!ciIntegracoes.length) {
        $('ciInteg').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">O formulário de origem não tem integrações.</div>';
        ciIaEsconder();
        return;
      }
      const idPorNome = ciIdPorNome();
      const nk = s => String(s || '').trim().toUpperCase();
      $('ciInteg').innerHTML = ciIntegracoes.map((g, i) => {
        const existe = ciNomesDest.has(nk(g.nome));
        const faltando = [...new Set((g.parametros || [])
          .filter(p => p.codFormularioCampo && !idPorNome[nk(p.campoNome)])
          .map(p => p.campoNome || ('#' + p.codFormularioCampo)))];
        const aviso = existe
          ? '<div style="color:var(--warn,#b26b00);font-size:11px">Já existe no destino — não será copiada.</div>'
          : (faltando.length
            ? `<div style="color:var(--danger);font-size:11px">${faltando.length} campo(s) sem correspondência: ${esc(faltando.slice(0, 4).join(', '))}${faltando.length > 4 ? '…' : ''}</div>`
            : '');
        return `
        <label style="display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:${existe ? 'not-allowed' : 'pointer'};opacity:${existe ? '.55' : '1'}">
          <input type="checkbox" class="ci-chk" data-i="${i}" ${existe ? 'disabled' : 'checked'} onchange="ciIaAtualizarPainel()" style="accent-color:var(--blue);margin-top:2px">
          <div style="flex:1;min-width:0">
            <div style="font-weight:600">${esc(g.nome)}</div>
            <div style="color:var(--t3);font-size:11px">${(g.parametros || []).length} parâmetro(s)</div>
            ${aviso}
          </div>
        </label>`;
      }).join('');
      ciIaAtualizarPainel();
    }

    // Marca todas.
    function ciToggleTodos() {
      const on = $('ciMarcarTodos').checked;
      document.querySelectorAll('#ciInteg .ci-chk').forEach(c => { if (!c.disabled) c.checked = on; });
      ciIaAtualizarPainel();
    }

    // Integrações marcadas na lista (as que ainda não existem no destino).
    function ciSelecionadas() {
      return [...document.querySelectorAll('#ciInteg .ci-chk')]
        .filter(c => c.checked && !c.disabled)
        .map(c => ciIntegracoes[parseInt(c.dataset.i, 10)]);
    }

    // O que a IA tem para resolver: depois de uma cópia é o relatório dela;
    // antes, são os campos sem par nas integrações marcadas agora.
    function ciFaltantes() {
      return ciNaoLocalizadosAtual.length
        ? ciNaoLocalizadosAtual
        : ciNaoLocalizados(ciSelecionadas(), ciIdPorNome());
    }

    // Esconde sugestões.
    function ciIaEsconder() {
      $('ciIaPre').style.display = 'none';
      $('ciIaLista').style.display = 'none';
      $('ciIaAcoes').style.display = 'none';
      $('ciIaLista').innerHTML = '';
    }

    // Mostra o bloco de sugestão só quando há campo sem correspondência.
    function ciIaAtualizarPainel() {
      const faltam = ciFaltantes();
      const nomes = new Set(faltam.map(n => String(n.campo || '').trim().toUpperCase()));
      if (!nomes.size) { ciIaEsconder(); return; }
      $('ciIaPre').style.display = '';
      $('ciIaQtd').textContent = nomes.size;
    }

    // Copia as integrações marcadas.
    async function ciExecutar() {
      if (!ciOrig || !ciDest) { $('ciStatus').textContent = 'Selecione o formulário de origem e o de destino.'; return; }
      const sel = ciSelecionadas();
      if (!sel.length) { $('ciStatus').textContent = 'Selecione ao menos uma integração que ainda não exista no destino.'; return; }

      const idPorNome = ciIdPorNome();
      const naoLocalizados = ciNaoLocalizados(sel, idPorNome);
      $('ciBtnExec').disabled = true;
      try {
        showOv('Copiando integrações...');
        const res = await clonarIntegracoes(sel, ciDest.codFormulario, idPorNome);
        hideOv();
        // se o destino é o formulário aberto, a listagem de integrações reflete já
        if (typeof intCodForm === 'function' && intCodForm() === ciDest.codFormulario) {
          try { await intRecarregarListagem(); } catch (_) { /* modal de integrações fechado */ }
        }
        ciNomesDest = new Set([...ciNomesDest, ...sel.map(g => String(g.nome || '').trim().toUpperCase())]);
        ciRenderIntegracoes();
        ciUltimoSel = sel;
        ciNaoLocalizadosAtual = naoLocalizados;
        ciSugestoesIA = [];
        $('ciStatus').textContent = (res.falhas.length ? '⚠ Cópia concluída com falhas: ' : '✓ Cópia concluída com sucesso: ') +
          res.integ + ' integração(ões) e ' + res.integParams + ' parâmetro(s) criados em "' + ciDest.nome + '".' +
          (res.falhas.length ? ' Falhas (' + res.falhas.length + '): ' + res.falhas.join(' | ') : '');
        ciRenderRelatorio(naoLocalizados, res.falhas);
      } catch (e) {
        hideOv();
        $('ciStatus').textContent = '✗ Falha ao copiar integração(ões): ' + e.message;
      } finally {
        $('ciBtnExec').disabled = false;
      }
    }

    // Relatório final: campos que não foram localizados no destino + erros de API.
    function ciRenderRelatorio(naoLocalizados, falhas) {
      let html = '';
      if (naoLocalizados.length) {
        html += `
        <div class="prop-divider"></div>
        <span class="prop-label" style="display:block;margin-bottom:6px">Campos não localizados no destino (${naoLocalizados.length})</span>
        <div style="font-size:11px;color:var(--t3);margin-bottom:6px">
          Estes parâmetros não foram criados — não existe campo com o mesmo nome em "${esc(ciDest.nome)}".
          Use <strong>✨ Sugerir campos com IA</strong>, acima, para mapeá-los.
        </div>
        <div style="border:1px solid var(--bd);border-radius:var(--r);max-height:200px;overflow-y:auto">
          <table style="width:100%;border-collapse:collapse;font-size:11px">
            <thead><tr style="background:var(--bg)">
              <th style="text-align:left;padding:6px 8px">Integração</th>
              <th style="text-align:left;padding:6px 8px">Campo (nome na origem)</th>
              <th style="text-align:left;padding:6px 8px">Parâmetro</th>
            </tr></thead>
            <tbody>${naoLocalizados.map(n => `
              <tr style="border-top:1px solid var(--bd)">
                <td style="padding:6px 8px">${esc(n.integracao)}</td>
                <td style="padding:6px 8px;color:var(--danger);font-weight:600">${esc(n.campo)}</td>
                <td style="padding:6px 8px;color:var(--t3)">${esc(n.parametro)}</td>
              </tr>`).join('')}</tbody>
          </table>
        </div>`;
      } else {
        html += '<div style="font-size:11px;color:var(--ok,#1a7f37);margin-top:6px">Todos os campos foram localizados no destino.</div>';
      }
      if (falhas && falhas.length) {
        html += `
        <div class="prop-divider"></div>
        <span class="prop-label" style="display:block;margin-bottom:6px">Falhas (${falhas.length})</span>
        <div style="border:1px solid var(--bd);border-radius:var(--r);max-height:160px;overflow-y:auto;padding:8px 10px;font-size:11px;color:var(--danger)">
          ${falhas.map(f => '<div>' + esc(f) + '</div>').join('')}
        </div>`;
      }
      $('ciRelatorio').innerHTML = html;
      ciIaAtualizarPainel();
    }

    // ── SUGESTÃO DE CAMPOS (não localizados) VIA IA ──────────────────────────
    // Envia o nome de cada campo da ORIGEM que não achou par no destino, mais o
    // dicionário de campos do destino (nome, legenda, tipo). A IA sugere qual
    // campo do destino corresponde a cada um. Cada sugestão é VALIDADA contra
    // os campos reais do destino antes de aparecer — nome inventado é
    // descartado. Nada é gravado sem o usuário marcar e confirmar.
    const PROMPT_CI_CAMPOS = `Você configura formulários de serviços públicos (prefeituras) no sistema ACTO.

Um formulário de ORIGEM tem campos que não têm correspondente com o MESMO NOME
no formulário de DESTINO — mas o mesmo dado provavelmente existe lá com outro
nome (ex.: "TXT_CPF_INTERESSADO" na origem pode ser "TXT_CPF_CIDADAO" no
destino). Receberá os campos sem correspondência e o dicionário de campos do
destino (nome, legenda, tipo). Para cada campo sem correspondência, sugira o
campo do destino que representa o MESMO dado, se houver um candidato claro.

Regras da resposta (JSON, somente o array):
[{ "origem": "<nome exato do campo sem correspondência>",
   "destino": "<nome exato de um campo do dicionário do destino>",
   "motivo": "<uma frase curta em português explicando a correspondência>" }]

- Use SOMENTE nomes que constam no dicionário do destino.
- Se não houver candidato razoável para um campo, NÃO o inclua na resposta.
- Prefira campos de tipo compatível (texto com texto, data com data, etc.).
- Um mesmo campo do destino pode ser sugerido para no máximo um campo da origem.`;

    // Núcleo compartilhado pelos dois caminhos de cópia de integração: o modal
    // "Clonar de outro formulário" (destino = formulário aberto) e o "Copiar
    // Integrações entre Formulários" (destino escolhido). Recebe os NOMES de
    // campo da origem sem par e o dicionário do destino; devolve sugestões já
    // validadas contra os campos reais — nome inventado pela IA é descartado.
    // Não toca em DOM nem grava nada.
    async function iaCorrespondenciasCampos(faltantes, camposOrigem, camposDest, nomeDestino) {
      const nk = s => String(s || '').trim().toUpperCase();
      const camposOrigemPorNome = {};
      (camposOrigem || []).forEach(c => { camposOrigemPorNome[nk(c.nome)] = c; });

      // um registro por NOME de campo sem correspondência (uma integração pode
      // repetir o mesmo campo em vários parâmetros)
      const semCorrespPorNome = {};
      faltantes.forEach(n => {
        const co = camposOrigemPorNome[nk(n.campo)];
        if (!semCorrespPorNome[nk(n.campo)]) {
          semCorrespPorNome[nk(n.campo)] = {
            nome: n.campo, legenda: co?.legenda || '', tipo: tipoLabel(co?.codCampo),
          };
        }
      });
      const semCorresp = Object.values(semCorrespPorNome);
      if (!semCorresp.length) return { sugestoes: [], descartadas: [] };

      const insumo = {
        camposSemCorrespondencia: semCorresp,
        dicionarioDestino: (camposDest || []).map(c => ({
          nome: c.nome || '', legenda: c.legenda || '', tipo: tipoLabel(c.codCampo),
        })),
      };

      const resposta = await chamarIA(PROMPT_CI_CAMPOS + '\n\nDADOS:\n' + JSON.stringify(insumo));
      let brutas;
      try {
        const s = String(resposta || '').replace(/```(?:json)?/gi, '').trim();
        const i = s.indexOf('['), f = s.lastIndexOf(']');
        brutas = JSON.parse(s.slice(i, f + 1));
      } catch { throw new Error('A IA respondeu, mas sem JSON legível. Tente de novo.'); }
      if (!Array.isArray(brutas)) brutas = [];

      // Valida cada sugestão contra os campos REAIS do destino — a IA pode
      // inventar nome — e nunca deixa dois campos de origem apontarem para o
      // mesmo campo de destino (primeira sugestão vence).
      const destPorNome = {};
      (camposDest || []).forEach(c => { destPorNome[nk(c.nome)] = c; });
      const usados = new Set();
      const sugestoes = [], descartadas = [];
      for (const s of brutas) {
        const origemOk = semCorrespPorNome[nk(s.origem)];
        if (!origemOk) { descartadas.push('origem "' + (s.origem || '?') + '" não está na lista'); continue; }
        const destino = destPorNome[nk(s.destino)];
        if (!destino) { descartadas.push('destino "' + (s.destino || '?') + '" não existe em "' + (nomeDestino || 'destino') + '"'); continue; }
        if (usados.has(destino.codFormularioCampo)) { descartadas.push('destino "' + destino.nome + '" já sugerido para outro campo'); continue; }
        usados.add(destino.codFormularioCampo);
        sugestoes.push({
          origemNome: origemOk.nome, destinoCod: destino.codFormularioCampo,
          destinoNome: destino.nome, motivo: String(s.motivo || '').slice(0, 200),
        });
      }
      return { sugestoes, descartadas };
    }

    // HTML da lista de sugestões — uma linha por campo, com dropdown de TODOS os
    // campos do destino para o usuário trocar a escolha da IA. `pref` define as
    // classes (ci-ia / ic-ia / int-ent...) para cada modal ler as suas próprias
    // linhas. `opts.editavelOrigem` troca o nome fixo da origem por um campo de
    // texto editável (o usuário às vezes precisa acrescentar algo ao nome do
    // parâmetro); `opts.entradaSaida` acrescenta os checkboxes de Entrada/Saída
    // por linha. Sem `opts`, mantém o comportamento original (nome fixo, sem
    // entrada/saída) para quem já usa esta função.
    function iaCorrespHtml(sugestoes, descartadas, camposDest, pref, opts) {
      opts = opts || {};
      const opcoesDest = (camposDest || []).slice()
        .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
      // Marcar tudo Entrada/Saída de uma vez — evita clicar campo a campo numa
      // Entidade de Negócio com muitos campos antes de mandar gravar.
      const toolbarEntSaida = (opts.entradaSaida && sugestoes.length) ? `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--bd);background:var(--bg)">
          <span style="font-size:11px;color:var(--t3);margin-right:auto">Marcar todos os campos como:</span>
          <button type="button" class="btn-s" style="font-size:11px;padding:2px 8px" onclick="iaMarcarTudoEntSaida('${pref}',1,0)">Tudo Entrada</button>
          <button type="button" class="btn-s" style="font-size:11px;padding:2px 8px" onclick="iaMarcarTudoEntSaida('${pref}',0,1)">Tudo Sa&iacute;da</button>
        </div>` : '';
      // Filtro por nome — &uacute;til quando a entidade/integra&ccedil;&atilde;o tem muitos
      // campos. S&oacute; esconde linhas (n&atilde;o desmarca), pra n&atilde;o perder sele&ccedil;&atilde;o ao limpar.
      const toolbarFiltro = sugestoes.length > 1 ? `
        <div style="padding:6px 10px;border-bottom:1px solid var(--bd)">
          <input type="text" class="prop-input" placeholder="Filtrar por nome..." oninput="iaFiltrarLista('${pref}', this.value)" style="font-size:12px">
        </div>` : '';
      return toolbarFiltro + toolbarEntSaida + sugestoes.map((s, i) => `
        <div class="ia-corresp-row ${pref}-row" data-filtro="${esc(String(s.origemNome || '') + ' ' + String(s.motivo || ''))}" style="display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-bottom:1px solid var(--bd);font-size:12px">
          <div style="display:flex;flex-direction:column;gap:1px">
            <button type="button" class="btn-s" style="padding:0 4px;font-size:10px;line-height:1.5" title="Mover para cima" onclick="iaMoverLinha(this,-1)">&uarr;</button>
            <button type="button" class="btn-s" style="padding:0 4px;font-size:10px;line-height:1.5" title="Mover para baixo" onclick="iaMoverLinha(this,1)">&darr;</button>
          </div>
          <input type="checkbox" class="${pref}-chk" data-i="${i}" checked style="accent-color:var(--blue);margin-top:2px">
          <div style="flex:1;min-width:0">
            <div style="margin-bottom:4px;display:flex;align-items:center;gap:4px;flex-wrap:wrap">
              ${opts.editavelOrigem
          ? `<input type="text" class="prop-input ${pref}-origem" data-i="${i}" value="${esc(s.origemNome)}" style="width:170px;font-size:12px" title="Nome do parâmetro (origem) — edite se precisar acrescentar algo ao nome">`
          : `<strong>${esc(s.origemNome)}</strong>`}
              <span>(origem) &nbsp;→&nbsp;</span>
            </div>
            <select class="prop-select ${pref}-sel" data-i="${i}" style="width:100%;margin-bottom:4px">
              ${opcoesDest.map(c => `<option value="${c.codFormularioCampo}" ${c.codFormularioCampo === s.destinoCod ? 'selected' : ''}>${esc(c.nome)}${c.legenda ? ' — ' + esc(c.legenda) : ''}</option>`).join('')}
            </select>
            ${opts.entradaSaida ? `
            <div style="display:flex;gap:10px;margin-bottom:4px">
              <label style="font-size:11px;display:flex;align-items:center;gap:3px;cursor:pointer"><input type="checkbox" class="${pref}-entrada" data-i="${i}" checked style="accent-color:var(--blue)"> Entrada</label>
              <label style="font-size:11px;display:flex;align-items:center;gap:3px;cursor:pointer"><input type="checkbox" class="${pref}-saida" data-i="${i}" style="accent-color:var(--blue)"> Saída</label>
            </div>` : ''}
            ${s.motivo ? `<div style="color:var(--t3);font-size:11px">${esc(s.motivo)}</div>` : ''}
          </div>
        </div>`).join('')
        + (descartadas && descartadas.length
          ? `<div style="padding:8px 10px;font-size:11px;color:var(--warn,#b26b00)">Descartadas por validação: ${esc(descartadas.join('; '))}</div>`
          : '');
    }

    // Aplica Entrada/Saída em massa a todas as linhas de uma lista renderizada
    // com `entradaSaida: true` (o `pref` já é único por lista visível).
    function iaMarcarTudoEntSaida(pref, entrada, saida) {
      document.querySelectorAll('.' + pref + '-entrada').forEach(c => { c.checked = !!entrada; });
      document.querySelectorAll('.' + pref + '-saida').forEach(c => { c.checked = !!saida; });
    }

    // Esconde as linhas cujo nome de origem/motivo não contém o texto digitado.
    // Só afeta a exibição — o que já estava marcado continua marcado ao limpar.
    function iaFiltrarLista(pref, valor) {
      const q = String(valor || '').trim().toLowerCase();
      document.querySelectorAll('.' + pref + '-row').forEach(row => {
        const alvo = (row.dataset.filtro || '').toLowerCase();
        row.style.display = (!q || alvo.includes(q)) ? '' : 'none';
      });
    }

    // Reordena fisicamente a linha no DOM — como iaLinhasMarcadas/iaMapaMarcado
    // leem os checkboxes na ordem do documento, mover a linha aqui já muda a
    // ordem em que os campos são salvos (relevante pro `ordem` gravado no ACTO).
    function iaMoverLinha(btn, dir) {
      const row = btn.closest('.ia-corresp-row');
      if (!row) return;
      const vizinha = dir < 0 ? row.previousElementSibling : row.nextElementSibling;
      if (!vizinha || !vizinha.classList.contains('ia-corresp-row')) return;
      if (dir < 0) row.parentElement.insertBefore(row, vizinha);
      else row.parentElement.insertBefore(vizinha, row);
    }

    // Lê as linhas marcadas de uma lista de sugestões e devolve o mapa
    // NOME do campo de origem (maiúsculas) → codFormularioCampo escolhido.
    function iaMapaMarcado(idLista, pref, sugestoes) {
      const nk = s => String(s || '').trim().toUpperCase();
      const mapa = {};
      document.querySelectorAll('#' + idLista + ' .' + pref + '-chk').forEach(chk => {
        if (!chk.checked) return;
        const selEl = document.querySelector('#' + idLista + ' .' + pref + '-sel[data-i="' + chk.dataset.i + '"]');
        const s = sugestoes[parseInt(chk.dataset.i, 10)];
        if (s && selEl) mapa[nk(s.origemNome)] = parseInt(selEl.value, 10);
      });
      return mapa;
    }

    // Variante de iaMapaMarcado para listas renderizadas com
    // editavelOrigem/entradaSaida: devolve um item por linha marcada, já com o
    // nome de origem (editado ou não) e a Entrada/Saída escolhidos.
    function iaLinhasMarcadas(idLista, pref, sugestoes) {
      const linhas = [];
      document.querySelectorAll('#' + idLista + ' .' + pref + '-chk').forEach(chk => {
        if (!chk.checked) return;
        const i = chk.dataset.i;
        const selEl = document.querySelector('#' + idLista + ' .' + pref + '-sel[data-i="' + i + '"]');
        const origEl = document.querySelector('#' + idLista + ' .' + pref + '-origem[data-i="' + i + '"]');
        const entEl = document.querySelector('#' + idLista + ' .' + pref + '-entrada[data-i="' + i + '"]');
        const saiEl = document.querySelector('#' + idLista + ' .' + pref + '-saida[data-i="' + i + '"]');
        const s = sugestoes[parseInt(i, 10)];
        if (!s || !selEl) return;
        linhas.push({
          origemNome: origEl ? origEl.value.trim() : (s.origemNome || ''),
          codFormularioCampo: parseInt(selEl.value, 10),
          entrada: entEl ? (entEl.checked ? 1 : 0) : 1,
          saida: saiEl ? (saiEl.checked ? 1 : 0) : 0
        });
      });
      return linhas;
    }

    // IA sugere campos faltantes.
    async function ciSugerirIA() {
      if (ciIaRodando) return;
      if (!aiConfig.configurada) {
        $('ciStatus').textContent = 'Configure a chave de IA no Painel Administrativo do ACTO AI antes de usar as sugestões.';
        return;
      }
      const faltantes = ciFaltantes();
      if (!faltantes.length) {
        $('ciStatus').textContent = 'Não há campo sem correspondência para a IA resolver.';
        return;
      }
      ciIaRodando = true;
      const btn = $('ciIaBtn');
      btn.disabled = true;
      const txtOriginal = btn.textContent;
      // Aviso (não bloqueia, não trunca): formulário grande gera prompt maior.
      btn.textContent = (faltantes.length > 40 || ciCamposDest.length > 300)
        ? 'Consultando a IA (formulário grande, pode demorar mais)…'
        : 'Consultando a IA…';
      ciSugestoesIA = [];
      $('ciIaLista').style.display = 'none';
      $('ciIaAcoes').style.display = 'none';

      try {
        const r = await iaCorrespondenciasCampos(faltantes, ciCamposOrigem, ciCamposDest, ciDest.nome);
        ciSugestoesIA = r.sugestoes;
        ciIaRender(r.descartadas);
      } catch (e) {
        $('ciStatus').textContent = 'Erro na sugestão: ' + e.message;
      } finally {
        ciIaRodando = false;
        btn.disabled = false;
        btn.textContent = txtOriginal;
      }
    }

    // Desenha sugestões da IA.
    function ciIaRender(descartadas) {
      const el = $('ciIaLista');
      if (!ciSugestoesIA.length) {
        el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">A IA não encontrou correspondência para nenhum campo.'
          + (descartadas && descartadas.length ? '<br>Descartadas por validação: ' + esc(descartadas.join('; ')) : '') + '</div>';
        el.style.display = '';
        $('ciIaAcoes').style.display = 'none';
        return;
      }
      el.innerHTML = iaCorrespHtml(ciSugestoesIA, descartadas, ciCamposDest, 'ci-ia');
      el.style.display = '';
      $('ciIaAcoes').style.display = 'flex';
      // Antes da cópia as correspondências só alimentam o remapeamento; depois
      // dela, gravam parâmetro direto no ACTO. O rótulo diz qual é o caso.
      const posCopia = ciNaoLocalizadosAtual.length > 0;
      $('ciIaAplicarBtn').textContent = posCopia
        ? 'Gravar correspondências marcadas'
        : 'Usar correspondências marcadas';
      $('ciStatus').innerHTML = ciSugestoesIA.length + ' correspondência(s) sugerida(s). Revise, ajuste o campo se quiser e '
        + (posCopia ? 'grave.' : 'confirme — a cópia já usará esses campos.') + iaCustoHtml();
    }

    // Cria (se ainda não existir) ou reaproveita o codMapeamentoIntegracao de
    // uma integração já copiada no destino, e insere os parâmetros que agora
    // têm campo resolvido pela IA. Mesmo endpoint/formato de clonarIntegracoes.
    async function ciIaAplicar() {
      // NOME campo origem → codFormularioCampo destino (escolha final do usuário)
      const mapaConfirmado = iaMapaMarcado('ciIaLista', 'ci-ia', ciSugestoesIA);
      if (!Object.keys(mapaConfirmado).length) { $('ciStatus').textContent = 'Marque ao menos uma correspondência para usar.'; return; }
      const nk = s => String(s || '').trim().toUpperCase();

      // ANTES da cópia: nada é gravado no ACTO — as correspondências entram no
      // remapeamento (ciIdPorNome) e a cópia normal já cria o parâmetro certo.
      if (!ciNaoLocalizadosAtual.length) {
        Object.assign(ciMapaManual, mapaConfirmado);
        ciSugestoesIA = [];
        ciIaEsconder();
        ciRenderIntegracoes();          // avisos vermelhos somem dos campos resolvidos
        $('ciStatus').textContent = Object.keys(mapaConfirmado).length +
          ' correspondência(s) confirmada(s). Clique em "Copiar selecionadas" para criar as integrações com esses campos.';
        return;
      }

      $('ciIaAplicarBtn').disabled = true;
      try {
        showOv('Buscando integrações já criadas no destino...');
        const ri = await fetchRetry(ACTO + '/api/Integracao/pesquisarIntegracoesMapeamento?codFormulario=' + ciDest.codFormulario);
        const mapPorNome = {};
        (ri.ok ? extrairArray(await ri.json()) : []).forEach(m => { mapPorNome[nk(m.nome)] = m.codMapeamentoIntegracao; });

        let criados = 0;
        const falhas = [];
        for (const integ of ciUltimoSel) {
          let codMap = mapPorNome[nk(integ.nome)] || null;
          for (const pr of integ.parametros) {
            const campoDest = mapaConfirmado[nk(pr.campoNome)];
            if (!campoDest) continue;   // este parâmetro não tinha sugestão marcada
            const payload = {
              codIntegracao: integ.codIntegracao,
              codFormularioCampo: String(campoDest),
              parametroHttp: pr.parametroHttp || '',
              entrada: pr.entrada ? 1 : 0,
              saida: pr.saida ? 1 : 0,
              integracao: 1,
              codFormulario: String(ciDest.codFormulario),
              tipoArray: pr.tipoArray ? 1 : 0,
              parseValor: pr.parseValor ? 1 : 0,
              numerico: pr.numerico ? 1 : 0,
              obrigatorio: pr.obrigatorio ? 1 : 0,
              valorFixo: pr.valorFixo || '',
              codMapeamentoIntegracao: codMap,
              codMapeamentoParametro: null,
              nome: integ.nome,
              configValorEnvio: pr.configValorEnvio || '',
              tipoExecucao: integ.tipoExecucao ? 1 : 0,
              consultaLike: pr.consultaLike ? 1 : 0,
              gridVisivel: pr.gridVisivel ?? 1,
              vazioSobrescrever: pr.vazioSobrescrever ?? 0,
              ordem: pr.ordem || 1,
              tipoValor: pr.tipoValor ?? 1
            };
            if (pr.regra) payload.regra = pr.regra;
            try {
              const r = await fetchRetry(ACTO + '/api/Integracao/InserirMapeamentoParametro', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
              });
              const d = await r.json().catch(() => ({}));
              if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
              if (!codMap && d?.data?.codMapeamentoIntegracao) codMap = d.data.codMapeamentoIntegracao;
              criados++;
              await pausa(200);
            } catch (e) { falhas.push('integração "' + integ.nome + '" [' + (pr.parametroHttp || '?') + ']: ' + e.message); }
          }
        }
        hideOv();

        // remove da lista de não localizados os que acabaram de ser resolvidos
        ciNaoLocalizadosAtual = ciNaoLocalizadosAtual.filter(n => !mapaConfirmado[nk(n.campo)]);
        if (typeof intCodForm === 'function' && intCodForm() === ciDest.codFormulario) {
          try { await intRecarregarListagem(); } catch (_) { /* modal de integrações fechado */ }
        }
        ciSugestoesIA = [];
        ciIaEsconder();
        $('ciStatus').textContent = criados + ' parâmetro(s) criado(s) a partir das correspondências sugeridas.';
        ciRenderRelatorio(ciNaoLocalizadosAtual, falhas);
      } catch (e) {
        hideOv();
        $('ciStatus').textContent = 'Erro ao gravar: ' + e.message;
      } finally {
        $('ciIaAplicarBtn').disabled = false;
      }
    }

    // ── ENTIDADE COMPOSTA (fluxo) — parametrização da cópia nativa do ACTO ──
    // A entidade deste fluxo aberto é sempre a ORIGEM dos dados — o ACTO já
    // copia os campos dela para uma outra Entidade de Negócio (destino,
    // apontada pelo usuário) ao encerrar a OS; aqui só se decide QUAIS campos
    // são copiados. Sugestão automática por nome igual (via EntidadeComposta/
    // ObterPorEntidadeOrigem, cruzada contra os campos reais do destino) e,
    // para o resto, o mesmo núcleo de IA já usado nas outras telas de
    // correspondência.
    let ecCatalogo = [];
    let ecDestino = null, ecOrigem = null;
    let ecPares = [];          // campos({campoOrigem,campoDestino,configurado,codFormularioCampoOrigem}) do par atual
    let ecDestCampos = [];     // campos reais do destino ({campo,codFormularioCampo,existe,codCampo})
    let ecCamposOrigemIA = []; // campos da origem no formato esperado por iaCorrespondenciasCampos
    let ecCamposDestIA = [];   // idem, para os campos do destino
    let ecSugestoesAuto = [];
    let ecFaltantes = [];
    let ecJaConfigurados = [];
    let ecSugestoesIA = [];

    // Resolve o NOME técnico da Entidade de Negócio do fluxo aberto — mesmo
    // caminho usado pelo módulo Auditoria (Auditoria do catálogo): codFluxo →
    // Fluxo/Pesquisar (pega o codCatalogo do serviço) → Catalogo/ObterCatalogo
    // (traz entidadeNegocio já completo; a listagem do catálogo trunca em 64
    // caracteres, por isso o detalhe é sempre preferido). Sem heurística por
    // nome — é o mesmo dado que o ACTO grava para aquele catálogo.
    async function ecResolverEntidadeDoFluxo() {
      const codFluxo = parseInt(selFluxo?.codFluxo ?? selFluxo?.codigo, 10) || 0;
      if (!codFluxo) return '';
      try {
        const rf = await fetchRetry(ACTO + '/api/Fluxo/Pesquisar?codFluxo=' + codFluxo);
        const df = await rf.json().catch(() => ({}));
        const fx = df?.data || df || {};
        const serv = Array.isArray(fx.servicos) && fx.servicos[0] ? fx.servicos[0] : null;
        const codCatalogo = parseInt(serv?.codCatalogo, 10) || 0;
        if (!codCatalogo) return '';
        const rc = await fetchRetry(ACTO + '/api/Catalogo/ObterCatalogo?codCatalogo=' + codCatalogo);
        const dc = await rc.json().catch(() => ({}));
        const det = dc?.data !== undefined ? dc.data : dc;
        return String(det?.entidadeNegocio || '').trim();
      } catch (_) {
        return '';
      }
    }

    // Abre a entidade composta.
    async function abrirEntCompostaModal() {
      $('entCompostaModal').classList.add('on');
      ecDestino = null; ecOrigem = null;
      ecPares = []; ecDestCampos = []; ecCamposOrigemIA = []; ecCamposDestIA = [];
      ecEsconderResultado();
      $('ecStatus').textContent = 'Carregando catálogo de entidades...';
      $('ecDestSelect').innerHTML = '<option value="">Selecione a entidade...</option>';
      $('ecOrigSelect').innerHTML = '<option value="">Selecione a entidade...</option>';
      try {
        const r = await fetchRetry(ACTO + '/api/EntidadeNegocio/Obter?ativo=1&filtro=');
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        ecCatalogo = extrairArray(d)
          .slice()
          .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', { sensitivity: 'base' }));
        ecRenderSelects();
        // pré-seleciona a entidade deste serviço pelo codCatalogo do fluxo
        // aberto — não é heurística por nome, é o mesmo entidadeNegocio que o
        // ACTO grava para aquele catálogo (ver ecResolverEntidadeDoFluxo)
        const nomeEntidade = await ecResolverEntidadeDoFluxo();
        const alvo = norm(nomeEntidade);
        const auto = alvo ? (ecCatalogo.find(e => norm(e.nome) === alvo) || ecCatalogo.find(e => norm(e.entidadeCmb) === alvo)) : null;
        if (auto) { $('ecOrigSelect').value = String(auto.codEntidadeNegocio); await ecOrigemChange(); }
        $('ecStatus').textContent = ecCatalogo.length + ' entidade(s) de negócio encontrada(s).' +
          (auto ? ' Entidade deste serviço pré-selecionada automaticamente.'
            : (nomeEntidade ? ' Entidade "' + nomeEntidade + '" (deste serviço) não está no catálogo — selecione manualmente.' : ''));
      } catch (e) {
        $('ecStatus').textContent = 'Erro ao listar entidades: ' + e.message;
      }
    }

    // Fecha a entidade composta.
    function fecharEntCompostaModal() { $('entCompostaModal').classList.remove('on'); }

    // Preenche os seletores de entidade.
    function ecRenderSelects() {
      const opt = e => `<option value="${e.codEntidadeNegocio}">${esc(e.entidadeCmb || e.nome || ('#' + e.codEntidadeNegocio))}</option>`;
      const destSel = $('ecDestSelect'), origSel = $('ecOrigSelect');
      const destVal = destSel.value, origVal = origSel.value;
      destSel.innerHTML = '<option value="">Selecione a entidade...</option>' +
        ecCatalogo.filter(e => !ecOrigem || e.codEntidadeNegocio !== ecOrigem.codEntidadeNegocio).map(opt).join('');
      origSel.innerHTML = '<option value="">Selecione a entidade...</option>' +
        ecCatalogo.filter(e => !ecDestino || e.codEntidadeNegocio !== ecDestino.codEntidadeNegocio).map(opt).join('');
      destSel.value = destVal; origSel.value = origVal;
    }

    // Esconde o resultado.
    function ecEsconderResultado() {
      $('ecWrap').style.display = 'none';
      $('ecLista').innerHTML = '';
      $('ecAcoes').style.display = 'none';
      $('ecFaltWrap').style.display = 'none';
      $('ecIaLista').style.display = 'none';
      $('ecIaLista').innerHTML = '';
      $('ecIaAcoes').style.display = 'none';
      $('ecJaConfWrap').style.display = 'none';
      ecSugestoesAuto = []; ecFaltantes = []; ecJaConfigurados = []; ecSugestoesIA = [];
    }

    // Carrega campos da entidade de destino.
    async function ecDestinoChange() {
      const cod = parseInt($('ecDestSelect').value, 10) || 0;
      ecDestino = ecCatalogo.find(e => e.codEntidadeNegocio === cod) || null;
      ecRenderSelects();
      ecEsconderResultado();
      if (ecDestino && ecOrigem) await ecCarregar();
    }

    // Carrega campos da entidade de origem.
    async function ecOrigemChange() {
      const cod = parseInt($('ecOrigSelect').value, 10) || 0;
      ecOrigem = ecCatalogo.find(e => e.codEntidadeNegocio === cod) || null;
      ecRenderSelects();
      ecEsconderResultado();
      if (ecDestino && ecOrigem) await ecCarregar();
    }

    // Busca o casamento nativo do ACTO (mesmo nome) para o par origem→destino
    // e os campos reais do destino — quem sobrar sem par vai para a IA.
    async function ecCarregar() {
      $('ecStatus').textContent = 'Analisando campos...';
      $('ecWrap').style.display = '';
      $('ecLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando...</div>';
      try {
        const [rPares, rDestCampos, rCamposOrig, rCamposDest] = await Promise.all([
          fetchRetry(ACTO + '/api/EntidadeComposta/ObterPorEntidadeOrigem?codEntidadeNegocioDestino=' + ecDestino.codEntidadeNegocio + '&codEntidadeNegocioOrigem=' + ecOrigem.codEntidadeNegocio),
          fetchRetry(ACTO + '/api/EntidadeComposta/ObterCampoPorEntidadeDestino?codEntidadeNegocioDestino=' + ecDestino.codEntidadeNegocio + '&codEntidadeNegocioOrigem=' + ecOrigem.codEntidadeNegocio),
          fetchRetry(ACTO + '/api/EntidadeNegocio/ObterConfigCamposEntidadeNegocio?codEntidadeNegocio=' + ecOrigem.codEntidadeNegocio),
          fetchRetry(ACTO + '/api/EntidadeNegocio/ObterConfigCamposEntidadeNegocio?codEntidadeNegocio=' + ecDestino.codEntidadeNegocio)
        ]);
        const dPares = await rPares.json().catch(() => ({}));
        if (!rPares.ok || dPares?.result === false) throw new Error(dPares?.message || 'HTTP ' + rPares.status);
        ecPares = dPares?.data?.campos || [];

        const dDestCampos = await rDestCampos.json().catch(() => ({}));
        ecDestCampos = (rDestCampos.ok && dDestCampos?.result !== false) ? extrairArray(dDestCampos) : [];

        const nk = s => String(s || '').trim().toUpperCase();
        const dCamposOrig = rCamposOrig.ok ? await rCamposOrig.json().catch(() => ({})) : {};
        const camposOrigRaw = (rCamposOrig.ok && dCamposOrig?.result !== false) ? extrairArray(dCamposOrig) : [];
        ecCamposOrigemIA = camposOrigRaw.map(c => ({ nome: c.campo, legenda: c.legenda || c.descLegendaCampo || '', codCampo: c.codCampo }));
        const legOrigem = {};
        ecCamposOrigemIA.forEach(c => { legOrigem[nk(c.nome)] = c.legenda; });

        const dCamposDest = rCamposDest.ok ? await rCamposDest.json().catch(() => ({})) : {};
        const camposDestRaw = (rCamposDest.ok && dCamposDest?.result !== false) ? extrairArray(dCamposDest) : [];
        const legDestino = {};
        camposDestRaw.forEach(c => { legDestino[nk(c.campo)] = c.legenda || c.descLegendaCampo || ''; });

        const destPorNome = {};
        ecDestCampos.forEach(c => { destPorNome[nk(c.campo)] = c; });
        ecCamposDestIA = ecDestCampos.map(c => ({ nome: c.campo, codFormularioCampo: c.codFormularioCampo, codCampo: c.codCampo, legenda: legDestino[nk(c.campo)] || '' }));

        ecSugestoesAuto = []; ecFaltantes = []; ecJaConfigurados = [];
        ecPares.forEach(p => {
          if (p.configurado === 1) { ecJaConfigurados.push(p); return; }
          if (!p.campoOrigem) return;
          const candidato = destPorNome[nk(p.campoDestino)] || destPorNome[nk(p.campoOrigem)];
          if (candidato) {
            ecSugestoesAuto.push({
              campoOrigem: p.campoOrigem, campoDestino: candidato.campo,
              codFormularioCampoOrigem: p.codFormularioCampoOrigem,
              legendaOrigem: legOrigem[nk(p.campoOrigem)] || ''
            });
          } else {
            ecFaltantes.push({ campo: p.campoOrigem, legenda: legOrigem[nk(p.campoOrigem)] || '', codFormularioCampoOrigem: p.codFormularioCampoOrigem });
          }
        });

        ecRenderLista();
        $('ecStatus').textContent = ecSugestoesAuto.length + ' campo(s) com correspondência automática, ' +
          ecFaltantes.length + ' sem correspondência, ' + ecJaConfigurados.length + ' já configurado(s).';
      } catch (e) {
        $('ecStatus').textContent = 'Erro ao analisar entidades: ' + e.message;
        $('ecWrap').style.display = 'none';
      }
    }

    // Lista as sugestões de mapeamento.
    function ecRenderLista() {
      if (ecSugestoesAuto.length) {
        $('ecLista').innerHTML = ecSugestoesAuto.map((s, i) => `
          <label style="display:flex;align-items:flex-start;gap:8px;padding:7px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer">
            <input type="checkbox" class="ec-chk" data-i="${i}" checked style="accent-color:var(--blue);margin-top:2px">
            <div style="flex:1;min-width:0">
              <strong>${esc(s.campoOrigem)}</strong>${s.legendaOrigem ? ' <span style="color:var(--t3)">(' + esc(s.legendaOrigem) + ')</span>' : ''}
              &nbsp;→&nbsp; ${esc(s.campoDestino)}
            </div>
          </label>`).join('');
        $('ecAcoes').style.display = 'flex';
      } else {
        $('ecLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum campo com correspondência automática.</div>';
        $('ecAcoes').style.display = 'none';
      }
      if (ecFaltantes.length) {
        $('ecFaltQtd').textContent = ecFaltantes.length + ' campo(s) da entidade de origem sem correspondência no destino.';
        $('ecFaltWrap').style.display = '';
      } else {
        $('ecFaltWrap').style.display = 'none';
      }
      if (ecJaConfigurados.length) {
        $('ecJaConfQtd').textContent = ecJaConfigurados.length;
        $('ecJaConfLista').innerHTML = ecJaConfigurados.map(p => `<div style="padding:5px 8px;border-bottom:1px solid var(--bd)">${esc(p.campoOrigem)} &nbsp;→&nbsp; ${esc(p.campoDestino)}</div>`).join('');
        $('ecJaConfWrap').style.display = '';
      } else {
        $('ecJaConfWrap').style.display = 'none';
      }
    }

    // Grava um mapeamento de entidade composta.
    async function ecIncluir(campoOrigem, campoDestino, codFormularioCampoOrigem) {
      const payload = {
        codEntidadeOrigem: String(ecOrigem.codEntidadeNegocio),
        codEntidadeDestino: ecDestino.codEntidadeNegocio,
        campoOrigem, campoDestino,
        codFormularioCampoOrigem
      };
      const r = await fetchRetry(ACTO + '/api/EntidadeComposta/Incluir', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
    }

    // Grava os mapeamentos marcados.
    async function ecAplicar() {
      const marcados = [...document.querySelectorAll('#ecLista .ec-chk')]
        .filter(c => c.checked).map(c => ecSugestoesAuto[parseInt(c.dataset.i, 10)]);
      if (!marcados.length) { $('ecStatus').textContent = 'Marque ao menos um campo para salvar.'; return; }
      try {
        showOv('Salvando campos da entidade composta...');
        let falhas = 0, salvos = 0;
        for (const s of marcados) {
          try { await ecIncluir(s.campoOrigem, s.campoDestino, s.codFormularioCampoOrigem); salvos++; }
          catch (_) { falhas++; }
          await pausa(100);
        }
        await ecCarregar();
        hideOv();
        $('ecStatus').textContent = falhas
          ? salvos + ' campo(s) salvo(s); ' + falhas + ' falha(s).'
          : salvos + ' campo(s) salvo(s) na Entidade Composta.';
      } catch (e) {
        hideOv();
        $('ecStatus').textContent = 'Erro ao salvar: ' + e.message;
      }
    }

    // IA sugere o mapeamento.
    async function ecAskIA() {
      if (!aiConfig.configurada) {
        $('ecStatus').textContent = 'Configure a chave de IA no Painel Administrativo do ACTO AI antes de usar as sugestões.';
        return;
      }
      if (!ecFaltantes.length) return;
      const btn = $('ecIaBtn');
      btn.disabled = true;
      const txtOriginal = btn.textContent;
      btn.textContent = 'Consultando a IA...';
      try {
        const r = await iaCorrespondenciasCampos(ecFaltantes, ecCamposOrigemIA, ecCamposDestIA, ecDestino.nome || 'entidade de destino');
        ecSugestoesIA = r.sugestoes;
        const el = $('ecIaLista');
        if (!ecSugestoesIA.length) {
          el.innerHTML = '<div style="padding:8px 0;font-size:12px;color:var(--t3)">A IA não encontrou correspondência para nenhum campo.'
            + (r.descartadas.length ? '<br>Descartadas: ' + esc(r.descartadas.join('; ')) : '') + '</div>';
          el.style.display = '';
          $('ecIaAcoes').style.display = 'none';
          return;
        }
        el.innerHTML = iaCorrespHtml(ecSugestoesIA, r.descartadas, ecCamposDestIA, 'ec-ia');
        el.style.display = '';
        $('ecIaAcoes').style.display = 'flex';
      } catch (e) {
        $('ecStatus').textContent = 'Erro na sugestão de IA: ' + e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = txtOriginal;
      }
    }

    // Aplica o mapeamento da IA.
    async function ecIaAplicar() {
      const mapa = iaMapaMarcado('ecIaLista', 'ec-ia', ecSugestoesIA);   // NOME campo origem (upper) → codFormularioCampo do destino
      const qtd = Object.keys(mapa).length;
      if (!qtd) { $('ecStatus').textContent = 'Marque ao menos uma correspondência para usar.'; return; }
      const nk = s => String(s || '').trim().toUpperCase();
      const idPorNomeOrigem = {};
      ecFaltantes.forEach(f => { idPorNomeOrigem[nk(f.campo)] = f; });
      const destPorCod = {};
      ecDestCampos.forEach(c => { destPorCod[c.codFormularioCampo] = c; });
      try {
        showOv('Salvando correspondências confirmadas...');
        let falhas = 0, salvos = 0;
        for (const [campoUpper, codFormularioCampoDest] of Object.entries(mapa)) {
          const origemRef = idPorNomeOrigem[campoUpper];
          const destRef = destPorCod[codFormularioCampoDest];
          if (!origemRef || !destRef) continue;
          try { await ecIncluir(origemRef.campo, destRef.campo, origemRef.codFormularioCampoOrigem); salvos++; }
          catch (_) { falhas++; }
          await pausa(100);
        }
        await ecCarregar();
        hideOv();
        $('ecStatus').textContent = falhas
          ? salvos + ' campo(s) salvo(s) via IA; ' + falhas + ' falha(s).'
          : salvos + ' campo(s) salvo(s) a partir da correspondência da IA.';
        ecSugestoesIA = [];
        $('ecIaLista').style.display = 'none';
        $('ecIaAcoes').style.display = 'none';
      } catch (e) {
        hideOv();
        $('ecStatus').textContent = 'Erro ao salvar: ' + e.message;
      }
    }

