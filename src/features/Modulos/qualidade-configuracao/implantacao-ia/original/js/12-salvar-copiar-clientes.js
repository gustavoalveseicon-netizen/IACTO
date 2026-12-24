// Implantação IA · salvar-copiar-clientes
// Salvar como novo formulário e copiar formulários/fluxos para outro cliente ou ambiente.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── SALVAR COMO NOVO FORMULÁRIO (POST Formulario/Inserir, fluxo do HAR) ──
    // Payload: { formulario: {nome, descricao, codFormulario: 0}, campos: [...] }
    // Campos sem codFormulario, ids trocados por newCtrl…, propriedades falsy
    // omitidas (réplica do formatarCamposCadastro do ACTO) — EXCETO as chaves
    // abaixo, onde 0/false é um valor com significado próprio (não "vazio"):
    // habilitado=0 trava o campo/subformulário p/ edição (lição "sub-travado"),
    // itemIlimitado=0 fixa a quantidade de linhas do subformulário, e as
    // obrigatoriedade/condição/ocultação também dependem do 0 explícito.
    const PRESERVAR_ZERO_CLONE = new Set([
      'habilitado', 'habilitadoActo', 'habilitadoPortal', 'itemIlimitado',
      'condEdicao', 'invisivelActo', 'invisivelPortal',
      'mandatoryActo', 'mandatoryPortal', 'sobrescrever', 'atualizaVoltar', 'codFonte', 'mandatory'
    ]);
    // Monta o corpo do Formulario/Inserir.
    function montarPayloadInserir(nome, descricao, camposSrc) {
      const normalizarOpcoes = (opcoes) => {
        if (!Array.isArray(opcoes)) return opcoes;
        return opcoes.map((o, i) => {
          const base = o && typeof o === 'object' ? o : {};
          let valor = String(base.valor ?? base.id ?? base.codigo ?? base.cod ?? '');
          let descricao = String(base.descricao ?? base.nome ?? '');
          if (base.valor == null && !valor && descricao) valor = descricao;
          if (!descricao && valor) descricao = valor;
          if (!descricao) return null;
          return {
            ...base,
            id: i + 1, codFonte: 0,
            valor,
            descricao,
            selecionado: parseInt(base.selecionado, 10) ? 1 : 0,
            selecionadoDesc: parseInt(base.selecionado, 10) ? 'Sim' : 'Não'
          };
        }).filter(Boolean);
      };

      // mapa id antigo → id newCtrl (para remapear codFormularioCampoPai
      // no modelo clássico, onde o pai é outro campo)
      const idMap = {};
      camposSrc.forEach((c, i) => {
        idMap[String(c.codFormularioCampo)] = 'newCtrl' + (c.codCampo || 0) + '' + (i + 1);
      });
      const referencias = new Map(Object.entries(idMap));
      const camposNovos = camposSrc.map(c => {
        const copy = iaRemapearConfig(c, referencias);
        delete copy._children;
        delete copy.campoNovoIA;   // marca de UI (destaque verde), não é campo do ACTO
        delete copy.codFormulario;
        delete copy.codFormularioCampoFilho;
        delete copy.subformTipo;
        delete copy._iaSubArquivo;
        csLimparConteudoInserir(copy);
        copy.codFormularioCampo = idMap[String(c.codFormularioCampo)];
        const pai = String(c.codFormularioCampoPai);
        if (idMap[pai]) copy.codFormularioCampoPai = idMap[pai];
        let prop = copy.propriedade;
        if (prop && typeof prop === 'object') prop = JSON.stringify(prop);
        if (prop === '{}' || prop === '[]' || !prop) prop = null;
        copy.propriedade = prop;
        // estilo da legenda vai em "style" (string JSON), como no formatarCampos
        if (copy.estilo && typeof copy.estilo === 'object') copy.style = JSON.stringify(copy.estilo);
        if (copy.estiloConteudo && typeof copy.estiloConteudo === 'object') copy.estiloConteudo = JSON.stringify(copy.estiloConteudo);
        if (Array.isArray(copy.opcoes)) {
          if (campoTemFonteExterna(copy)) {
            // EXTERNO: o vínculo de domínio (codDomProcesso) recria as opções no
            // ACTO — não enviar as opções resolvidas evita transformar a fonte
            // externa (tabela padrão do ambiente) num snapshot estático.
            delete copy.opcoes;
          } else {
            copy.opcoes = normalizarOpcoes(copy.opcoes);
            copy.codFonte = 0; // Inserir nunca reutiliza IDs/fontes persistidos.
            if (!copy.opcoes.length) delete copy.opcoes;
          }
        }
        // formatarCamposCadastro: omite propriedades falsy ('' / 0 / null / false),
        // menos as que têm 0 como valor intencional (ver PRESERVAR_ZERO_CLONE)
        Object.keys(copy).forEach(k => { if (!copy[k] && !PRESERVAR_ZERO_CLONE.has(k)) delete copy[k]; });
        return copy;
      });
      return {
        formulario: { nome, descricao: descricao || nome, codFormulario: 0 },
        campos: camposNovos
      };
    }

    // Grava o formulário como um novo no ACTO.
    async function salvarComoNovo(nome) {
      showOv('Criando novo formulário...');
      try {
        // opções internas de radio/combo precisam ir embutidas no Inserir
        await embutirOpcoesInternas(campos);
        const payload = montarPayloadInserir(nome, formRaw.descricao, campos);
        // o Inserir cria o Consumos vazio: guarda o conteúdo para entregar no fim
        const consumosItens = csConsumosComConteudo([{ formulario: nome, campos }]).map(it => ({ ...it, semPar: [] }));

        const r = await fetch(ACTO + '/api/Formulario/Inserir', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const txt = await r.text();
        let resp; try { resp = JSON.parse(txt); } catch { resp = { message: txt }; }
        if (!r.ok || resp?.result === false) {
          hideOv();
          showErr('canvasErr', 'Erro ao criar formulário: ' + (resp?.message || resp?.error || 'HTTP ' + r.status));
          return;
        }
        const novoCod = resp?.data?.codFormulario;
        showOv('✓ Formulário "' + nome + '" criado' + (novoCod ? ' (cod ' + novoCod + ')' : '') + '! Carregando...');
        await new Promise(res => setTimeout(res, 1500));
        hideOv();
        if (novoCod) {
          selEtapa = { codFormulario: novoCod, nome, nomeEtapa: '' };
          await openForm(selEtapa);
          showToast('applyToast', '✓ Novo formulário criado e carregado do ACTO.');
        }
        abrirConsumosPendentesModal(consumosItens, 'Formulário novo, ainda sem fluxo: o conteúdo mantém os IDs dos campos de origem. '
          + 'Depois de vincular o formulário a um fluxo, cole pelo "Dados" e confira as tags.');
      } catch (e) {
        hideOv();
        showErr('canvasErr', 'Erro ao criar formulário: ' + e.message);
      }
    }

    // ── COPIAR PARA OUTRO CLIENTE ─────────────────────────────────────────
    // Lê os formulários no cliente ORIGEM, troca o bearer para o cliente
    // DESTINO (select-client), cria como NOVOS via Formulario/Inserir e
    // volta ao cliente original.
    let copiarModo = 'form';

    // Seleciona um cliente pelo código.
    async function selecionarClientePorId(clientId) {
      const sigaToken = localStorage.getItem(SIGA_TOKEN_KEY);
      const r = await fetch(SIGA_API + '/api/acto/select-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + sigaToken },
        body: JSON.stringify({ clientId })
      });
      if (!r.ok) throw new Error('Falha ao selecionar cliente (HTTP ' + r.status + ')');
    }

    let copDestino = null;
    let copCatalogoDe = '';   // destino cujo catálogo está na tela
    let copFormsOrigem = [];
    let copEtapasOrigem = [];
    let copServicosDestino = [];
    let copCopiasOrigem = [];
    let copAcoesColeta = null;
    let copAlertasOrigem = { alertas: [], eventos: [], falhas: [] };
    let copPdfOrigem = { layouts: [], caixas: [], campos: [] };
    let copRelatorio = null, copOrigemRetrato = null;   // relatório e origem para a conferência final
    let copAvisosSan = [];
    let copSubformsOrigem = {};
    let copEntNegRemovidos = [];
    let copOpts = { forms: true, invis: true, integ: true, copias: true, acoes: true, alertas: true, pdf: true, entNeg: false, subformMode: 'migrar' };

    // formulários: invisibilidades, integrações e cópias de campo dependem deles
    function copOpcoesChange() {
      const on = copiarModo === 'form' || $('copOptForms').checked;
      document.querySelectorAll('#copOpcoes .cop-dep').forEach(c => {
        c.disabled = !on;
        if (!on) c.checked = false;
      });
      $('copOptEntNeg').disabled = !on;
      $('copOptSubform').disabled = !on;
    }

    let copCrossEnv = false;

    // Grupos de clientes de destino: os deste ambiente e os dos outros (ou a opção de entrar neles).
    function copGruposDestino() {
      const opcao = (valor, texto) => `<option value="${esc(valor)}">${esc(texto)}</option>`;
      const grupo = (rotulo, opcoes) => `<optgroup label="${esc(rotulo)}">${opcoes}</optgroup>`;
      let html = '';
      const doAtual = paramClientes.map((c, i) => ({ c, i })).filter(x => x.i !== activeClientIdx)
        .map(x => opcao(String(x.i), x.c.chave + ' (cod ' + x.c.valor + ')')).join('');
      if (doAtual) html += grupo('Neste ambiente (' + ((ACTO_ENVS[activeEnvKey] || {}).label || activeEnvKey) + ')', doAtual);
      for (const [ek, env] of Object.entries(ACTO_ENVS)) {
        if (ek === activeEnvKey) continue;
        const clientes = envSessions[ek]?.clientes || [];
        html += grupo(env.label, clientes.length
          ? clientes.map((c, ci) => opcao(ek + ':' + ci, '[' + env.label + '] ' + c.chave + ' (cod ' + c.valor + ')')).join('')
          : opcao('entrar:' + ek, 'Entrar em ' + env.label + ' para ver os clientes…'));
      }
      return html;
    }

    // Destinos: clientes do ambiente atual e dos outros; ambiente sem login vira opção para entrar.
    function copListarDestinos(preferido = '') {
      $('copCliente').innerHTML = '<option value="">Escolha o cliente de destino…</option>' + copGruposDestino();
      $('copCliente').value = preferido;
    }

    // Título conforme o destino escolhido.
    function copTituloDestino(outroAmbiente) {
      $('copTitle').textContent = (copiarModo === 'form' ? 'Copiar formulário' : 'Clonar fluxo')
        + (outroAmbiente ? ' para outro ambiente' : ' para outro cliente');
    }

    // Ambiente sem login (ou com a sessão vencida) pede a senha e já lista os clientes dele.
    async function copDestinoEscolhido() {
      const valor = $('copCliente').value;
      if (valor.includes(':')) {
        const entrar = valor.startsWith('entrar:');
        const ek = entrar ? valor.slice('entrar:'.length) : valor.split(':')[0];
        if (entrar || !(await validarEnvSession(ek))) {
          const auth = await askEnvAuth(ek);
          const ok = auth && await autenticarEnvParaCache(ek, auth.pass);
          copListarDestinos(ok ? ek + ':0' : '');
        }
      }
      copTituloDestino($('copCliente').value.includes(':'));
      return copCarregarCatalogoDestino();
    }

    // Destino escolhido na lista: { envKey (outro ambiente) ou null, cliente }.
    function copDestinoDaLista(valor) {
      if (valor.includes(':')) {
        const [ek, ci] = valor.split(':');
        return { envKey: ek, cliente: envSessions[ek]?.clientes?.[parseInt(ci, 10)] };
      }
      return { envKey: null, cliente: paramClientes[parseInt(valor, 10)] };
    }

    // Aponta a tela para outro ambiente (ou de volta).
    function copAtivarAmbiente(envKey, token) {
      activeEnvKey = envKey;
      ACTO = getBackend(); FLUXOS_URL = getFluxosUrl();
      localStorage.setItem(SIGA_TOKEN_KEY, token);
      sessionStorage.setItem('acto_tok', token);
      sessionStorage.setItem('acto_envKey', envKey);
    }

    // Executa fn com o ACTO no destino e volta para a origem.
    async function copNoDestino(destino, fn) {
      const envOrigem = activeEnvKey, token = localStorage.getItem(SIGA_TOKEN_KEY);
      try {
        if (destino.envKey) copAtivarAmbiente(destino.envKey, envSessions[destino.envKey].token);
        await pgRetomarCliente(destino.cliente, activeEnvKey)();
        return await fn();
      } finally {
        if (destino.envKey) copAtivarAmbiente(envOrigem, token);
        else await voltarClienteOrigem(paramClientes[activeClientIdx]);
      }
    }

    // Catálogo do destino na própria 1ª tela, como na clonagem neste cliente.
    async function copCarregarCatalogoDestino() {
      const valor = $('copCliente').value;
      const destino = valor && !valor.startsWith('entrar:') ? copDestinoDaLista(valor) : null;
      const mostrar = copiarModo === 'fluxo' && !!destino?.cliente;
      $('copServWrap').style.display = mostrar ? '' : 'none';
      copCatalogoDe = ''; copServicosDestino = [];
      if (!mostrar) return;
      catalogoRecargaReset('cop');
      catModoServico('cpd', 'existente');
      $('cpdModoNovo').disabled = true;
      $('copServBusca').value = '';
      $('cpdStatus').textContent = '';
      $('copServLista').innerHTML = '<option value="" disabled>Carregando serviços livres...</option>';
      showOv('Carregando o catálogo de "' + destino.cliente.chave + '"...');
      try {
        await copNoDestino(destino, async () => {
          copServicosDestino = await carregarServicosLivres();
          // as pastas do "novo serviço" também precisam vir do destino
          catPastasCtx = 'destino:' + valor;
          await catPrepararNovoServico('cpd', { nome: $('copNomeFluxo').value.trim(), descricao: selFluxo?.descricao || '' });
        });
        copCatalogoDe = valor;
        $('cpdModoNovo').disabled = false;
        renderServicosDestino('');
      } catch (e) {
        $('copServLista').innerHTML = '<option value="" disabled>Erro ao carregar o catálogo: ' + esc(e.message) + '</option>';
      } finally {
        catPastasCtx = '';
        hideOv();
      }
    }

    // Abre a cópia para outro cliente.
    function abrirCopiarModal(modo, crossEnv) {
      if (modo === 'form' && (!formRaw || !campos.length)) { alert('Carregue um formulário primeiro.'); return; }
      if (modo === 'fluxo' && !etapas.length) { alert('Abra um fluxo com formulários primeiro.'); return; }
      if (activeClientIdx < 0) { alert('Nenhum cliente ativo.'); return; }
      copiarModo = modo;
      copCrossEnv = !!crossEnv;
      copDestino = null;
      $('copPasso1').style.display = '';
      $('copTitle').textContent = crossEnv
        ? (modo === 'form' ? 'Copiar formulário para outro ambiente' : 'Clonar fluxo para outro ambiente')
        : (modo === 'form' ? 'Copiar formulário para outro cliente' : 'Clonar fluxo para outro cliente');
      $('copNomeWrap').style.display = modo === 'form' ? '' : 'none';
      $('copNomeFluxoWrap').style.display = modo === 'fluxo' ? '' : 'none';
      $('copOpcoesWrap').style.display = modo === 'fluxo' ? '' : 'none';
      $('copEntNegWrap').style.display = 'none';   // sempre copia o campo e pergunta a entidade no destino
      $('copSubformWrap').style.display = '';
      if (modo === 'fluxo') { ['copOptForms', 'copOptInvis', 'copOptInteg', 'copOptCopias', 'copOptAcoes', 'copOptAlertas', 'copOptEventos', 'copOptPdf'].forEach(id => $(id).checked = true); }
      $('copOptEntNeg').checked = true;
      $('copOptSubform').value = 'migrar';
      copOpcoesChange();
      if (modo === 'form') $('copNome').value = (formRaw.nome || '');
      if (modo === 'fluxo') $('copNomeFluxo').value = (selFluxo?.nome || '');
      $('copNomesWrap').style.display = modo === 'fluxo' ? '' : 'none';
      $('copNomes').innerHTML = '';
      if (modo === 'fluxo') copRenderNomes('cop', $('copNomeFluxo').value);
      $('copInfo').textContent = modo === 'form'
        ? 'O formulário atual será criado como NOVO no cliente de destino.'
        : 'O fluxo será CRIADO no destino com as mesmas etapas; os ' + etapas.length + ' formulário(s) serão recriados e vinculados às etapas.';
      $('btnConfirmarCopiar').textContent = modo === 'form' ? 'Copiar' : 'Clonar';
      // Destinos de todos os ambientes; "Entre ambientes" já começa em outro ambiente
      copListarDestinos();
      const primeiro = [...$('copCliente').options].find(o => o.value && !o.value.startsWith('entrar:')
        && o.value.includes(':') === copCrossEnv);
      $('copCliente').value = primeiro ? primeiro.value : '';
      copTituloDestino(copCrossEnv);
      $('copiarModal').classList.add('on');
      copCarregarCatalogoDestino();
    }
    // Fecha a janela de cópia.
    async function fecharCopiarModal(interno = false) {
      if (!interno && $('btnConfirmarCopiar').disabled) return;
      catalogoRecargaReset('cop');
      $('copiarModal').classList.remove('on');
    }

    // Confirma a cópia.
    async function confirmarCopiar() {
      const destino = $('copCliente').value;
      if (destino.startsWith('entrar:')) return copDestinoEscolhido();
      copCrossEnv = destino.includes(':');   // o destino decide se é outro ambiente
      if (copiarModo === 'form') return copiarFormularioParaCliente();
      return copClonarFluxoNoDestino(destino);
    }

    // Clona com o serviço já escolhido na tela: lê a origem, vai ao destino e cria.
    async function copClonarFluxoNoDestino(destino) {
      if (!destino) { alert('Selecione o cliente de destino.'); return; }
      if (copCatalogoDe !== destino) { await copCarregarCatalogoDestino(); return; }
      if (catModoNovo('cpd')) {
        try { catLerNovoServico('cpd'); } catch (e) { $('cpdStatus').textContent = e.message; return; }
      } else if (!copServicosDestino.some(s => s.checked)) {
        $('cpdStatus').textContent = 'Selecione o serviço no destino ou crie um novo.';
        return;
      }
      $('cpdStatus').textContent = '';
      if (!(await avancarCopiaFluxo())) return;
      // desistência depois da leitura (ex.: não confirmar o novo serviço): volta à origem
      if (!(await criarFluxoNoDestino())) await copVoltarOrigem();
    }

    // Volta o ACTO para a origem da clonagem.
    async function copVoltarOrigem() {
      if (copDestEnvKey) copAtivarAmbiente(copOrigemEnvKey, copOrigemToken);
      else await voltarClienteOrigem(paramClientes[activeClientIdx]);
    }

    // Radio/Combo: as opções NÃO vêm no PesquisarCampos. O endpoint oficial do
    // ACTO (ver HAR "form original") é CarregarDominioCat, por codFormularioCampo:
    //   GET /Formulario/CarregarDominioCat?codCatalogo=-1&codFormularioCampo=<id>&configuracao=true
    //   → { data: { dominios:[{id,codFonte,valor,descricao,selecionado,externo,
    //       fonteOrigem,idMongo,ordenacao}], externo, codFormularioCampo } }
    // `data.externo === 2` (ou o campo ter codDomProcesso>0) marca fonte EXTERNA
    // (tabela padrão do ambiente). Antes este helper batia num endpoint que não
    // existe (Formulario/CarregarDominio) e PULAVA os externos — por isso nem os
    // valores internos nem os externos eram carregados. Agora:
    //  • INTERNO: embute as opções com codFonte 0 → o Inserir cria uma fonte NOVA
    //    idêntica (mesmos textos e MESMOS VALORES);
    //  • EXTERNO: PRESERVA o vínculo (codDomProcesso/externo=2) e carrega os
    //    valores resolvidos no campo (para exibição/verificação) — NÃO vira fonte
    //    estática (montarPayloadInserir não envia essas opções quando há
    //    codDomProcesso, então o Inserir re-resolve pela tabela do ambiente).
    // Retorna { campos, falhas } — falha de hidratação é SURFACED, nunca engolida.
    // Na abertura para edição, o vínculo externo basta; o modal de itens busca
    // os valores sob demanda. Clones/base conservam a leitura completa padrão.
    async function embutirOpcoesInternas(camposArr, { preservarIds = false, somenteInternas = false, lerJson = null, interromperFalha = false } = {}) {
      const falhas = [];
      const camposFalhos = [];
      for (const c of camposArr) {
        if (![5, 7].includes(Number(c.codCampo))) continue;
        if (Array.isArray(c.opcoes) && c.opcoes.length) continue;   // já veio preenchido
        const ext = campoTemFonteExterna(c);
        if (somenteInternas && ext) continue;
        if (!ext && !(parseInt(c.codFonte, 10) > 0)) continue;      // sem fonte interna nem domínio: nada a carregar
        try {
          const url = ACTO + '/api/Formulario/CarregarDominioCat?codCatalogo=-1&codFormularioCampo=' + c.codFormularioCampo + '&configuracao=true';
          let d;
          if (lerJson) d = await lerJson(url, 'opções do campo "' + (c.nome || c.codFormularioCampo) + '"');
          else {
            const r = await fetchRetry(url);
            d = await r.json().catch(() => ({}));
            if (!r.ok || d?.result === false) throw new Error(d?.message || ('HTTP ' + r.status));
          }
          const data = d?.data || {};
          const dominios = Array.isArray(data.dominios) ? data.dominios : extrairArray(d);
          const isExternal = ext || Number(data.externo) === 2;
          if (!Array.isArray(dominios) || !dominios.length) {
            // interno sem opções é suspeito (a fonte deveria ter valores); externo
            // pode legitimamente resolver só no ACTO — não trata como falha.
            if (!isExternal) {
              if (interromperFalha) throw new Error('Fonte interna sem opções retornadas');
              falhas.push((c.nome || c.codFormularioCampo) + ': sem opções retornadas');
              camposFalhos.push(c.nome || c.codFormularioCampo);
            }
            await pausa(60);
            continue;
          }
          if (isExternal) {
            c.opcoes = dominios.map((o, i) => ({
              id: o.id, codFonte: o.codFonte,
              valor: String(o.valor ?? o.id ?? ''),
              descricao: String(o.descricao ?? o.nome ?? o.valor ?? ''),
              selecionado: parseInt(o.selecionado, 10) ? 1 : 0,
              selecionadoDesc: parseInt(o.selecionado, 10) ? 'Sim' : 'Não',
              externo: o.externo ?? 0, fonteOrigem: o.fonteOrigem, idMongo: o.idMongo,
              ordenacao: o.ordenacao ?? (i + 1)
            }));
            c.externo = 2;   // preserva a natureza EXTERNA (não vira fonte estática)
            c.origemFonte = 2;
          } else {
            c.opcoes = dominios.map((o, i) => {
              const valor = String(o.valor ?? o.id ?? '');
              const sel = parseInt(o.selecionado, 10) ? 1 : (String(c.valor ?? '') === valor ? 1 : 0);
              return {
                descricao: String(o.descricao ?? o.nome ?? valor), valor,
                selecionado: sel, selecionadoDesc: sel ? 'Sim' : 'Não',
                externo: 0, id: i + 1, ordenacao: i + 1,
                ...(preservarIds ? { id: o.id, codFonte: o.codFonte, ordenacao: o.ordenacao ?? (i + 1) } : {})
              };
            });
            c.codFonte = preservarIds ? (Number(c.codFonte) || Number(dominios[0]?.codFonte) || 0) : 0;
            c.origemFonte = 0;
            c.externo = 0;
          }
          await pausa(60);
        } catch (e) {
          if (interromperFalha) throw copErroLeitura('as opções do campo "' + (c.nome || c.codFormularioCampo) +
            '" (código ' + c.codFormularioCampo + (c.codFormulario ? '; formulário ' + c.codFormulario : '') + ')', e);
          falhas.push((c.nome || c.codFormularioCampo) + ': ' + e.message);
          camposFalhos.push(c.nome || c.codFormularioCampo);
        }
      }
      return { campos: camposArr, falhas, camposFalhos };
    }

    // ── sanitização p/ clone ENTRE AMBIENTES ──
    // Bancos diferentes: IDs de Entidade de Negócio, domínio e subformulário
    // da origem não existem no destino (ORA-02291 FK violada). Remove/converte
    // os vínculos; subformulários são LIDOS na origem para recriação no destino.
    function toResumoValor(v, limite) {
      limite = limite || 140;
      if (v === null || v === undefined) return '';
      let txt = '';
      if (typeof v === 'string') txt = v;
      else {
        try { txt = JSON.stringify(v); } catch { txt = String(v); }
      }
      txt = String(txt).replace(/\s+/g, ' ').trim();
      return txt.length > limite ? (txt.slice(0, limite) + '...') : txt;
    }

    // Acha referências de entidade de negócio no objeto.
    function coletarParesEntidadeNegocioDeep(valor, pares, caminho, vistos) {
      if (!valor || typeof valor !== 'object') return;
      vistos = vistos || new Set();
      if (vistos.has(valor)) return;
      vistos.add(valor);
      if (Array.isArray(valor)) {
        valor.forEach((item, idx) => coletarParesEntidadeNegocioDeep(item, pares, (caminho ? (caminho + '[' + idx + ']') : ('[' + idx + ']')), vistos));
        return;
      }
      for (const k of Object.keys(valor)) {
        const p = caminho ? (caminho + '.' + k) : k;
        const filho = valor[k];
        if (/entneg|entidade(negocio|destino)/i.test(k)) {
          pares.push(p + '=' + toResumoValor(filho, 100));
        }
        if (typeof filho === 'string') {
          const s = filho.trim();
          if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
            try {
              const parsed = JSON.parse(filho);
              coletarParesEntidadeNegocioDeep(parsed, pares, p, vistos);
            } catch (_) { /* ignora JSON inválido */ }
          }
        } else if (filho && typeof filho === 'object') {
          coletarParesEntidadeNegocioDeep(filho, pares, p, vistos);
        }
      }
    }

    // Resumo da entidade original de um campo.
    function resumoEntidadeNegocioOriginal(campo) {
      const partes = [];
      if (campo.valor !== undefined && campo.valor !== null && String(campo.valor).trim() !== '') {
        partes.push('valor=' + toResumoValor(campo.valor, 120));
      }
      if (campo.valorInicial !== undefined && campo.valorInicial !== null && String(campo.valorInicial).trim() !== '') {
        partes.push('valorInicial=' + toResumoValor(campo.valorInicial, 120));
      }
      const pares = [];
      coletarParesEntidadeNegocioDeep(campo, pares, '', new Set());
      if (pares.length) partes.push('vinculos=' + pares.slice(0, 6).join(', ') + (pares.length > 6 ? ', ...' : ''));
      return partes.join(' | ') || '(sem valor informado)';
    }

    // Anota campo de entidade removido no clone.
    function registrarCampoEntNegRemovido(cfg, nomeCampo, campoOriginal) {
      if (!cfg || !Array.isArray(cfg.entNegRemovidos)) return;
      cfg.entNegRemovidos.push({
        formulario: cfg.formNome || '',
        etapas: Array.isArray(cfg.etapas) ? cfg.etapas.slice() : [],
        campo: nomeCampo,
        valorOriginal: resumoEntidadeNegocioOriginal(campoOriginal)
      });
    }

    // Mensagem dos campos de entidade removidos.
    function formatarMsgEntNegRemovidos(removidos) {
      if (!Array.isArray(removidos) || !removidos.length) return '';
      const linhas = removidos.map((r, i) => {
        const etapaTxt = (r.etapas && r.etapas.length) ? r.etapas.join(' / ') : '(sem etapa)';
        const formTxt = r.formulario ? (r.formulario + ' | ') : '';
        return (i + 1) + '. ' + formTxt + 'Campo: ' + r.campo + ' | Etapa(s): ' + etapaTxt + ' | Valor original: ' + r.valorOriginal;
      });
      return '\n\nCampos de Entidade de Negócio não criados:\n' + linhas.join('\n');
    }

    // Remove referências de entidade de negócio.
    function limparEntidadeNegocioDeep(valor, vistos) {
      let alterou = false;
      if (!valor || typeof valor !== 'object') return false;
      vistos = vistos || new Set();
      if (vistos.has(valor)) return false;
      vistos.add(valor);
      if (Array.isArray(valor)) {
        for (const item of valor) if (limparEntidadeNegocioDeep(item, vistos)) alterou = true;
        return alterou;
      }
      for (const k of Object.keys(valor)) {
        if (/entneg|entidade(negocio|destino)/i.test(k)) {
          delete valor[k];
          alterou = true;
          continue;
        }
        const filho = valor[k];
        if (typeof filho === 'string') {
          const s = filho.trim();
          if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
            try {
              const parsed = JSON.parse(filho);
              if (limparEntidadeNegocioDeep(parsed, vistos)) {
                valor[k] = JSON.stringify(parsed);
                alterou = true;
              }
            } catch (_) { /* mantém string original */ }
          }
        } else if (filho && typeof filho === 'object') {
          if (limparEntidadeNegocioDeep(filho, vistos)) alterou = true;
        }
      }
      return alterou;
    }

    // Exclusivo da coleta do clone, antes das escritas. Só contexto conhecido
    // entra no texto: nunca message/body da API nem erros brutos de JSON.parse.
    function copErroLeitura(alvo, causa) {
      if (causa?.copLeitura) return causa;
      if (causa?.leituraTipo === 'cancelada') return Object.assign(new Error(
        'Leitura cancelada. Suas escolhas foram mantidas. Nenhuma gravação foi iniciada no destino.'),
        { copLeitura: true, copCancelada: true });
      const orientacao = causa?.leituraTipo === 'transporte'
        ? 'A conexão foi interrompida ou a resposta não chegou completa. Verifique a conexão e tente novamente. Se persistir, peça ao suporte para verificar o acesso ao SIGA.'
        : causa?.leituraTipo === 'http'
          ? 'A consulta recebeu HTTP ' + causa.status + '. Tente novamente. Se persistir, peça ao suporte para verificar o acesso ao SIGA/ACTO.'
          : causa?.leituraTipo === 'resposta'
            ? 'A consulta recebeu uma resposta inválida ou incompleta. Tente novamente. Se persistir, peça ao suporte para verificar a consulta na origem.'
            : 'Tente novamente. Se o problema persistir, revise o formulário e os campos indicados na origem.';
      return Object.assign(new Error('Não foi possível ler ' + alvo +
        '. ' + orientacao +
        ' Nenhuma gravação foi iniciada no destino.'), { copLeitura: true });
    }

    let copLeituraCamposCtrl = null;
    // Cancela a leitura de campos em andamento.
    function copCancelarLeituraCampos() {
      $('copCancelarLeitura').disabled = true;
      $('copLeituraBytes').textContent = 'Cancelando leitura...';
      copLeituraCamposCtrl?.abort();
    }

    // Lê dados na origem da cópia.
    async function copLerDadosOrigem(url, nome) {
      if (new URL(url).pathname !== '/api/Formulario/PesquisarCampos') return iaLerDadosCadastro(url, nome);
      const ctrl = new AbortController();
      copLeituraCamposCtrl = ctrl;
      const focoAnterior = document.activeElement;
      $('copLeituraCampos').style.display = '';
      $('copCancelarLeitura').disabled = false;
      $('copLeituraBytes').textContent = 'Aguardando resposta do servidor. A leitura não tem limite de tempo no Editor.';
      $('copLeituraBarra').removeAttribute('value');
      showOv('Lendo ' + nome + '...');
      $('copCancelarLeitura').focus();
      let leitor;
      try {
        let r, txt;
        try {
          r = await fetch(url, {
            method: 'GET', headers: { Accept: 'application/json', Authorization: 'Bearer ' + sessionStorage.getItem('acto_tok') },
            signal: ctrl.signal
          });
          if (!r.ok) throw Object.assign(new Error('Consulta recusada'), { leituraTipo: 'http', status: r.status });
          if (!r.body) throw new Error('Resposta sem corpo');
          leitor = r.body.getReader();
          // Fetch entrega bytes descomprimidos; Content-Length pode medir gzip.
          const tamanho = Number(r.headers.get('content-length'));
          const total = !r.headers.get('content-encoding') && Number.isSafeInteger(tamanho) && tamanho > 0 ? tamanho : null;
          const partes = [], decoder = new TextDecoder();
          let recebidos = 0, atualizadoEm = 0;
          const tamanhoTexto = bytes => (bytes / 1000000).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' MB';
          while (true) {
            const { done, value } = await leitor.read();
            if (done) break;
            recebidos += value.byteLength;
            partes.push(decoder.decode(value, { stream: true }));
            if (!atualizadoEm || performance.now() - atualizadoEm >= 500) {
              atualizadoEm = performance.now();
              const percentual = total ? Math.min(99, Math.floor(recebidos * 100 / total)) : null;
              $('copLeituraBytes').textContent = 'Recebidos ' + tamanhoTexto(recebidos) +
                (total ? ' de ' + tamanhoTexto(total) + ' (' + percentual + '%)' : ' — total não informado pelo servidor');
              if (total) $('copLeituraBarra').value = percentual / 100;
            }
          }
          partes.push(decoder.decode());
          txt = partes.join('');
          ctrl.signal.throwIfAborted();
          $('copLeituraBytes').textContent = 'Transferência concluída: ' + tamanhoTexto(recebidos) + '. Conferindo os dados...';
          $('copLeituraBarra').value = 1;
        } catch (e) {
          if (ctrl.signal.aborted) throw Object.assign(new Error('Leitura cancelada'), { leituraTipo: 'cancelada' });
          if (e.leituraTipo) throw e;
          throw Object.assign(new Error('A resposta não chegou completa'), { leituraTipo: 'transporte' });
        }
        return iaInterpretarLeituraCadastro(r, txt, nome);
      } finally {
        ctrl.abort();
        leitor?.releaseLock();
        copLeituraCamposCtrl = null;
        $('copLeituraCampos').style.display = 'none';
        if (focoAnterior?.isConnected) focoAnterior.focus();
      }
    }

    // Lê um formulário completo na origem.
    async function copLerFormularioOrigem(cod, nome, extras, snapshots) {
      try {
        let f = snapshots?.get(String(cod));
        if (!f) {
          f = await lerFormularioOrigem(cod, nome, {
            lerJson: copLerDadosOrigem, interromperFalha: true, extras: { ...extras, estrito: true }
          });
          if (f.dominiosFalhas.length) throw copErroLeitura('as opções do formulário "' + f.nome +
            '" (campos: ' + f.dominiosCamposFalhos.join(', ') + ')');
          snapshots?.set(String(cod), f);
        }
        // Snapshot da leitura nunca é sanitizado. Etapa e dependência ganham
        // cópias independentes, mesmo que usem o mesmo codFormulario.
        return JSON.parse(JSON.stringify(f));
      } catch (e) {
        if (e.copLeitura) throw e;
        throw copErroLeitura('o formulário "' + (nome || cod) + '" (código ' + cod + ')', e);
      }
    }

    // Valores de um campo ligado a domínio. ListarValoresDominioProcesso é o
    // caminho de sempre; se vier vazio ou falhar (não aparece no HAR de Ribeirão),
    // CarregarDominioCat — que o ACTO de Ribeirão usa e resolve os externos — cobre.
    async function lerValoresDominioCampo(c) {
      try {
        const r = await fetchRetry(ACTO + '/api/DominioProcesso/ListarValoresDominioProcesso?codDomProcesso=' + c.codDomProcesso + '&status=1');
        const vals = extrairArray(await r.json());
        if (Array.isArray(vals) && vals.length) return vals;
      } catch (_) { /* tenta o CarregarDominioCat */ }
      const r2 = await fetchRetry(ACTO + '/api/Formulario/CarregarDominioCat?codCatalogo=-1&codFormularioCampo=' + c.codFormularioCampo + '&configuracao=true');
      const d2 = await r2.json();
      return Array.isArray(d2?.data?.dominios) ? d2.data.dominios : [];
    }

    // ── Entidade de Negócio no clone entre clientes/ambientes ──
    // Os códigos de entidade da origem não valem no destino. Antes de gravar,
    // pergunta ao operador, campo a campo, qual entidade do DESTINO usar. A
    // escolha é lembrada pelo NOME do campo durante o mesmo clone.
    let entNegOrigemCat = [];
    let entNegEstado = null;
    const entNegChaveCampo = c => String(c.nome || c.legenda || '').trim().toLowerCase();

    // Diz se o campo é de entidade de negócio.
    function ehCampoEntidadeNegocio(c) {
      if (!c || typeof c !== 'object') return false;
      return parseInt(c.codCampo, 10) === 21
        || String(c.tipo || '').toUpperCase() === 'ENTIDADENEGOCIO'
        || parseInt(c.codEntidadeNegocio, 10) > 0;
    }

    // Lista as entidades de negócio ativas do cliente/ambiente ATIVO (ACTO e
    // token já apontam para onde a troca de contexto do clone deixou).
    async function listarEntidadesNegocioAtual() {
      const r = await fetchRetry(ACTO + '/api/EntidadeNegocio/Obter?ativo=1&filtro=');
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.result === false) throw new Error(d?.message || ('HTTP ' + r.status));
      return extrairArray(d)
        .map(e => ({ cod: parseInt(e.codEntidadeNegocio, 10), nome: String(e.entidadeCmb || e.nome || '') }))
        .filter(e => e.cod > 0)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));
    }

    // Chamar ainda na ORIGEM: guarda o catálogo só para mostrar o nome da entidade original.
    async function capturarEntidadesOrigemClone(listasDeCampos) {
      entNegOrigemCat = [];
      if (!listasDeCampos.some(l => (l || []).some(ehCampoEntidadeNegocio))) return;
      try { entNegOrigemCat = await listarEntidadesNegocioAtual(); } catch (_) { /* só para exibição */ }
    }

    // Troca referências de entidade de origem por destino.
    function aplicarEntNegDeep(valor, de, para, vistos) {
      if (!valor || typeof valor !== 'object') return;
      vistos = vistos || new Set();
      if (vistos.has(valor)) return;
      vistos.add(valor);
      if (Array.isArray(valor)) { valor.forEach(i => aplicarEntNegDeep(i, de, para, vistos)); return; }
      for (const k of Object.keys(valor)) {
        const f = valor[k];
        if (/^cod(Entidade(Negocio)?|EntNeg)$/i.test(k) && de > 0 && parseInt(f, 10) === de) {
          valor[k] = typeof f === 'string' ? String(para) : para;
          continue;
        }
        if (typeof f === 'string') {
          const s = f.trim();
          if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
            try {
              const parsed = JSON.parse(f);
              const antes = JSON.stringify(parsed);
              aplicarEntNegDeep(parsed, de, para, vistos);
              const depois = JSON.stringify(parsed);
              if (depois !== antes) valor[k] = depois;
            } catch (_) { /* mantém string original */ }
          }
        } else if (f && typeof f === 'object') {
          aplicarEntNegDeep(f, de, para, vistos);
        }
      }
    }

    // Lista entidades do destino para o De/Para.
    function entNegRenderLista() {
      const st = entNegEstado;
      if (!st) return;
      const q = norm($('entNegBusca').value || '');
      const itens = st.lista.filter(e => !q || norm(e.nome).includes(q) || String(e.cod).includes(q));
      $('entNegLista').innerHTML = itens.map(e => {
        const sel = e.cod === st.sel;
        return `<button type="button" role="option" aria-selected="${sel}" data-cod="${e.cod}" onclick="entNegSelecionar(${e.cod})"
          style="display:flex;justify-content:space-between;gap:8px;width:100%;text-align:left;padding:7px 10px;border:0;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer;background:${sel ? 'var(--blue)' : 'transparent'};color:${sel ? '#fff' : 'inherit'}">
          <span>${esc(e.nome || ('#' + e.cod))}</span><span style="font-family:monospace;opacity:.7">${e.cod}</span></button>`;
      }).join('') || '<div style="padding:10px;font-size:12px;color:var(--t3)">' + (st.lista.length ? 'Nenhuma entidade corresponde à busca.' : 'Nenhuma entidade disponível.') + '</div>';
      $('entNegOk').disabled = !st.sel;
    }
    // Marca a entidade escolhida.
    function entNegSelecionar(cod) {
      if (!entNegEstado) return;
      entNegEstado.sel = cod;
      entNegRenderLista();
    }
    // Fecha a escolha de entidade.
    function entNegFechar(ok) {
      const st = entNegEstado;
      if (!st) return;
      entNegEstado = null;
      $('entNegModal').classList.remove('on');
      $('entNegModal').removeEventListener('keydown', entNegTecla);
      try { if (st.anterior && st.anterior.focus) st.anterior.focus(); } catch (_) { /* ignora */ }
      st.resolve(ok && st.sel ? st.sel : null);
    }
    // Atalhos de teclado da escolha de entidade.
    function entNegTecla(ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); entNegFechar(false); }
      else if (ev.key === 'Enter' && ev.target && ev.target.id === 'entNegBusca' && entNegEstado && entNegEstado.sel) {
        ev.preventDefault(); entNegFechar(true);
      }
    }

    // Abre a modal de UM campo; resolve com o código escolhido ou null (cancelou).
    function entNegPerguntar(info) {
      return new Promise(resolve => {
        entNegEstado = { lista: info.lista || [], sel: 0, resolve, anterior: document.activeElement };
        $('entNegProgresso').textContent = 'Campo ' + info.indice + ' de ' + info.total;
        $('entNegCampo').textContent = info.campo;
        $('entNegForm').textContent = info.formulario;
        $('entNegOrig').textContent = info.original;
        const err = $('entNegErro');
        err.textContent = info.erro ? ('Não foi possível listar as entidades de negócio do destino: ' + info.erro + '. Cancele o clone e tente novamente.') : '';
        err.style.display = info.erro ? '' : 'none';
        $('entNegBusca').value = '';
        $('entNegBusca').disabled = !!info.erro;
        entNegRenderLista();
        const m = $('entNegModal');
        m.addEventListener('keydown', entNegTecla);
        m.classList.add('on');
        setTimeout(() => { const f = info.erro ? $('entNegCancelar') : $('entNegBusca'); if (f) f.focus(); }, 30);
      });
    }

    // itens: [{ formulario, campos }] — todos os formulários/subformulários do
    // clone. Estando no contexto do DESTINO, pergunta por campo (uma modal por
    // nome distinto) e grava a escolha nos campos. Devolve avisos p/ o resumo.
    async function resolverEntidadesNegocioClone(itens) {
      const nomes = new Set();
      for (const it of itens) for (const c of (it.campos || [])) if (ehCampoEntidadeNegocio(c)) nomes.add(entNegChaveCampo(c));
      if (!nomes.size) return [];
      let lista = null, erro = '';
      const escolhas = new Map();   // nome normalizado → { cod, nome }
      const avisos = [];
      let indice = 0;
      const cancelar = () => {
        const e = new Error('Clone cancelado: nenhuma entidade de negócio foi escolhida para o destino. Nada foi gravado.');
        e.copCancelada = true;
        return e;
      };
      for (const it of itens) {
        for (const c of (it.campos || [])) {
          if (!ehCampoEntidadeNegocio(c)) continue;
          const chave = entNegChaveCampo(c);
          const de = parseInt(c.codEntidadeNegocio, 10) || 0;
          let esc1 = escolhas.get(chave);
          if (!esc1) {
            if (lista === null) {
              try { lista = await listarEntidadesNegocioAtual(); if (!lista.length) erro = 'nenhuma entidade de negócio ativa no destino'; }
              catch (e) { lista = []; erro = e.message || 'falha na consulta'; }
            }
            const orig = entNegOrigemCat.find(e => e.cod === de);
            const cod = await entNegPerguntar({
              indice: ++indice, total: nomes.size,
              campo: c.legenda && c.nome && c.legenda !== c.nome ? (c.legenda + ' (' + c.nome + ')') : (c.nome || c.legenda || 'campo sem nome'),
              formulario: it.formulario || '(formulário)',
              original: de > 0 ? ((orig ? orig.nome + ' ' : '') + '(cód ' + de + ')') : '(sem entidade definida)',
              lista, erro
            });
            if (!cod) throw cancelar();
            const ent = lista.find(e => e.cod === cod);
            esc1 = { cod, nome: ent ? ent.nome : String(cod) };
            escolhas.set(chave, esc1);
            avisos.push('Campo "' + (c.nome || c.legenda || '?') + '" → entidade de negócio "' + esc1.nome + '" (cód ' + cod + ') no destino');
          }
          aplicarEntNegDeep(c, de, esc1.cod);
          c.codEntidadeNegocio = esc1.cod;
        }
      }
      return avisos;
    }

    // Ajusta campos para clonar em outro ambiente.
    async function sanitizarCamposCrossEnv(camposArr, coleta, cfg) {
      coleta = coleta || { avisos: [], subforms: {} };
      coleta.formulariosOrigem = coleta.formulariosOrigem || new Map();
      cfg = cfg || {};
      const avisos = coleta.avisos;
      const removerEntNeg = !cfg.copiarEntidadeNegocio;
      for (let i = camposArr.length - 1; i >= 0; i--) {
        const c = camposArr[i];
        const nomeC = c.nome || c.legenda || ('campo ' + (c.codFormularioCampo || '?'));
        // Campo do tipo Entidade de Negócio: opcional por escolha do operador
        if ((Number(c.codCampo) === 21 || String(c.tipo || '').toUpperCase() === 'ENTIDADENEGOCIO') && removerEntNeg) {
          const original = JSON.parse(JSON.stringify(c));
          camposArr.splice(i, 1);
          avisos.push(nomeC + ': campo de Entidade de Negócio removido (opção do usuário)');
          registrarCampoEntNegRemovido(cfg, nomeC, original);
          continue;
        }
        // Vínculo com Entidade de Negócio pode estar em qualquer nível (inclui JSON em string)
        if (removerEntNeg && limparEntidadeNegocioDeep(c, new Set())) {
          if (!avisos.includes(nomeC + ': vínculo de Entidade de Negócio removido')) {
            avisos.push(nomeC + ': vínculo de Entidade de Negócio removido');
          }
        }
        // Domínio: embute os valores como fonte interna nova
        if (cfg.crossEnv !== false && parseInt(c.codDomProcesso, 10) > 0) {
          try {
            const vals = await lerValoresDominioCampo(c);
            if (Array.isArray(vals) && vals.length) {
              c.opcoes = vals.map((o, i) => {
                const valor = String(o.valor ?? o.id ?? o.codigo ?? '');
                return {
                  descricao: o.descricao ?? o.nome ?? valor,
                  valor, selecionado: 0, selecionadoDesc: 'Não',
                  externo: 0, id: i + 1, ordenacao: i + 1
                };
              });
              avisos.push(nomeC + ': domínio convertido em lista fixa (' + vals.length + ' valores)');
            } else {
              avisos.push(nomeC + ': domínio da origem removido (sem valores legíveis)');
            }
          } catch (_) {
            avisos.push(nomeC + ': domínio da origem removido (falha ao ler valores)');
          }
          c.codDomProcesso = 0;
          c.codFonte = 0; c.origemFonte = 0; c.externo = 0;
          await pausa(120);
        }
        // Subformulário: opção do usuário decide o que fazer com o vínculo
        const subCod = parseInt(c.codFormularioSub, 10);
        const subformMode = cfg.subformMode || 'migrar';   // 'migrar' | 'semAssociar' | 'naoMigrar'
        if (subCod > 0 && subformMode === 'naoMigrar') {
          c.codFormularioSub = 0;
          avisos.push(nomeC + ': subformulário não migrado (opção do usuário)');
        } else if (subCod > 0 && !coleta.subforms[subCod]) {
          try {
            showOv('Lendo subformulário ' + subCod + ' na origem...');
            const modelo = await copLerFormularioOrigem(subCod, 'SUBFORM_' + subCod, cfg.extras, coleta.formulariosOrigem);
            const arr = modelo.campos;
            // app172.js/tipoInvalidoSubformulario: clonar dependências não torna
            // campos aninhados válidos. A recusa acontece ainda na origem.
            const invalido = arr.find(c => [18, 24, 25, 26, 30, 31].includes(Number(c.codCampo)));
            if (invalido) throw Object.assign(new Error('Subformulário "' + modelo.nome + '" (código ' + subCod +
              '): campo "' + (invalido.nome || invalido.codCampo) + '" de tipo não permitido pelo ACTO.' +
              ' Revise esse campo na origem e tente novamente, ou escolha "Não migrar".' +
              ' Nenhuma gravação foi iniciada no destino.'), { copLeitura: true });
            coleta.subforms[subCod] = modelo;
            const cfgSub = {
              ...cfg,
              formNome: (cfg.formNome ? (cfg.formNome + ' > ') : '') + (coleta.subforms[subCod].nome || ('SUBFORM_' + subCod))
            };
            await sanitizarCamposCrossEnv(arr, coleta, cfgSub);
            if (subformMode === 'semAssociar') {
              // clona o subformulário no destino (para reuso futuro) mas NÃO
              // associa este campo a ele — fica desvinculado por opção do usuário
              c.codFormularioSub = 0;
              avisos.push(nomeC + ': subformulário "' + coleta.subforms[subCod].nome + '" será clonado no destino, mas este campo não será associado a ele (migrado sem associar)');
            } else {
              avisos.push(nomeC + ': subformulário "' + coleta.subforms[subCod].nome + '" será clonado no destino');
            }
          } catch (e) {
            if (e.copLeitura) throw e;
            throw copErroLeitura('o subformulário ' + subCod + ' do campo "' + nomeC + '"');
          }
        } else if (subCod > 0 && subformMode === 'semAssociar' && coleta.subforms[subCod]) {
          // subformulário já coletado por outro campo nesta mesma operação —
          // apenas desvincula este campo específico, sem recriar nada
          c.codFormularioSub = 0;
          avisos.push(nomeC + ': subformulário "' + coleta.subforms[subCod].nome + '" não associado a este campo (migrado sem associar)');
        }
      }
      return coleta;
    }

    // Cria cada subformulário coletado UMA vez no DESTINO.
    // Devolve o mapa cod origem → cod novo para remapear codFormularioSub.
    // Nome não comprova cliente, conteúdo nem permiteSubFormulario. Não
    // reutilizar IDs do catálogo por nome; só IDs criados nesta operação.
    async function criarSubformsNoDestino(subforms, nomesUsados, avisos, opcoesInteg) {
      const mapa = {};
      const itens = Object.entries(subforms);
      for (const [i, [cod, sf]] of itens.entries()) {
        const nomeNovo = nomeDisponivel(sf.nome, nomesUsados);
        showOv('Criando subformulário "' + nomeNovo + '" no destino...');
        const dados = { nome: nomeNovo, descricao: sf.descricao, campos: sf.campos, permiteSubFormulario: true };
        let novoCod;
        try {
          novoCod = await pgItem('Subformulário ' + (i + 1) + '/' + itens.length + ' — ' + nomeNovo, async tentativa => {
            const novo = pg ? await pgCriarFormulario(dados, tentativa) : await inserirFormularioNoDestino(dados);
            if (!(Number(novo) > 0)) throw new Error('Subformulário "' + nomeNovo +
              '" sem código confirmado. Confira o destino antes de tentar novamente.');
            return novo;
          }, { peso: 4 });
        } catch (e) {
          if (!pg || e.pgParada || e.copCancelada) throw e;
          avisos.push('Subformulário "' + sf.nome + '" não foi criado: ' + e.message);
          if (opcoesInteg?.relatorio) rcFalha(opcoesInteg.relatorio, 'Formulários', sf.nome, e.message);
          continue;
        }
        mapa[cod] = novoCod;
        sf.nomeDestino = nomeNovo;
        const ex = await aplicarExtrasFormulario(sf.extras, novoCod, { ...opcoesInteg, mapaSub: mapa, nomeForm: nomeNovo });
        avisos.push('Subformulário "' + sf.nome + '"' + (nomeNovo !== sf.nome ? ' → "' + nomeNovo + '"' : '') +
          ' criado (cod ' + novoCod + '); invisibilidades: ' + ex.regras + ', integrações: ' + ex.integ);
        (ex.avisos || []).forEach(a => avisos.push('Subformulário "' + sf.nome + '" — ' + a));
        if (opcoesInteg?.relatorio) rcFalhas(opcoesInteg.relatorio, 'Invisibilidades e integrações', ex.falhas.map(f => 'Subformulário "' + sf.nome + '" — ' + f));
        else if (ex.falhas.length) avisos.push('Subformulário "' + sf.nome + '" — falhas: ' + ex.falhas.join('; '));
        await pausa(200);
      }
      return mapa;
    }

    // Remapeia codFormularioSub dos campos usando o mapa origem→novo
    function remapearSubforms(camposArr, mapa) {
      camposArr.forEach(c => {
        const v = parseInt(c.codFormularioSub, 10);
        if (v > 0) c.codFormularioSub = mapa[v] || 0;
      });
    }

    // lê um formulário completo no cliente atual (origem)
    async function lerFormularioOrigem(codFormulario, nomeFallback, opcoes) {
      // Clones injetam o leitor com timeout até o fim do corpo; consumidores
      // antigos mantêm seu transporte. O mesmo leitor segue para opções/extras.
      const ler = opcoes?.lerJson || (async url => {
        const r = await fetch(url);
        const d = await r.json();
        if (opcoes?.extras?.estrito && (!r.ok || d?.result === false)) throw new Error('Não foi possível ler o formulário ' + codFormulario + '. Tente novamente.');
        return d;
      });
      const d1 = await ler(ACTO + '/api/Formulario/PesquisarFormularioCodigo?codFormulario=' + codFormulario, 'formulário ' + codFormulario);
      const meta = d1?.data || d1 || {};
      const d2 = await ler(ACTO + '/api/Formulario/PesquisarCampos?codFormulario=' + codFormulario + '&configMode=true', 'campos do formulário ' + codFormulario);
      const raw = d2?.data ?? d2 ?? [];
      const arr = Array.isArray(raw) ? raw : (raw.camposformulario || extrairArray(raw));
      if (!arr.length) throw new Error('Formulário ' + codFormulario + ' sem campos — cópia abortada.');
      // embute as opções internas de radio/combo (fonte do servidor) e carrega
      // os domínios externos — surface falhas de hidratação (não engole).
      const hidr = await embutirOpcoesInternas(arr, opcoes);
      // invisibilidades e integrações do formulário origem
      const extras = await coletarExtrasFormulario(codFormulario, arr, { ...opcoes?.extras, lerJson: opcoes?.lerJson });
      return { nome: meta.nome || nomeFallback || ('FORM_' + codFormulario), descricao: meta.descricao, campos: arr, extras,
        dominiosFalhas: (hidr && hidr.falhas) || [], dominiosCamposFalhos: (hidr && hidr.camposFalhos) || [] };
    }

    // ── vínculo formulário↔etapa (fluxo correto do ACTO) ──
    // O Fluxo/Atualizar NÃO grava codFormulario das etapas; o vínculo real é
    // por etapa: GET Etapa/Carregar → altera codFormulario → PUT Etapa/Atualizar.
    async function vincularFormularioEtapa(codFluxo, codEtapa, sequencia, codFormulario) {
      const rc = await fetchRetry(ACTO + '/api/Etapa/Carregar?codEtapa=' + codEtapa + '&codFluxo=' + codFluxo + '&sequencia=' + (sequencia || 1));
      const dc = await rc.json();
      const et = dc?.data || dc || {};
      if (!et || (et.codEtapa === undefined && et.nome === undefined)) throw new Error('Etapa/Carregar sem dados');
      et.codFormulario = codFormulario;
      const ra = await fetchRetry(ACTO + '/api/Etapa/Atualizar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(et)
      });
      const da = await ra.json().catch(() => ({}));
      if (!ra.ok || da?.result === false) throw new Error(da?.message || 'HTTP ' + ra.status);
    }

    // etapas de um fluxo via fluxograma: [{codEtapa, nome, sequencia}]
    async function etapasDoFluxograma(codFluxo) {
      const qs = 'codEtapa=0&codFluxo=' + codFluxo + '&qtdServico=1&selecao=fluxo';
      const r = await fetchRetry(ACTO + '/api/Fluxo/PesquisarFluxograma?' + qs);
      const d = await r.json();
      const simbolos = Array.isArray((d.data || d || {}).simbolos) ? (d.data || d).simbolos : [];
      return simbolos.filter(n => n.tipo === 'Etapa')
        .map(n => ({
          codEtapa: parseInt(String(n.id).replace(/Etapa$/i, ''), 10) || 0,
          nome: n.label || '',
          sequencia: n.sequencia || 1,
          tipoPDF: Number(n.tipoPDF) === 1 ? 1 : 0
        }))
        .filter(e => e.codEtapa > 0);
    }

    // etapas OFICIAIS de um fluxo (Fluxo/Pesquisar → fluxo.etapas — o
    // fluxograma pode omitir etapas); fallback: nós do fluxograma
    async function etapasDoFluxo(codFluxo) {
      try {
        const r = await fetchRetry(ACTO + '/api/Fluxo/Pesquisar?codFluxo=' + codFluxo);
        const fx = (await r.json())?.data || {};
        if (Array.isArray(fx.etapas) && fx.etapas.length) {
          const lista = fx.etapas
            .map(e => ({
              codEtapa: parseInt(e.codEtapa ?? 0, 10) || 0,
              nome: e.nome || '',
              sequencia: e.sequencia || 0,
              codFormulario: parseInt(e.codFormulario, 10) || 0,
              nomeFormulario: e.nomeFormulario || '',
              tipoPDF: Number(e.tipoPDF) === 1 ? 1 : 0
            }))
            .filter(e => e.nome)
            .sort((a, b) => (a.sequencia || 0) - (b.sequencia || 0));
          // completa codEtapa ausente com os nós do fluxograma (casado por nome)
          if (lista.some(e => !e.codEtapa)) {
            try {
              const doDiagrama = await etapasDoFluxograma(codFluxo);
              const porNome = {};
              doDiagrama.forEach(e => { porNome[String(e.nome).trim().toUpperCase()] = e; });
              lista.forEach(e => {
                if (!e.codEtapa) {
                  const m = porNome[String(e.nome).trim().toUpperCase()];
                  if (m) { e.codEtapa = m.codEtapa; if (!e.sequencia) e.sequencia = m.sequencia; }
                }
              });
            } catch (_) { /* segue com o que tem */ }
          }
          return lista;
        }
      } catch (_) { /* cai no fluxograma */ }
      return etapasDoFluxograma(codFluxo);
    }

    // vincula vários formulários por nome de etapa; retorna placar
    async function vincularFormulariosNasEtapas(codFluxo, formPorEtapa) {
      const normKey = s => String(s || '').trim().toUpperCase();
      const mapa = {};
      Object.keys(formPorEtapa).forEach(k => { mapa[normKey(k)] = formPorEtapa[k]; });
      const ets = (await pgItem('Vínculos — ler etapas', () => etapasDoFluxo(codFluxo), { peso: 0 })).filter(e => e.codEtapa > 0);
      let ok = 0;
      const falhas = [];
      const comForm = ets.filter(et => mapa[normKey(et.nome)] !== undefined);
      for (const [i, et] of comForm.entries()) {
        const cod = mapa[normKey(et.nome)];
        try {
          await pgItem('Vínculo ' + (i + 1) + '/' + comForm.length + ' — ' + et.nome,
            () => vincularFormularioEtapa(codFluxo, et.codEtapa, et.sequencia, cod));
          ok++;
          await pausa(200);
        } catch (e) {
          if (e.pgParada) throw e;
          falhas.push(et.nome + ' (' + e.message + ')');
        }
      }
      return { ok, falhas, total: Object.keys(mapa).length };
    }

    // nomes de formulários já existentes no cliente ATUAL (deduplicação)
    async function nomesFormulariosExistentes({ lerJson = null } = {}) {
      const url = ACTO + '/api/Formulario/PesquisarFormulario?dataCriacaoFim=&dataCriacaoIni=&nome=';
      const dados = lerJson ? await lerJson(url, 'formulários existentes') : await (await fetchRetry(url)).json();
      return new Set(extrairArray(dados).map(f => String(f.nome || '').trim().toUpperCase()));
    }

    // nome → cod dos formulários já existentes no destino ATUAL — usado para
    // reaproveitar um subformulário já clonado em uma operação anterior, em
    // vez de criar uma cópia nova a cada clone de formulário/fluxo.
    async function formulariosExistentesMapa() {
      const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarFormulario?dataCriacaoFim=&dataCriacaoIni=&nome=');
      const mapa = {};
      extrairArray(await r.json()).forEach(f => {
        const cod = f.codFormulario ?? f.cod ?? f.codigo;
        if (cod) mapa[String(f.nome || '').trim().toUpperCase()] = cod;
      });
      return mapa;
    }

    // primeiro nome livre: base → 'base - COPIA' → 'base - COPIA 2' → 3…
    function nomeDisponivel(base, usados) {
      const chave = n => String(n).trim().toUpperCase();
      let nome = base;
      if (!usados.has(chave(nome))) { usados.add(chave(nome)); return nome; }
      nome = base + ' - COPIA';
      let n = 2;
      while (usados.has(chave(nome))) { nome = base + ' - COPIA ' + (n++); }
      usados.add(chave(nome));
      return nome;
    }

    // Normaliza um pedaço de nome (serviço/etapa) para compor nome de fluxo ou
    // formulário no ACTO: MAIÚSCULAS, sem acento, e todo caractere que não seja
    // [A-Z0-9] (inclusive espaço) vira "_"; colapsa "_" repetido e apara as
    // pontas. Mesma família de normalização do nome de campo (iaCriarCampoLocal).
    function iaNomeToken(s) {
      return String(s || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/_{2,}/g, '_')
        .replace(/^_+|_+$/g, '');
    }

    // Próximo nome LIVRE com sufixo numérico crescente: tenta `base`; em colisão,
    // `base_1`, `base_2`, `base_3`… e devolve o PRIMEIRO livre (colisão esparsa
    // base/_1/_3 escolhe _2). Confere tanto contra os nomes já existentes no
    // destino quanto contra os reservados nesta mesma execução — e RESERVA o
    // escolhido em `usados`, para dois itens homônimos do próprio plano não
    // colidirem entre si. Nunca reutiliza/sobrescreve entidade existente: só
    // escolhe um nome que ninguém está usando.
    function iaNomeLivre(base, usados) {
      const chave = n => String(n).trim().toUpperCase();
      if (!usados.has(chave(base))) { usados.add(chave(base)); return base; }
      let n = 1;
      let nome = base + '_' + n;
      while (usados.has(chave(nome))) { nome = base + '_' + (++n); }
      usados.add(chave(nome));
      return nome;
    }

    // ── nomes dos formulários clonados: FOR_<ETAPA>_<fluxo sem "FLX_"> ──
    function copNomeFormularioEtapa(nomeFluxo, etapa) {
      const fluxo = iaNomeToken(nomeFluxo).replace(/^(FLX|FLUXO)_/, '');
      return ['FOR', iaNomeToken(etapa), fluxo].filter(Boolean).join('_');
    }

    // Formulários do fluxo aberto, cada um com a primeira etapa que o usa.
    function copFormulariosDoFluxo() {
      return etapas.filter(e => e.codFormulario > 0).map(e => {
        const etapa = (fluxoEtapasTodas || []).find(x => Number(x.codFormulario) === Number(e.codFormulario));
        return { cod: e.codFormulario, atual: e.nome || '', etapa: etapa?.nome || e.nomeEtapa || '' };
      });
    }

    // Prévia editável dos nomes novos; o que o usuário mudou é mantido.
    function copRenderNomes(prefixo, nomeFluxo) {
      const box = $(prefixo + 'Nomes');
      if (!box) return;
      const editados = {};
      box.querySelectorAll('input[data-editado]').forEach(i => { editados[i.dataset.cod] = i.value; });
      box.innerHTML = copFormulariosDoFluxo().map(f => {
        const editado = editados[f.cod] !== undefined;
        const valor = editado ? editados[f.cod] : f.etapa ? copNomeFormularioEtapa(nomeFluxo, f.etapa) : f.atual;
        return `<div class="cop-nome-form">
          <span>${esc(f.etapa || 'Sem etapa')} · hoje: ${esc(f.atual)}</span>
          <input class="prop-input" type="text" maxlength="200" data-cod="${esc(String(f.cod))}"${editado ? ' data-editado="1"' : ''}
            value="${esc(valor)}" oninput="this.dataset.editado='1'" aria-label="Novo nome do formulário da etapa ${esc(f.etapa)}">
        </div>`;
      }).join('') || '<div style="font-size:12px;color:var(--t3)">Este fluxo não tem formulários.</div>';
    }

    // Nomes escolhidos na tela: { codFormulario: nome }.
    function copNomesEscolhidos(prefixo) {
      const nomes = {};
      $(prefixo + 'Nomes')?.querySelectorAll('input[data-cod]').forEach(i => {
        if (i.value.trim()) nomes[i.dataset.cod] = i.value.trim();
      });
      return nomes;
    }

    // O mesmo formulário pode servir a várias etapas: vincula em todas e nomeia pela primeira.
    function copJuntarEtapas(formularios, etapasOrigem) {
      for (const f of formularios) {
        const doFluxo = etapasOrigem.filter(e => Number(e.codFormulario) === Number(f.codOrigem)).map(e => e.nome);
        f.etapas = [...new Set([...doFluxo, ...(f.etapas || [])])];
      }
    }

    // Nome livre do formulário clonado (escolhido na tela ou pela regra).
    function copNomeNovoFormulario(f, escolhidos, nomeFluxo, usados) {
      const base = escolhidos[f.codOrigem] || (f.etapas?.[0] ? copNomeFormularioEtapa(nomeFluxo, f.etapas[0]) : f.nome);
      return iaNomeLivre(base, usados);
    }