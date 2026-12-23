// Implantação IA · estruturas-etapa
// Estruturas (Administração, Execução, Acompanhamento) da etapa e cópia entre etapas/fluxos.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── ESTRUTURAS DA ETAPA (Administração / Execução / Acompanhamento) ────
    // O Etapa/Carregar devolve as coleções estruturasAdm, estruturasExe e
    // estruturasInteiroTeor (Acompanhamento). A chave InteiroTeor é a que os
    // snapshots reais dos módulos de Monitoração e Auditoria registram
    // (COLECOES_ETAPA / ROT_COLECAO); "estruturasCon" é só o nome interno do
    // front do ACTO (selecionarTipoEstrutura) e fica como alternativa.
    // A edição segue o mesmo caminho do vínculo de formulário: GET
    // Etapa/Carregar → altera as coleções → PUT Etapa/Atualizar.
    let esDetalheCache = {};        // codEtapa → resposta do Etapa/Carregar
    let esCtx = null;               // etapa aberta na modal
    let esDisponiveisCache = null;  // estruturas do cliente (ou união do fluxo)

    const ES_CHAVE_CON = det => Object.prototype.hasOwnProperty.call(det || {}, 'estruturasInteiroTeor')
      ? 'estruturasInteiroTeor'
      : (Object.prototype.hasOwnProperty.call(det || {}, 'estruturasCon') ? 'estruturasCon' : 'estruturasInteiroTeor');

    const esCodDe = e => String(e?.codEstrutura ?? e?.codigo ?? e?.cod ?? e?.nome ?? '');
    const esNomeDe = e => e?.nome || e?.descricao || ('estrutura ' + esCodDe(e));

    // Carrega (com cache) as estruturas vinculadas à etapa.
    async function esCarregarDetalhe(codEtapa, sequencia, force) {
      const fluxoId = selFluxo?.codFluxo || selFluxo?.codigo;
      if (force || !esDetalheCache[codEtapa]) {
        const r = await fetchRetry(ACTO + '/api/Etapa/Carregar?codEtapa=' + codEtapa + '&codFluxo=' + fluxoId + '&sequencia=' + (sequencia || 1));
        const d = await r.json();
        esDetalheCache[codEtapa] = d?.data || d || {};
      }
      return esDetalheCache[codEtapa];
    }

    // HTML do resumo das estruturas da etapa.
    function esResumoHtml(det, codEtapa, sequencia, nomeEtapa) {
      const grupo = (cls, rot, arr) => `<span class="est-grupo ${cls}" title="Estruturas de ${rot}"><b>${rot}</b>${
        (arr || []).length ? esc(arr.map(esNomeDe).join(', ')) : '<span class="est-nenhuma">nenhuma</span>'}</span>`;
      return '<span style="font-weight:700;color:var(--t3);text-transform:uppercase;font-size:10px;letter-spacing:.05em">Estruturas:</span> '
        + grupo('est-adm', 'Administração', det.estruturasAdm)
        + grupo('est-exe', 'Execução', det.estruturasExe)
        + grupo('est-con', 'Acompanhamento', det[ES_CHAVE_CON(det)])
        + ` <span class="est-grupo" title="Relatório PDF desta etapa" style="cursor:pointer" onclick="abrirEtapaPdfModal(${codEtapa}, ${sequencia || 1}, '${esc(String(nomeEtapa).replace(/'/g, ''))}')"><b>PDF</b>${
          Number(det.tipoPDF) === 1 ? 'ativo' : '<span class="est-nenhuma">desativado</span>'}</span>`
        + ` <span class="etapa-painel-btn" style="margin-left:8px" title="Editar as estruturas desta etapa"
             onclick="abrirEstruturasModal(${codEtapa}, ${sequencia || 1}, '${esc(String(nomeEtapa).replace(/'/g, ''))}')">✎ editar</span>`;
    }

    // Recarrega o resumo de estruturas de todas as etapas.
    async function carregarEstruturasDoPicker() {
      esDetalheCache = {};
      esDisponiveisCache = null;
      for (const et of (fluxoEtapasTodas || [])) {
        const el = document.getElementById('estEt-' + et.codEtapa);
        if (!el) continue;
        try {
          const det = await esCarregarDetalhe(et.codEtapa, et.sequencia);
          el.innerHTML = esResumoHtml(det, et.codEtapa, et.sequencia, et.nome);
        } catch (_) { el.textContent = ''; }
        await pausa(120);
      }
    }

    // estruturas cadastradas no cliente; se nenhum endpoint de listagem
    // responder, cai na união das estruturas já usadas nas etapas do fluxo
    async function esEstruturasDisponiveis() {
      if (esDisponiveisCache) return esDisponiveisCache;
      // apiEstrutura.listar() do ACTO é GET Estrutura/Pesquisar?estrutura= — o
      // parâmetro (mesmo vazio) faz parte da chamada. Sem ele a listagem não
      // vinha e a modal caía sempre no fallback, oferecendo apenas as estruturas
      // já usadas em alguma etapa do fluxo (quase sempre uma só).
      const candidatos = ['/api/Estrutura/Pesquisar?estrutura=', '/api/Estrutura/PesquisarEstruturas?estrutura=', '/api/Estrutura/PesquisarEstruturasPai'];
      for (const ep of candidatos) {
        try {
          const r = await fetch(ACTO + ep);
          if (!r.ok) continue;
          const arr = extrairArray(await r.json());
          if (arr.length) { esDisponiveisCache = arr; return arr; }
        } catch (_) { /* tenta o próximo */ }
      }
      const vistos = new Map();
      for (const et of (fluxoEtapasTodas || [])) {
        try {
          const det = await esCarregarDetalhe(et.codEtapa, et.sequencia);
          [det.estruturasAdm, det.estruturasExe, det[ES_CHAVE_CON(det)]].forEach(arr =>
            (arr || []).forEach(e => { const k = esCodDe(e); if (k && !vistos.has(k)) vistos.set(k, e); }));
        } catch (_) { /* segue com o que tem */ }
      }
      esDisponiveisCache = [...vistos.values()];
      return esDisponiveisCache;
    }

    // Desenha a lista de estruturas com as marcadas.
    function esRenderLista(elId, disponiveis, selecionadas) {
      const marcados = new Set((selecionadas || []).map(esCodDe));
      // estruturas da etapa que não estão na lista disponível entram no topo
      const extras = (selecionadas || []).filter(e => !disponiveis.some(d => esCodDe(d) === esCodDe(e)));
      const todos = [...extras, ...disponiveis];
      // data-busca alimenta o esFiltrarLista (nome + código, já normalizados)
      $(elId).innerHTML = todos.length
        ? todos.map(e => `<label data-busca="${esc(norm(esNomeDe(e) + ' ' + esCodDe(e)))}"><input type="checkbox" data-cod="${esc(esCodDe(e))}"
            ${marcados.has(esCodDe(e)) ? 'checked' : ''}> ${esc(esNomeDe(e))}</label>`).join('') +
          '<div class="es-vazio es-sem-filtro" style="display:none">Nenhuma estrutura com esse filtro.</div>'
        : '<div class="es-vazio">Nenhuma estrutura encontrada.</div>';
      $(elId).dataset.itens = JSON.stringify(todos);
    }

    // Esconde o que não casa em vez de re-renderizar: o checkbox continua no DOM,
    // então o que foi marcado antes do filtro segue valendo no esColetarSelecao.
    function esFiltrarLista(elId, termo) {
      const q = norm(termo || '').trim();
      const labels = [...$(elId).querySelectorAll('label')];
      let visiveis = 0;
      labels.forEach(l => {
        const casa = !q || (l.dataset.busca || '').includes(q);
        l.classList.toggle('es-off', !casa);
        if (casa) visiveis++;
      });
      const vazio = $(elId).querySelector('.es-sem-filtro');
      if (vazio) vazio.style.display = (labels.length && !visiveis) ? '' : 'none';
    }

    // Lê as estruturas marcadas na lista.
    function esColetarSelecao(elId) {
      const todos = JSON.parse($(elId).dataset.itens || '[]');
      const marcados = new Set([...$(elId).querySelectorAll('input:checked')].map(i => i.dataset.cod));
      return todos.filter(e => marcados.has(esCodDe(e)));
    }

    // Abre a janela de estruturas de uma etapa.
    async function abrirEstruturasModal(codEtapa, sequencia, nomeEtapa) {
      esCtx = { codEtapa, sequencia, nomeEtapa };
      $('esTitle').textContent = 'Estruturas da Etapa — ' + nomeEtapa;
      $('esStatus').textContent = '';
      $('esSalvarBtn').disabled = false;
      ['esListaAdm', 'esListaExe', 'esListaCon'].forEach(id => $(id).innerHTML = '<div class="es-vazio">Carregando...</div>');
      ['esBuscaAdm', 'esBuscaExe', 'esBuscaCon'].forEach(id => { const e = $(id); if (e) e.value = ''; });
      $('estruturasModal').classList.add('on');
      try {
        const det = await esCarregarDetalhe(codEtapa, sequencia, true);
        const disponiveis = await esEstruturasDisponiveis();
        esRenderLista('esListaAdm', disponiveis, det.estruturasAdm);
        esRenderLista('esListaExe', disponiveis, det.estruturasExe);
        esRenderLista('esListaCon', disponiveis, det[ES_CHAVE_CON(det)]);
      } catch (e) {
        $('esStatus').innerHTML = '<span style="color:var(--danger)">Erro ao carregar: ' + esc(e.message) + '</span>';
      }
    }
    // Fecha a janela de estruturas.
    function fecharEstruturasModal() { $('estruturasModal').classList.remove('on'); }

    // tipo do vínculo etapa↔estrutura, igual ao selecionarTipoEstrutura do
    // fluxoEtapaEstruturasController do ACTO
    const ES_TIPO = { esListaAdm: 1, esListaExe: 2, esListaCon: 3 };

    // Grava estruturas da etapa no ACTO.
    async function esEnviar(rota, corpo) {
      const r = await fetchRetry(ACTO + rota, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
      return d;
    }

    // O ACTO não grava estrutura pelo Etapa/Atualizar (que ignora as coleções e
    // por isso a edição parecia salvar sem efeito): o vínculo é incremental —
    // PUT Etapa/AtualizarEstruturas com o array do que ENTROU e PUT
    // Etapa/ExcluirEstrutura, um a um, para o que SAIU (apiEtapa do bundle).
    async function esSalvar() {
      if (!esCtx) return;
      $('esSalvarBtn').disabled = true;
      $('esStatus').innerHTML = '<span style="color:var(--blue)">Salvando estruturas...</span>';
      try {
        const codFluxo = selFluxo?.codFluxo || selFluxo?.codigo;
        const det = await esCarregarDetalhe(esCtx.codEtapa, esCtx.sequencia, true);
        const incluir = [], excluir = [];
        [['esListaAdm', 'estruturasAdm'], ['esListaExe', 'estruturasExe'], ['esListaCon', ES_CHAVE_CON(det)]]
          .forEach(([elId, chave]) => {
            const tipo = ES_TIPO[elId];
            const antes = det[chave] || [];
            const depois = esColetarSelecao(elId);
            const codsAntes = new Set(antes.map(esCodDe));
            const codsDepois = new Set(depois.map(esCodDe));
            // objeto do construirEstrutura do ACTO
            depois.filter(e => !codsAntes.has(esCodDe(e))).forEach(e => incluir.push({
              codFluxo,
              codEtapa: esCtx.codEtapa,
              codEstrutura: Number(e.codEstrutura ?? e.codigo ?? e.cod) || 0,
              nome: e.nome || '',
              descricao: e.descricao || '',
              tipo,
              condicoes: null,
              condicaoDesc: 'Não',
              flgBeneficiario: e.flgBeneficiario || 0
            }));
            antes.filter(e => !codsDepois.has(esCodDe(e))).forEach(e => excluir.push({
              ...e,
              codFluxo: e.codFluxo || codFluxo,
              codEtapa: e.codEtapa || esCtx.codEtapa,
              tipo: e.tipo || tipo
            }));
          });
        if (!incluir.length && !excluir.length) { fecharEstruturasModal(); return; }
        if (incluir.some(e => !e.codEstrutura)) {
          throw new Error('Estrutura sem código na listagem — não é possível vincular.');
        }
        // invalida ANTES de gravar: se a exclusão falhar no meio do lote, parte
        // já foi aplicada no ACTO e o detalhe em cache passaria a mentir sobre o
        // que existe lá (a modal reabriria oferecendo remover o que já saiu)
        delete esDetalheCache[esCtx.codEtapa];
        for (const e of excluir) {
          await esEnviar('/api/Etapa/ExcluirEstrutura', e);
          await pausa(120);
        }
        if (incluir.length) await esEnviar('/api/Etapa/AtualizarEstruturas', incluir);
        const novo = await esCarregarDetalhe(esCtx.codEtapa, esCtx.sequencia, true);
        const el = document.getElementById('estEt-' + esCtx.codEtapa);
        if (el) el.innerHTML = esResumoHtml(novo, esCtx.codEtapa, esCtx.sequencia, esCtx.nomeEtapa);

        // confere no próprio ACTO se o vínculo entrou/saiu — o endpoint pode
        // responder 200 e ignorar o item; sem esta checagem o usuário fechava a
        // modal achando que tinha salvo
        const colecaoDoTipo = { 1: novo.estruturasAdm, 2: novo.estruturasExe, 3: novo[ES_CHAVE_CON(novo)] };
        const codsDoTipo = t => new Set((colecaoDoTipo[t] || []).map(esCodDe));
        const pendentes = [
          ...incluir.filter(e => !codsDoTipo(e.tipo).has(String(e.codEstrutura))).map(e => e.nome || e.codEstrutura),
          ...excluir.filter(e => codsDoTipo(e.tipo).has(esCodDe(e))).map(e => esNomeDe(e))
        ];
        if (pendentes.length) {
          $('esStatus').innerHTML = '<span style="color:var(--danger)">O ACTO não aplicou: ' +
            esc([...new Set(pendentes)].join(', ')) +
            '. Tente salvar de novo; se repetir, confira o vínculo na tela de etapa do ACTO.</span>';
          $('esSalvarBtn').disabled = false;
          return;
        }
        fecharEstruturasModal();
      } catch (e) {
        $('esStatus').innerHTML = '<span style="color:var(--danger)">Erro ao salvar: ' + esc(e.message) + '</span>';
        $('esSalvarBtn').disabled = false;
      }
    }

    // ===ESTRUTURAS-CLONE-INICIO=== (marcador p/ extração em t_estruturas_clone.js — não remover)
    // ── CLONAGEM DE ESTRUTURAS (com condições) ──────────────────────────────
    // Portado do Editor de Formulários com IA. Aqui alimenta o botão "Copiar
    // estruturas…" do Editor de Fluxo, que copia de OUTRO fluxo deste cliente
    // ou de uma etapa DESTE fluxo para outras etapas dele.
    // codEstrutura é um cadastro do CLIENTE (Estrutura/Pesquisar), não do
    // fluxo — origem e destino ficam sempre no mesmo cliente, então a
    // estrutura em si já existe; só o VÍNCULO com a etapa (e a condição, se
    // o usuário pedir) precisa ser recriado.
    const nkTxt = s => String(s || '').trim().toUpperCase();

    // campos do formulário no formato "configMode" (o mesmo que
    // Formulario/PesquisarCampos?configMode=true devolve) — é o formato que o
    // objeto "campo" do payload de Etapa/AdicionarCondicaoEtapa espera.
    const estCamposConfigModeCache = {};
    // Lê os campos do formulário no modo de configuração.
    async function estCamposConfigMode(codFormulario) {
      const cliente = paramClientes[activeClientIdx]?.id ?? paramClientes[activeClientIdx]?.valor ?? '';
      const chave = activeEnvKey + ':' + cliente + ':' + codFormulario;
      if (!estCamposConfigModeCache[chave]) {
        const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCampos?codFormulario=' + codFormulario + '&configMode=true');
        const d = await r.json().catch(() => ({}));
        const raw = d?.data ?? d ?? [];
        if (!r.ok || d?.result === false) throw new Error(d?.message || ('HTTP ' + r.status));
        estCamposConfigModeCache[chave] = Array.isArray(raw) ? raw : (raw.camposformulario || extrairArray(raw));
        const chaves = Object.keys(estCamposConfigModeCache);
        if (chaves.length > 200) delete estCamposConfigModeCache[chaves[0]];
      }
      return estCamposConfigModeCache[chave];
    }

    // Remapeia o valor de uma condição pela DESCRIÇÃO da opção (reusa
    // opcoesDoCampo, o mesmo cache do remapeamento de invisibilidades): os IDs
    // de opção mudam quando o campo é outro, a descrição não.
    // TEXTBOX/CHECKBOX (e qualquer campo sem domínio) NUNCA passam por esse
    // remapeamento — no bundle do ACTO (definirValorDescricao, app172.js) só
    // os tipos de domínio 5/7/29 (rádio/combo/checklist) buscam descrição; o
    // "default" apenas ecoa o valor literal digitado.
    async function remapearValorPorDescricao(codFormularioCampoDestino, valorOrigem, valorDescricao, falhas, contexto, tipoCampo) {
      const codCampo = Number(tipoCampo?.codCampo);
      const tipo = String(tipoCampo?.tipo ?? tipoCampo ?? '').trim().toUpperCase();
      const ehTextbox = codCampo === 2 || tipo === 'TEXTBOX';
      if (ehTextbox) return valorOrigem;
      const ehCheckbox = codCampo === 4 || tipo === 'CHECKBOX';
      if (ehCheckbox) return valorOrigem;
      const ehDominio = [5, 7, 29].includes(codCampo) ||
        ['RADIO', 'COMBOBOX', 'CHECKLIST'].includes(tipo);
      if (!ehDominio || String(valorOrigem) === '-1') return valorOrigem;
      if (!valorDescricao) {
        throw new Error(contexto + ': condição de domínio sem descrição da opção de origem');
      }
      const opcoes = await opcoesDoCampo(codFormularioCampoDestino);
      if (!opcoes.length) {
        throw new Error(contexto + ': opções do campo de domínio destino não foram carregadas');
      }
      const alvo = String(valorDescricao).trim().toUpperCase();
      const hit = opcoes.find(o => String(o.descricao ?? o.nome ?? '').trim().toUpperCase() === alvo);
      if (!hit) {
        throw new Error(contexto + ': opção "' + valorDescricao + '" não existe no campo destino');
      }
      return String(hit.id ?? valorOrigem);
    }

    // Recria UMA estrutura (vínculo etapa↔estrutura) no destino e, se houver
    // condições na origem E opcoes.replicarCondicoes !== false, remapeia cada
    // uma para o campo do formulário destino (por nome) e aplica via
    // Etapa/AdicionarCondicaoEtapa — UMA condição por chamada, nunca a lista
    // acumulada (salvarCondicao do bundle do ACTO manda só a condição nova;
    // reenviar as já gravadas as duplica, porque o item acumulado não carrega
    // codCondicao).
    // resolverEtapaCampo(condOrigem) → Promise<{codEtapa, nomeEtapa, codFormulario, campos} | null>
    //   "campos" é o array (estCamposConfigMode) do formulário destino da etapa
    //   de onde vem o campo referenciado pela condição — pode ser diferente
    //   da etapa da própria estrutura.
    // onCondProgress(feitas, total) — opcional, chamado após cada condição gravada.
    async function estruturaClonarUma(estOrigem, destino, resolverEtapaCampo, falhas, onCondProgress, opcoes) {
      const { codFluxo, codEtapa, tipo } = destino;
      const sequencia = destino.sequencia || 1;
      const codEstrutura = Number(estOrigem.codEstrutura ?? estOrigem.codigo) || 0;
      if (!codEstrutura) throw new Error('estrutura sem código na origem');
      const replicarCondicoes = !(opcoes && opcoes.replicarCondicoes === false);
      const condsTodas = Array.isArray(estOrigem.condicoes) ? estOrigem.condicoes : [];
      const condsOrigem = replicarCondicoes ? condsTodas : [];
      const preparadas = [];
      for (const cond of condsOrigem) {
        const alvo = await resolverEtapaCampo(cond);
        if (!alvo) {
          throw new Error('condição de "' + (cond.nomeCampo || '?') +
            '" sem etapa/formulário correspondente no destino');
        }
        const campoNovo = (alvo.campos || []).find(c => nkTxt(c.nome) === nkTxt(cond.nomeCampo));
        if (!campoNovo) {
          throw new Error('campo "' + (cond.nomeCampo || '?') +
            '" não encontrado no formulário da etapa destino "' + (alvo.nomeEtapa || alvo.codEtapa) + '"');
        }
        const valorNovo = await remapearValorPorDescricao(
          campoNovo.codFormularioCampo, cond.valor, cond.valorDescricao, falhas,
          'estrutura "' + (estOrigem.nome || codEstrutura) + '"', campoNovo);
        const valorDescricaoNova = (Number(campoNovo.codCampo) === 2 ||
          String(campoNovo.tipo || '').trim().toUpperCase() === 'TEXTBOX')
          ? String(valorNovo)
          : (cond.valorDescricao || '');
        const condNova = {
          codEtapa: alvo.codEtapa, codFormulario: alvo.codFormulario,
          codFormularioCampo: campoNovo.codFormularioCampo, valor: valorNovo,
          nomeEtapa: alvo.nomeEtapa, nomeCampo: cond.nomeCampo || campoNovo.nome,
          codDomProcesso: campoNovo.codFormularioCampo,
          valorDescricao: valorDescricaoNova
        };
        preparadas.push({ alvo, campoNovo, valorNovo, condNova });
      }

      // Só cria o vínculo depois de provar que TODAS as condições podem ser
      // remapeadas — uma referência ausente não deixa uma estrutura vinculada
      // sem as condições que definiam seu comportamento.
      const vinculo = {
        codFluxo, codEtapa, codEstrutura,
        nome: estOrigem.nome || '', descricao: estOrigem.descricao || estOrigem.nome || '',
        tipo, condicoes: null, condicaoDesc: 'Não',
        flgBeneficiario: estOrigem.flgBeneficiario || 0
      };
      await esEnviar('/api/Etapa/AtualizarEstruturas', [vinculo]);

      const esEnviarCondicaoUmaVez = async payload => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 30000);
        let r;
        try {
          r = await fetch(ACTO + '/api/Etapa/AdicionarCondicaoEtapa', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: ctrl.signal
          });
        } catch (e) {
          if (e.name === 'AbortError') throw new Error('O ACTO não respondeu em 30s.');
          throw e;
        } finally {
          clearTimeout(timer);
        }
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        return d;
      };
      const obterVinculo = async () => {
        const conferir = await fetchRetry(ACTO + '/api/Etapa/Carregar?codEtapa=' +
          codEtapa + '&codFluxo=' + codFluxo + '&sequencia=' + sequencia);
        const conferirJson = await conferir.json().catch(() => ({}));
        if (!conferir.ok || conferirJson?.result === false) {
          throw new Error(conferirJson?.message || ('HTTP ' + conferir.status));
        }
        const detalheDestino = conferirJson?.data || conferirJson || {};
        const grupoDestino = Number(tipo) === 1
          ? (detalheDestino.estruturasAdm || [])
          : (Number(tipo) === 2
            ? (detalheDestino.estruturasExe || [])
            : (detalheDestino[ES_CHAVE_CON(detalheDestino)] || []));
        return grupoDestino.find(item =>
          Number(item.codEstrutura ?? item.codigo) === codEstrutura) || null;
      };
      let vinculoConfirmado;
      try {
        vinculoConfirmado = await obterVinculo();
      } catch (e) {
        throw new Error('não foi possível confirmar o vínculo criado (' + e.message +
          '). Confira a etapa destino antes de tentar novamente; a gravação pode ter sido aplicada.');
      }
      if (!vinculoConfirmado) {
        throw new Error('o ACTO respondeu sucesso, mas não vinculou a estrutura à etapa destino');
      }
      if (preparadas.length && (vinculoConfirmado.condicoes || []).length) {
        throw new Error('o vínculo recebeu condições de outra execução e não será alterado');
      }

      let feitas = 0;
      const codCondicoesConfirmadas = new Set();
      for (const preparada of preparadas) {
        const { alvo, campoNovo, valorNovo, condNova } = preparada;
        const payload = {
          codFluxo, codEtapa, codEstrutura, tipo,
          nome: estOrigem.nome || '', descricao: estOrigem.descricao || estOrigem.nome || '',
          condicoes: [condNova],
          codCliente: 0, flgBeneficiario: estOrigem.flgBeneficiario || 0,
          condicaoDesc: 'Não', flgServicoAgrupado: estOrigem.flgServicoAgrupado || 0,
          flgGerarPdf: estOrigem.flgGerarPdf || 0,
          id: codEtapa + '-' + codEstrutura + '-' + tipo,
          idGerarPdf: 'pdf-' + codEtapa + '-' + codEstrutura + '-' + tipo,
          codUsuario: 0,
          etapa: { codFormulario: alvo.codFormulario, codEtapa: alvo.codEtapa, nome: alvo.nomeEtapa },
          campo: campoNovo,
          codFormulario: alvo.codFormulario,
          valor: valorNovo
        };
        try {
          const resp = await esEnviarCondicaoUmaVez(payload);
          const codCondicao = Number(resp?.data?.codCondicao);
          if (!(codCondicao > 0)) {
            throw new Error('o ACTO não devolveu o código da condição criada');
          }
          condNova.codCondicao = codCondicao;
          codCondicoesConfirmadas.add(codCondicao);
          feitas++;
          if (typeof onCondProgress === 'function') onCondProgress(feitas, preparadas.length);
          await pausa(150);
        } catch (e) {
          const detalhe = 'condição "' + (condNova.nomeCampo || '?') +
            '" não foi gravada após ' + feitas + '/' + preparadas.length + ' condição(ões) (' + e.message + ')';
          let atual;
          try {
            atual = await obterVinculo();
          } catch (confirmacaoErro) {
            throw new Error(detalhe + '; não foi possível conferir o resultado (' +
              confirmacaoErro.message + '). Confira a etapa destino antes de tentar novamente.');
          }
          const candidatas = (atual?.condicoes || []).filter(cond =>
            Number(cond.codEtapa) === Number(condNova.codEtapa) &&
            Number(cond.codFormularioCampo) === Number(condNova.codFormularioCampo) &&
            String(cond.valor ?? '') === String(condNova.valor ?? '') &&
            Number(cond.codCondicao) > 0 &&
            !codCondicoesConfirmadas.has(Number(cond.codCondicao)));
          if (candidatas.length === 1) {
            const reconciliada = candidatas[0];
            condNova.codCondicao = Number(reconciliada.codCondicao);
            codCondicoesConfirmadas.add(condNova.codCondicao);
            feitas++;
            if (typeof onCondProgress === 'function') onCondProgress(feitas, preparadas.length);
            await pausa(150);
            continue;
          }
          throw new Error(detalhe + '; a estrutura ficou vinculada parcialmente, com ' +
            feitas + '/' + preparadas.length + ' condição(ões) confirmada(s). ' +
            'Revise ou remova o vínculo na etapa destino antes de tentar novamente.');
        }
      }
      return {
        condicoes: feitas,
        condicoesTotal: condsTodas.length,
        condicoesIgnoradas: replicarCondicoes ? 0 : condsTodas.length
      };
    }

    // Lê estruturasAdm/estruturasExe/estruturasCon (com condições) de cada
    // etapa de um fluxo. onProgress(feitas, total) opcional; continuar() —
    // predicado de cancelamento checado entre as leituras.
    async function coletarEstruturasFluxo(fluxoId, onProgress, continuar) {
      const ets = (await etapasDoFluxo(fluxoId)).filter(e => e.codEtapa > 0);
      const nomePorCodEtapa = {};
      const etapaPorCodEtapa = {};
      ets.forEach(e => {
        nomePorCodEtapa[String(e.codEtapa)] = e.nome;
        etapaPorCodEtapa[String(e.codEtapa)] = e;
      });
      const porEtapa = [];
      let lidas = 0;
      const cancelar = () => {
        const cancelada = new Error('leitura cancelada');
        cancelada.cesCancelada = true;
        return cancelada;
      };
      for (const et of ets) {
        if (typeof continuar === 'function' && !continuar()) throw cancelar();
        try {
          const r = await fetchRetry(ACTO + '/api/Etapa/Carregar?codEtapa=' + et.codEtapa + '&codFluxo=' + fluxoId + '&sequencia=' + (et.sequencia || 1));
          const d = await r.json().catch(() => ({}));
          if (typeof continuar === 'function' && !continuar()) throw cancelar();
          if (!r.ok || d?.result === false) {
            throw new Error(d?.message || ('HTTP ' + r.status));
          }
          const det = d?.data || d || {};
          const grupos = { adm: det.estruturasAdm || [], exe: det.estruturasExe || [], con: det[ES_CHAVE_CON(det)] || [] };
          if (grupos.adm.length || grupos.exe.length || grupos.con.length) {
            porEtapa.push({ codEtapa: et.codEtapa, nomeEtapa: et.nome, sequencia: et.sequencia, grupos });
          }
        } catch (e) {
          if (e.cesCancelada) throw e;
          throw new Error('não foi possível ler as estruturas da etapa "' +
            (et.nome || et.codEtapa) + '" (' + e.message + ')');
        }
        lidas++;
        if (typeof onProgress === 'function') onProgress(lidas, ets.length);
        await pausa(100);
      }
      return { porEtapa, nomePorCodEtapa, etapaPorCodEtapa };
    }

    // Surface 1: recria no fluxo NOVO as estruturas lidas do fluxo origem —
    // etapas casadas por NOME (mesma convenção de clonarAcoesNoDestino/
    // clonarAlertasEventos) e campos das condições remapeados por
    // codFormulario de origem → novo (mapFormCod) e depois por NOME do campo.
    // onProgress(feitas, total) — opcional, progresso determinado das GRAVAÇÕES
    // (uma por estrutura vinculada com sucesso ou com falha registrada).
    async function clonarEstruturasNoDestino(coleta, novoCodFluxo, mapFormCod, onProgress) {
      const etsNovas = (await etapasDoFluxo(novoCodFluxo)).filter(e => e.codEtapa > 0);
      const novasPorSequencia = {}, novasPorNome = {}, nomeEtapaPorCodNovo = {};
      etsNovas.forEach(e => {
        if (e.sequencia != null) novasPorSequencia[String(e.sequencia)] = e;
        const chaveNome = nkTxt(e.nome);
        if (!novasPorNome[chaveNome]) novasPorNome[chaveNome] = [];
        novasPorNome[chaveNome].push(e);
        nomeEtapaPorCodNovo[String(e.codEtapa)] = e.nome;
      });
      const etapaDestinoDaOrigem = etOrigem => {
        if (!etOrigem) return null;
        if (etOrigem.sequencia != null && novasPorSequencia[String(etOrigem.sequencia)]) {
          return novasPorSequencia[String(etOrigem.sequencia)];
        }
        const peloNome = novasPorNome[nkTxt(etOrigem.nome || etOrigem.nomeEtapa)] || [];
        return peloNome.length === 1 ? peloNome[0] : null;
      };
      const camposCache = {};
      const camposDe = async (codFormulario) => {
        if (!camposCache[codFormulario]) camposCache[codFormulario] = await estCamposConfigMode(codFormulario);
        return camposCache[codFormulario];
      };

      const totalEstimado = coleta.porEtapa.reduce((acc, et) =>
        acc + (et.grupos.adm.length || 0) + (et.grupos.exe.length || 0) + (et.grupos.con.length || 0), 0);
      let ok = 0, total = 0, okCondicoes = 0;
      const falhas = [];
      for (const etOrig of coleta.porEtapa) {
        const etapaNova = etapaDestinoDaOrigem(etOrig);
        const codEtapaNova = etapaNova?.codEtapa;
        const qtdEtapa = (etOrig.grupos.adm.length || 0) + (etOrig.grupos.exe.length || 0) + (etOrig.grupos.con.length || 0);
        if (!codEtapaNova) {
          total += qtdEtapa;
          falhas.push('etapa "' + etOrig.nomeEtapa + '": não encontrada no destino (' + qtdEtapa + ' estrutura(s) não copiadas)');
          if (typeof onProgress === 'function') onProgress(total, totalEstimado);
          continue;
        }
        for (const [grpKey, tipo] of [['adm', 1], ['exe', 2], ['con', 3]]) {
          for (const est of (etOrig.grupos[grpKey] || [])) {
            total++;
            try {
              const resolver = async (cond) => {
                const etapaOrigemCampo = coleta.etapaPorCodEtapa[String(cond.codEtapa)];
                const etapaNovaCampo = etapaDestinoDaOrigem(etapaOrigemCampo);
                const codEtNova = etapaNovaCampo?.codEtapa;
                const novoForm = mapFormCod[String(cond.codFormulario)];
                if (!codEtNova || !novoForm) return null;
                const campos = await camposDe(novoForm);
                return {
                  codEtapa: codEtNova,
                  nomeEtapa: nomeEtapaPorCodNovo[String(codEtNova)] || etapaOrigemCampo?.nome,
                  codFormulario: novoForm,
                  campos
                };
              };
              const r = await pgItem('Estrutura ' + total + '/' + totalEstimado + ' — ' + (est.nome || '?'),
                () => estruturaClonarUma(est,
                  { codFluxo: novoCodFluxo, codEtapa: codEtapaNova, sequencia: etapaNova.sequencia, tipo }, resolver, falhas),
                { peso: 2 });
              ok++;
              okCondicoes += r.condicoes;
            } catch (e) {
              if (e.pgParada) throw e;
              falhas.push('estrutura "' + (est.nome || '?') + '" (' + etOrig.nomeEtapa + '): ' + e.message);
            }
            if (typeof onProgress === 'function') onProgress(total, totalEstimado);
            await pausa(150);
          }
        }
      }
      return { ok, total, okCondicoes, falhas };
    }

    // ── Botão "Copiar estruturas…" no EDITOR DE FLUXO (picker-toolbar).
    // Assistente em DOIS PASSOS, com confirmação explícita entre eles:
    //   1. escolhe a origem — outro fluxo do mesmo cliente (allFluxos) OU o
    //      próprio fluxo aberto — e marca, para cada etapa de origem, UMA OU
    //      MAIS etapas de destino. Vindo de outro fluxo, a sugestão é por nome
    //      (1 correspondência = pré-marcada; ambígua/sem par fica em vermelho e
    //      nunca é escolhida sozinha). Vindo do mesmo fluxo nada é pré-marcado:
    //      o caso típico é "primeira etapa → todas as demais" e a própria etapa
    //      de origem não aparece como destino.
    //   2. escolhe quais estruturas copiar e se as condições delas devem ser
    //      replicadas (o campo é procurado pelo nome no formulário da etapa
    //      destino) ou se o vínculo vai sem condição.
    let cesFluxoOrigem = null;
    let cesEtapasOrigem = [];
    let cesColeta = null;
    let cesMapaEtapas = {};     // codEtapa origem(string) → [codEtapa destino, ...] (vazio = sem destino)
    let cesMapaStatus = {};     // codEtapa origem(string) → 'ok' | 'ambiguous' | 'unmatched' | 'manual'
    let cesUltimoAnuncioLeitura = 0;
    let cesUltimoAnuncioGravacao = 0;
    let cesCargaEtapasSeq = 0;
    let cesCargaEstruturasSeq = 0;
    let cesGravando = false;

    // Código do fluxo aberto.
    function cesCodFluxoAtual() { return String(selFluxo?.codFluxo ?? selFluxo?.codigo ?? ''); }
    // Diz se a cópia de estruturas é entre etapas do mesmo fluxo.
    function cesMesmoFluxo() {
      return !!cesFluxoOrigem && String(cesFluxoOrigem.codFluxo ?? cesFluxoOrigem.codigo) === cesCodFluxoAtual();
    }

    // Trava os botões da cópia de estruturas durante a gravação.
    function cesBloquearNavegacao(bloquear) {
      ['cesFecharX', 'cesCancelarMapa', 'cesVoltarBtn', 'cesCancelarExec', 'cesFluxoSel', 'cesReplicarCond'].forEach(id => {
        const el = $(id);
        if (el) el.disabled = bloquear;
      });
    }

    // Abre o assistente de cópia de estruturas entre etapas ou fluxos.
    async function abrirCopiaEstrutModal() {
      if (!selFluxo) return;
      cesFluxoOrigem = null; cesEtapasOrigem = []; cesColeta = null; cesMapaEtapas = {}; cesMapaStatus = {};
      cesCargaEtapasSeq++;
      cesCargaEstruturasSeq++;
      const cod = cesCodFluxoAtual();
      // mesmo cliente, sempre: só entram fluxos já carregados em allFluxos
      // (a listagem do cliente ativo) — nunca um caminho para outro cliente/ambiente.
      const outros = (allFluxos || []).filter(f => String(f.codFluxo ?? f.codigo) !== cod);
      const fluxoSel = $('cesFluxoSel');
      $('cesDestinoNome').textContent = selFluxo.nome || selFluxo.descricao || cod;
      fluxoSel.replaceChildren();
      const inicial = document.createElement('option');
      inicial.value = '';
      inicial.textContent = 'Selecione a origem...';
      fluxoSel.appendChild(inicial);
      const proprio = document.createElement('option');
      proprio.value = cod;
      proprio.textContent = 'Do próprio fluxo — de uma etapa para outras (' + (selFluxo.nome || selFluxo.descricao || cod) + ')';
      fluxoSel.appendChild(proprio);
      if (outros.length) {
        const grupo = document.createElement('optgroup');
        grupo.label = 'De outro fluxo deste cliente';
        outros.forEach(f => {
          const opt = document.createElement('option');
          opt.value = String(f.codFluxo ?? f.codigo);
          opt.textContent = f.nome || f.descricao || '?';
          grupo.appendChild(opt);
        });
        fluxoSel.appendChild(grupo);
      }
      fluxoSel.disabled = false;
      $('cesEtapa1').style.display = '';
      $('cesEtapa2').style.display = 'none';
      $('cesMapaWrap').style.display = 'none';
      $('cesProgContador').textContent = '';
      $('cesBtnExec').disabled = true;
      $('cesBtnMapa').disabled = true;
      $('cesStatus').style.color = 'var(--t2)';
      $('cesStatus').textContent = '';
      $('cesRelatorio').replaceChildren();
      $('cesReplicarCond').checked = true;
      $('copiaEstrutModal').classList.add('on');
    }
    // Fecha o assistente de cópia de estruturas.
    function fecharCopiaEstrutModal() {
      if (cesGravando) return;
      cesCargaEtapasSeq++;
      cesCargaEstruturasSeq++;
      $('copiaEstrutModal').classList.remove('on');
    }

    // Carrega as etapas do fluxo de origem escolhido.
    async function cesEscolherFluxo() {
      const cod = $('cesFluxoSel').value;
      const seq = ++cesCargaEtapasSeq;
      cesCargaEstruturasSeq++;
      cesEtapasOrigem = [];
      cesMapaEtapas = {};
      cesMapaStatus = {};
      cesColeta = null;
      $('cesBtnMapa').disabled = true;
      if (!cod) {
        cesFluxoOrigem = null;
        $('cesMapaWrap').style.display = 'none';
        return;
      }
      const origem = cod === cesCodFluxoAtual()
        ? selFluxo
        : (allFluxos || []).find(f => String(f.codFluxo ?? f.codigo) === String(cod));
      cesFluxoOrigem = origem;
      $('cesMapaWrap').style.display = '';
      $('cesMapa').textContent = 'Carregando etapas...';
      $('cesStatus').style.color = 'var(--t2)';
      $('cesStatus').textContent = '';
      try {
        const carregadas = cesMesmoFluxo()
          ? (fluxoEtapasTodas || []).filter(e => e.codEtapa > 0)
          : (await etapasDoFluxo(cod)).filter(e => e.codEtapa > 0);
        if (seq !== cesCargaEtapasSeq || cesFluxoOrigem !== origem) return;
        cesEtapasOrigem = carregadas;
        cesRenderMapa();
      } catch (e) {
        if (seq !== cesCargaEtapasSeq) return;
        $('cesStatus').textContent = 'Não foi possível carregar as etapas: ' + e.message +
          '. Selecione a origem novamente para tentar outra vez.';
        $('cesStatus').style.color = 'var(--danger)';
      }
    }

    // Uma linha por etapa de origem, com um checkbox por etapa de destino
    // (várias podem ser marcadas). Sugestão por NOME só quando a origem é
    // outro fluxo: 1 correspondência = pré-marcada ('ok'); 0 = 'unmatched';
    // 2+ = 'ambiguous' (nenhuma marcada, para não arriscar a etapa errada).
    // No mesmo fluxo nada é sugerido e a própria etapa não é destino.
    function cesRenderMapa() {
      const destOpts = (fluxoEtapasTodas || []).filter(e => e.codEtapa > 0);
      const mesmoFluxo = cesMesmoFluxo();
      const porNomeDestino = {};
      destOpts.forEach(d => {
        const k = nkTxt(d.nome);
        (porNomeDestino[k] = porNomeDestino[k] || []).push(d);
      });
      cesMapaEtapas = {}; cesMapaStatus = {};
      const nomeDestino = selFluxo?.nome || selFluxo?.descricao || 'fluxo aberto';
      $('cesMapaDica').textContent = mesmoFluxo
        ? 'Em cada linha, marque as etapas que devem receber as estruturas daquela etapa. Etapas sem marcação são ignoradas.'
        : 'Etapas com o mesmo nome em "' + nomeDestino + '" já vêm marcadas. As linhas em vermelho não têm correspondência clara: marque o destino manualmente ou deixe em branco para ignorar.';
      $('cesAtalhos').style.display = (mesmoFluxo && cesEtapasOrigem.length > 1) ? 'flex' : 'none';
      const mapaEl = $('cesMapa');
      mapaEl.replaceChildren();
      if (!cesEtapasOrigem.length) {
        const vazio = document.createElement('div');
        vazio.style.cssText = 'padding:10px;font-size:12px;color:var(--t3)';
        vazio.textContent = 'Fluxo sem etapas. Selecione outra origem ou cadastre as etapas antes de continuar.';
        mapaEl.appendChild(vazio);
        cesAtualizarResumoMapa();
        return;
      }
      const cab = document.createElement('div');
      cab.style.cssText = 'display:flex;gap:8px;padding:6px 10px;font-size:11px;font-weight:600;color:var(--t3);text-transform:uppercase;letter-spacing:.03em;border-bottom:1px solid var(--bd);background:var(--bg2);position:sticky;top:0';
      const cabDe = document.createElement('div');
      cabDe.style.cssText = 'min-width:200px;max-width:200px';
      cabDe.textContent = 'Etapa de origem' + (mesmoFluxo ? '' : ' (' + (cesFluxoOrigem?.nome || cesFluxoOrigem?.descricao || '') + ')');
      const cabSeta = document.createElement('span');
      cabSeta.style.cssText = 'visibility:hidden';
      cabSeta.textContent = '→';
      const cabPara = document.createElement('div');
      cabPara.style.cssText = 'flex:1';
      cabPara.textContent = 'Copiar para estas etapas de "' + nomeDestino + '"';
      cab.append(cabDe, cabSeta, cabPara);
      mapaEl.appendChild(cab);
      cesEtapasOrigem.forEach(e => {
        const codOrig = String(e.codEtapa);
        const destinos = destOpts.filter(d => !(mesmoFluxo && String(d.codEtapa) === codOrig));
        let status = 'unmatched', marcados = [];
        if (!mesmoFluxo) {
          const candidatos = porNomeDestino[nkTxt(e.nome)] || [];
          if (candidatos.length === 1) { status = 'ok'; marcados = [candidatos[0].codEtapa]; }
          else if (candidatos.length > 1) { status = 'ambiguous'; }
        }
        cesMapaEtapas[codOrig] = marcados;
        cesMapaStatus[codOrig] = status;

        const linha = document.createElement('div');
        linha.style.cssText = 'display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-bottom:1px solid var(--bd)';
        const lbl = document.createElement('div');
        lbl.id = 'cesLbl_' + codOrig;
        lbl.style.cssText = 'font-size:12px;min-width:200px;max-width:200px;padding-top:2px;line-height:1.35';
        const seta = document.createElement('span');
        seta.style.cssText = 'font-size:14px;color:var(--t3);padding-top:1px';
        seta.textContent = '→';
        const caixa = document.createElement('div');
        caixa.style.cssText = 'flex:1;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center';
        if (!destinos.length) {
          const nada = document.createElement('span');
          nada.style.cssText = 'font-size:11px;color:var(--t3)';
          nada.textContent = 'nenhuma etapa de destino disponível';
          caixa.appendChild(nada);
        }
        destinos.forEach(d => {
          const item = document.createElement('label');
          item.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;padding:3px 8px;border:1px solid var(--bd);border-radius:999px';
          const chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.className = 'ces-dest';
          chk.dataset.orig = codOrig;
          chk.value = String(d.codEtapa);
          chk.checked = marcados.includes(d.codEtapa);
          chk.onchange = () => cesMudarMapa(codOrig);
          item.append(chk, document.createTextNode(d.nome || '?'));
          caixa.appendChild(item);
        });
        if (destinos.length > 1) {
          const acoes = document.createElement('span');
          acoes.style.cssText = 'font-size:11px;margin-left:auto;white-space:nowrap';
          const todas = document.createElement('a');
          todas.href = '#'; todas.textContent = 'marcar todas';
          todas.onclick = ev => { ev.preventDefault(); cesMarcarDestinos(codOrig, true); };
          const nenhuma = document.createElement('a');
          nenhuma.href = '#'; nenhuma.textContent = 'limpar';
          nenhuma.onclick = ev => { ev.preventDefault(); cesMarcarDestinos(codOrig, false); };
          acoes.append(todas, document.createTextNode(' · '), nenhuma);
          caixa.appendChild(acoes);
        }
        linha.append(lbl, seta, caixa);
        mapaEl.appendChild(linha);
        cesPintarLinhaMapa(codOrig);
      });
      cesAtualizarResumoMapa();
    }

    // No mesmo fluxo, linha sem destino é escolha legítima (cinza); vindo de
    // outro fluxo, é falta de correspondência e pede atenção (vermelho).
    function cesPintarLinhaMapa(codOrig) {
      const lbl = document.getElementById('cesLbl_' + codOrig);
      if (!lbl) return;
      const etapa = cesEtapasOrigem.find(e => String(e.codEtapa) === String(codOrig));
      const status = cesMapaStatus[String(codOrig)];
      const qtd = (cesMapaEtapas[String(codOrig)] || []).length;
      const mesmoFluxo = cesMesmoFluxo();
      lbl.replaceChildren();
      const nome = document.createElement('div');
      nome.style.fontWeight = '600';
      nome.textContent = etapa?.nome || '';
      const sub = document.createElement('div');
      sub.style.cssText = 'font-size:11px;font-weight:400';
      if (status === 'ambiguous') sub.textContent = 'nome ambíguo — escolha o destino';
      else if (!qtd) sub.textContent = mesmoFluxo ? 'não será copiada' : 'sem etapa de mesmo nome — escolha ou ignore';
      else sub.textContent = qtd === 1 ? '1 destino' : qtd + ' destinos';
      lbl.append(nome, sub);
      const alerta = !qtd && !mesmoFluxo;
      lbl.style.color = alerta ? 'var(--danger)' : (qtd ? 'var(--t2)' : 'var(--t3)');
      sub.style.color = alerta ? 'var(--danger)' : 'var(--t3)';
    }

    // Atualiza o resumo do mapeamento de etapas.
    function cesAtualizarResumoMapa() {
      const el = $('cesResumoMapa');
      if (!el) return;
      const origens = Object.keys(cesMapaEtapas).filter(k => (cesMapaEtapas[k] || []).length);
      const pares = origens.reduce((n, k) => n + cesMapaEtapas[k].length, 0);
      if (!pares) {
        el.textContent = cesEtapasOrigem.length ? 'Nenhuma etapa de destino marcada ainda.' : '';
        el.style.color = 'var(--t3)';
      } else {
        el.textContent = origens.length + ' etapa(s) de origem → ' + pares + ' vínculo(s) etapa→etapa';
        el.style.color = 'var(--t2)';
      }
      $('cesBtnMapa').disabled = !pares;
    }

    // Escolha manual sempre sobrepõe a sugestão automática e limpa a marcação
    // de ambíguo/sem correspondência (o usuário assumiu a decisão).
    function cesMudarMapa(codOrig) {
      const marcados = [...document.querySelectorAll('#cesMapa .ces-dest[data-orig="' + codOrig + '"]')]
        .filter(c => c.checked).map(c => parseInt(c.value, 10)).filter(n => n > 0);
      cesMapaEtapas[String(codOrig)] = marcados;
      cesMapaStatus[String(codOrig)] = marcados.length ? 'manual' : 'unmatched';
      cesPintarLinhaMapa(codOrig);
      cesAtualizarResumoMapa();
    }
    // Marca ou desmarca os destinos de uma etapa de origem.
    function cesMarcarDestinos(codOrig, marcar) {
      document.querySelectorAll('#cesMapa .ces-dest[data-orig="' + codOrig + '"]').forEach(c => { c.checked = !!marcar; });
      cesMudarMapa(codOrig);
    }
    // Atalho para o caso mais comum no mesmo fluxo: a primeira etapa alimenta todas as outras.
    function cesAtalhoPrimeiraParaDemais() {
      if (!cesEtapasOrigem.length) return;
      const ordenadas = [...cesEtapasOrigem].sort((a, b) => (a.sequencia ?? 0) - (b.sequencia ?? 0));
      const primeira = String(ordenadas[0].codEtapa);
      cesEtapasOrigem.forEach(e => cesMarcarDestinos(String(e.codEtapa), String(e.codEtapa) === primeira));
    }
    // Limpa o mapeamento de etapas.
    function cesLimparMapa() {
      cesEtapasOrigem.forEach(e => cesMarcarDestinos(String(e.codEtapa), false));
    }

    // Passo 2 só é exibido/carregado depois desta confirmação explícita.
    async function cesConfirmarMapeamento() {
      if (!cesFluxoOrigem) return;
      const semDestino = Object.values(cesMapaEtapas).filter(v => !(v || []).length).length;
      const algumDestino = Object.values(cesMapaEtapas).some(v => (v || []).length);
      if (!algumDestino) {
        $('cesStatus').textContent = 'Marque ao menos uma etapa de destino antes de continuar.';
        $('cesStatus').style.color = 'var(--danger)';
        return;
      }
      const origemConfirmada = cesFluxoOrigem;
      const mapaConfirmado = cesClonarMapa(cesMapaEtapas);
      const cargaSeq = ++cesCargaEstruturasSeq;
      $('cesBtnMapa').disabled = true;
      $('cesBtnExec').disabled = true;
      cesColeta = null;
      $('cesEtapa1').style.display = 'none';
      $('cesEtapa2').style.display = '';
      $('cesFluxoNome').textContent = (cesMesmoFluxo() ? 'o próprio fluxo — ' : '') +
        (cesFluxoOrigem.nome || cesFluxoOrigem.descricao || '');
      $('cesStatus').style.color = 'var(--t2)';
      $('cesStatus').textContent = semDestino
        ? semDestino + ' etapa(s) de origem sem destino marcado — as estruturas dessas etapas ficam de fora.'
        : '';
      $('cesRelatorio').replaceChildren();
      try {
        await cesCarregarEstruturas(origemConfirmada, mapaConfirmado, cargaSeq);
      } finally {
        if (cargaSeq === cesCargaEstruturasSeq) cesAtualizarResumoMapa();
      }
    }
    // Cópia independente do mapeamento origem/destino.
    function cesClonarMapa(mapa) {
      const copia = {};
      Object.keys(mapa || {}).forEach(k => { copia[k] = [...(mapa[k] || [])]; });
      return copia;
    }
    // Volta ao passo de mapeamento de etapas.
    function cesVoltarMapeamento() {
      if (cesGravando) return;
      cesCargaEstruturasSeq++;
      $('cesEtapa2').style.display = 'none';
      $('cesEtapa1').style.display = '';
      cesColeta = null;
      $('cesBtnExec').disabled = true;
      cesAtualizarResumoMapa();
    }

    // Lê as estruturas das etapas mapeadas na origem e no destino.
    async function cesCarregarEstruturas(origemConfirmada, mapaConfirmado, cargaSeq) {
      $('cesLista').textContent = 'Carregando estruturas...';
      $('cesProgContador').textContent = '';
      $('cesCondWrap').style.display = 'none';
      try {
        const coleta = await coletarEstruturasFluxo(
          origemConfirmada.codFluxo ?? origemConfirmada.codigo,
          (feitas, total) => {
            if (cargaSeq === cesCargaEstruturasSeq) cesAtualizarProgressoLeitura(feitas, total);
          },
          () => cargaSeq === cesCargaEstruturasSeq && cesFluxoOrigem === origemConfirmada);
        if (cargaSeq !== cesCargaEstruturasSeq || cesFluxoOrigem !== origemConfirmada) return;
        cesMapaEtapas = cesClonarMapa(mapaConfirmado);
        cesColeta = coleta;
        const total = cesColeta.porEtapa.reduce((n, et) =>
          n + ['adm', 'exe', 'con'].reduce((s, g) => s + (et.grupos[g] || []).length, 0), 0);
        $('cesProgContador').textContent = '';
        cesRenderLista();
        $('cesStatus').textContent = total
          ? total + ' estrutura(s) carregada(s). Selecione as que deseja copiar.'
          : 'A origem não possui estruturas para copiar. Volte e selecione outra origem ou cadastre as estruturas primeiro.';
        $('cesBtnExec').disabled = total === 0;
      } catch (e) {
        if (cargaSeq !== cesCargaEstruturasSeq) return;
        cesColeta = null;
        $('cesLista').textContent = '';
        $('cesStatus').textContent = 'Não foi possível carregar as estruturas: ' + e.message +
          '. Volte ao mapeamento e tente novamente.';
        $('cesStatus').style.color = 'var(--danger)';
        $('cesBtnExec').disabled = true;
      }
    }

    // Contador visível (textContent, atualiza a cada etapa lida) separado do
    // resumo em aria-live=polite (cesStatus), que só anuncia a cada ~700ms
    // ou ao concluir — evita inundar leitor de tela.
    function cesAtualizarProgressoLeitura(feitas, total) {
      $('cesProgContador').textContent = feitas + '/' + total;
      const agora = Date.now();
      if (agora - cesUltimoAnuncioLeitura > 700 || feitas === total) {
        cesUltimoAnuncioLeitura = agora;
        $('cesStatus').textContent = 'Lendo estruturas das etapas... ' + feitas + '/' + total;
      }
    }

    const CES_ROT = { adm: 'Administração', exe: 'Execução', con: 'Acompanhamento' };
    // Desenha as estruturas que serão copiadas.
    function cesRenderLista() {
      const lista = $('cesLista');
      lista.replaceChildren();
      if (!cesColeta || !cesColeta.porEtapa.length) {
        const vazio = document.createElement('div');
        vazio.style.cssText = 'padding:10px;font-size:12px;color:var(--t3)';
        vazio.textContent = 'Esta origem não tem estruturas vinculadas em nenhuma etapa.';
        lista.appendChild(vazio);
        cesAtualizarOpcaoCondicoes();
        return;
      }
      const nomeDest = cod => ((fluxoEtapasTodas || []).find(e => String(e.codEtapa) === String(cod)) || {}).nome || ('etapa ' + cod);
      let adicionadas = 0;
      cesColeta.porEtapa.forEach(et => {
        const destinos = cesMapaEtapas[String(et.codEtapa)] || [];
        const marcada = destinos.length > 0;
        ['adm', 'exe', 'con'].forEach(g => {
          (et.grupos[g] || []).forEach((est, i) => {
            const id = 'cesEst_' + et.codEtapa + '_' + g + '_' + i;
            const nCond = (est.condicoes || []).length;
            const label = document.createElement('label');
            label.style.cssText = 'display:flex;align-items:flex-start;gap:8px;padding:6px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:' +
              (marcada ? 'pointer' : 'not-allowed') + ';opacity:' + (marcada ? '1' : '.5');
            const chk = document.createElement('input');
            chk.type = 'checkbox';
            chk.className = 'ces-chk';
            chk.id = id;
            chk.dataset.etapa = String(et.codEtapa);
            chk.dataset.grupo = g;
            chk.dataset.i = String(i);
            chk.dataset.ncond = String(nCond);
            chk.checked = marcada;
            chk.disabled = !marcada;
            chk.onchange = cesAtualizarOpcaoCondicoes;
            const texto = document.createElement('div');
            const titulo = document.createElement('div');
            titulo.style.fontWeight = '600';
            titulo.append(document.createTextNode((est.nome || ('estrutura ' + est.codEstrutura)) + ' '));
            const contexto = document.createElement('span');
            contexto.style.cssText = 'color:var(--t3);font-weight:400';
            contexto.textContent = '(' + CES_ROT[g] + ' — ' + (et.nomeEtapa || '?') + ')';
            titulo.appendChild(contexto);
            texto.appendChild(titulo);
            if (marcada) {
              const para = document.createElement('div');
              para.style.cssText = 'color:var(--t3);font-size:11px';
              para.textContent = '→ será vinculada em: ' + destinos.map(nomeDest).join(', ');
              texto.appendChild(para);
            }
            if (nCond) {
              const condicoes = document.createElement('div');
              condicoes.style.cssText = 'color:var(--blue);font-size:11px';
              condicoes.textContent = nCond + ' condição(ões): ' +
                [...new Set((est.condicoes || []).map(c => c.nomeCampo || '?'))].join(', ');
              texto.appendChild(condicoes);
            }
            if (!marcada) {
              const aviso = document.createElement('div');
              aviso.style.cssText = 'color:var(--danger);font-size:11px';
              aviso.textContent = 'a etapa desta estrutura não tem destino marcado — volte e marque ao menos uma etapa';
              texto.appendChild(aviso);
            }
            label.append(chk, texto);
            lista.appendChild(label);
            adicionadas++;
          });
        });
      });
      if (!adicionadas) {
        const vazio = document.createElement('div');
        vazio.style.cssText = 'padding:10px;font-size:12px;color:var(--t3)';
        vazio.textContent = 'Nenhuma estrutura selecionável.';
        lista.appendChild(vazio);
      }
      cesAtualizarOpcaoCondicoes();
    }

    // A opção "Replicar condições" só aparece quando alguma estrutura
    // SELECIONADA tem condição — sem condição não há o que decidir.
    function cesAtualizarOpcaoCondicoes() {
      const marcados = [...document.querySelectorAll('#cesLista .ces-chk')].filter(c => c.checked);
      const comCond = marcados.filter(c => parseInt(c.dataset.ncond, 10) > 0);
      const totalCond = comCond.reduce((n, c) => n + parseInt(c.dataset.ncond, 10), 0);
      const wrap = $('cesCondWrap');
      if (!comCond.length) { wrap.style.display = 'none'; return; }
      wrap.style.display = 'flex';
      $('cesCondResumo').textContent = comCond.length + ' estrutura(s) selecionada(s) com ' + totalCond + ' condição(ões) no total';
    }

    // Contador visível de gravação ("estruturas X/Y, condições A/B").
    function cesAtualizarProgressoGravacao(feitas, total, condFeitas, condTotal) {
      $('cesProgContador').textContent = feitas + '/' + total + ' vínculo(s), ' + condFeitas + '/' + condTotal + ' condição(ões)';
      const agora = Date.now();
      if (agora - cesUltimoAnuncioGravacao > 700 || feitas === total) {
        cesUltimoAnuncioGravacao = agora;
        $('cesStatus').textContent = 'Copiando estruturas... ' + feitas + '/' + total;
      }
    }

    // Executa a cópia de estruturas com trava entre abas.
    async function cesExecutar() {
      if (typeof navigator === 'undefined' || !navigator.locks?.request) {
        return cesExecutarSemLock();
      }
      const cliente = paramClientes[activeClientIdx]?.id ?? paramClientes[activeClientIdx]?.valor ?? 'cliente';
      const fluxo = selFluxo?.codFluxo ?? selFluxo?.codigo ?? 'fluxo';
      const chave = 'siga-copiar-estruturas:' + activeEnvKey + ':' + cliente + ':' + fluxo;
      return navigator.locks.request(chave, { ifAvailable: true }, async lock => {
        if (!lock) {
          $('cesStatus').textContent = 'Já existe uma cópia de estruturas em andamento para este fluxo neste navegador. Aguarde a conclusão antes de tentar novamente.';
          $('cesStatus').style.color = 'var(--danger)';
          return;
        }
        return cesExecutarSemLock();
      });
    }

    // Grava as estruturas copiadas nas etapas de destino.
    async function cesExecutarSemLock() {
      if (cesGravando) return;
      if (!cesColeta) { $('cesStatus').textContent = 'Selecione uma origem.'; return; }
      const marcados = [...document.querySelectorAll('#cesLista .ces-chk')].filter(c => c.checked);
      if (!marcados.length) { $('cesStatus').textContent = 'Selecione ao menos uma estrutura.'; return; }
      const codFluxoDestino = selFluxo?.codFluxo || selFluxo?.codigo;
      const mesmoFluxo = cesMesmoFluxo();
      const replicarCondicoes = !!$('cesReplicarCond').checked;
      const mapaExecucao = cesClonarMapa(cesMapaEtapas);
      cesGravando = true;
      cesBloquearNavegacao(true);
      $('cesBtnExec').disabled = true;
      try {
        $('cesStatus').style.color = 'var(--t2)';
        $('cesStatus').textContent = 'Copiando estruturas...';
        const falhas = [];
        let ok = 0, okCondicoes = 0, condIgnoradas = 0, processados = 0;
        // um item por (estrutura selecionada × etapa de destino marcada)
        const itens = [];
        marcados.forEach(chk => {
          const codEtapaOrig = parseInt(chk.dataset.etapa, 10);
          const grupo = chk.dataset.grupo;
          const i = parseInt(chk.dataset.i, 10);
          const etOrig = cesColeta.porEtapa.find(e => e.codEtapa === codEtapaOrig);
          const est = etOrig && etOrig.grupos[grupo] && etOrig.grupos[grupo][i];
          if (!est) return;
          const tipo = { adm: 1, exe: 2, con: 3 }[grupo];
          const destinos = (mapaExecucao[String(codEtapaOrig)] || []).map(n => parseInt(n, 10)).filter(n => n > 0);
          if (!destinos.length) {
            itens.push({ codEtapaOrig, codEtapaDest: 0, grupo, tipo, etOrig, est });
            return;
          }
          destinos.forEach(codEtapaDest => itens.push({ codEtapaOrig, codEtapaDest, grupo, tipo, etOrig, est }));
        });
        const chavesDestino = new Set();
        for (const it of itens) {
          if (!it.codEtapaDest) continue;
          const chave = it.codEtapaDest + ':' + it.tipo + ':' + (it.est.codEstrutura ?? it.est.codigo);
          if (chavesDestino.has(chave)) {
            throw new Error('duas estruturas selecionadas apontam para o mesmo vínculo no destino (' +
              (it.est.nome || it.est.codEstrutura || '?') + '). Revise o mapeamento das etapas.');
          }
          chavesDestino.add(chave);
        }
        const totalCondicoes = replicarCondicoes
          ? itens.reduce((acc, it) => acc + (it.est.condicoes || []).length, 0) : 0;
        cesAtualizarProgressoGravacao(0, itens.length, 0, totalCondicoes);

        const camposCache = {};
        const camposDe = async (codFormulario) => {
          if (!camposCache[codFormulario]) camposCache[codFormulario] = await estCamposConfigMode(codFormulario);
          return camposCache[codFormulario];
        };
        const detDestinoCache = {};
        const seqDestino = codEtapa => ((fluxoEtapasTodas || []).find(e => e.codEtapa === codEtapa) || {}).sequencia || 1;
        const detDestino = async (codEtapaDest) => {
          if (!detDestinoCache[codEtapaDest]) {
            detDestinoCache[codEtapaDest] = await esCarregarDetalhe(codEtapaDest, seqDestino(codEtapaDest), true);
          }
          return detDestinoCache[codEtapaDest];
        };
        const nomePorCodDestino = {};
        (fluxoEtapasTodas || []).forEach(e => { nomePorCodDestino[String(e.codEtapa)] = e.nome; });

        for (const it of itens) {
          const { grupo, tipo, etOrig, est, codEtapaOrig, codEtapaDest } = it;
          const rotulo = '"' + (est.nome || '?') + '" (' + CES_ROT[grupo] + ', ' + (etOrig ? etOrig.nomeEtapa : '?') +
            (codEtapaDest ? ' → ' + (nomePorCodDestino[String(codEtapaDest)] || codEtapaDest) : '') + ')';
          if (!codEtapaDest) {
            falhas.push(rotulo + ': etapa de origem sem destino marcado');
            processados++;
            cesAtualizarProgressoGravacao(processados, itens.length, okCondicoes, totalCondicoes);
            continue;
          }
          try {
            const detDest = await detDestino(codEtapaDest);
            const existentes = tipo === 1 ? detDest.estruturasAdm :
              (tipo === 2 ? detDest.estruturasExe : detDest[ES_CHAVE_CON(detDest)]);
            if ((existentes || []).some(e => String(e.codEstrutura) === String(est.codEstrutura ?? est.codigo))) {
              throw new Error('estrutura já vinculada à etapa destino; remova-a antes de substituir suas condições');
            }
            // Para onde vai o campo de cada condição:
            //  • campo da própria etapa que está sendo copiada → a etapa destino deste item;
            //  • campo de outra etapa mapeada para UM destino → esse destino;
            //  • no mesmo fluxo, campo de etapa não mapeada → continua na etapa
            //    original (o campo existe neste fluxo e a referência segue válida);
            //  • qualquer outro caso é ambíguo/sem par → falha registrada.
            const resolver = async (cond) => {
              const codEtCond = Number(cond.codEtapa);
              let codEtDestCampo = 0;
              if (codEtCond === codEtapaOrig) codEtDestCampo = codEtapaDest;
              else {
                const dests = (mapaExecucao[String(codEtCond)] || []).map(n => parseInt(n, 10)).filter(n => n > 0);
                if (dests.length === 1) codEtDestCampo = dests[0];
                else if (mesmoFluxo && !dests.length && nomePorCodDestino[String(codEtCond)] != null) codEtDestCampo = codEtCond;
              }
              if (!codEtDestCampo) return null;
              const detCampo = await detDestino(codEtDestCampo);
              if (!(detCampo.codFormulario > 0)) return null;
              const campos = await camposDe(detCampo.codFormulario);
              return {
                codEtapa: codEtDestCampo,
                nomeEtapa: nomePorCodDestino[String(codEtDestCampo)] || '',
                codFormulario: detCampo.codFormulario,
                campos
              };
            };
            const r = await estruturaClonarUma(est, {
              codFluxo: codFluxoDestino, codEtapa: codEtapaDest, sequencia: seqDestino(codEtapaDest), tipo
            }, resolver, falhas,
              (cFeitas) => cesAtualizarProgressoGravacao(processados, itens.length, okCondicoes + cFeitas, totalCondicoes),
              { replicarCondicoes });
            ok++; okCondicoes += r.condicoes; condIgnoradas += r.condicoesIgnoradas || 0;
            delete esDetalheCache[codEtapaDest];
            delete detDestinoCache[codEtapaDest];
          } catch (e) {
            falhas.push(rotulo + ': ' + e.message);
          }
          processados++;
          cesAtualizarProgressoGravacao(processados, itens.length, okCondicoes, totalCondicoes);
          await pausa(150);
        }

        const relatorio = $('cesRelatorio');
        relatorio.replaceChildren();
        const resumo = document.createElement('div');
        resumo.style.fontSize = '12px';
        const totalOk = document.createElement('b');
        totalOk.textContent = ok + '/' + itens.length;
        resumo.append(totalOk, document.createTextNode(' vínculo(s) criado(s), ' +
          okCondicoes + ' condição(ões) recriada(s)' +
          (condIgnoradas ? ' — ' + condIgnoradas + ' condição(ões) da origem não replicadas por opção sua' : '')));
        if (falhas.length) {
          resumo.appendChild(document.createElement('br'));
          const erro = document.createElement('span');
          erro.style.color = 'var(--danger)';
          erro.textContent = 'Falhas: ' + falhas.join('; ');
          resumo.appendChild(erro);
        } else {
          const sucesso = document.createElement('span');
          sucesso.style.color = 'var(--ok)';
          sucesso.textContent = ' ✓';
          resumo.appendChild(sucesso);
        }
        relatorio.appendChild(resumo);
        $('cesStatus').textContent = '';
        // atualiza o resumo de estruturas exibido na tela de formulários do fluxo
        try { await carregarEstruturasDoPicker(); } catch (_) { /* ignora — usuário pode recarregar a tela */ }
      } catch (e) {
        $('cesStatus').textContent = 'Não foi possível copiar: ' + e.message +
          '. Revise o mapeamento e tente novamente.';
        $('cesStatus').style.color = 'var(--danger)';
      } finally {
        cesGravando = false;
        cesBloquearNavegacao(false);
        $('cesBtnExec').disabled = false;
      }
    }
    // ===ESTRUTURAS-CLONE-FIM===

    // ===ETAPA-PDF-INICIO=== (marcador p/ extração em t_etapa_pdf.js — não remover)
