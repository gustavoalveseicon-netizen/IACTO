// Implantação IA · clonar-servico-alertas-etapas
// Clonar fluxo, criar serviço no catálogo, clonar alertas, etapas, cópias de campo e integrações.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── CLONAR FLUXO NO MESMO CLIENTE ────────────────────────────────────
    // Cria o fluxo com as mesmas etapas relacionado a um serviço LIVRE (sem
    // fluxo), copia os formulários, vincula às etapas e recria as cópias de
    // campo entre os novos formulários.
    let clServicosLivres = [];

    // Abre o clone de fluxo no mesmo cliente.
    async function abrirClonarLocalModal() {
      const fluxoId = selFluxo?.codFluxo || selFluxo?.codigo;
      if (!fluxoId || !etapas.length) { alert('Abra um fluxo com formulários primeiro.'); return; }
      $('clNome').value = (selFluxo?.nome || 'FLUXO') + ' - COPIA';
      $('clNomes').innerHTML = '';
      copRenderNomes('cl', $('clNome').value);
      $('clServBusca').value = '';
      catalogoRecargaReset('cl');
      $('clServico').innerHTML = '<option value="">Carregando serviços livres...</option>';
      $('clStatus').textContent = '';
      $('btnClonarLocal').disabled = false;
      catModoServico('cl', 'existente');
      catPrepararNovoServico('cl', { nome: $('clNome').value, descricao: selFluxo?.descricao || '' });
      $('clonarLocalModal').classList.add('on');
      const gen = catalogoGeracao.cl;
      try {
        const lista = await carregarServicosLivres();
        if (gen !== catalogoGeracao.cl) return;   // recarregado ou fechado nesse meio-tempo
        clServicosLivres = lista;
        renderServicosLivres('');
      } catch (e) {
        if (gen !== catalogoGeracao.cl) return;
        $('clServico').innerHTML = '<option value="">Erro: ' + esc(e.message) + '</option>';
      }
    }
    // Fecha o clone local.
    function fecharClonarLocalModal() { catalogoRecargaReset('cl'); $('clonarLocalModal').classList.remove('on'); }

    // serviços do cliente SEM fluxo relacionado: todos (PesquisarServicoFilho)
    // menos os que aparecem em Fluxo/PesquisarServicosFluxoPrimeiros.
    // opcoes.semCache: pede ao ACTO resposta fresca (botão "Recarregar catálogo")
    async function carregarServicosLivres(opcoes = {}) {
      const req = opcoes.semCache ? { cache: 'no-store', headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } } : undefined;
      const rTodos = await fetchRetry(ACTO + '/api/Catalogo/PesquisarServicoFilho?nome=', req);
      if (!rTodos.ok) throw new Error('PesquisarServicoFilho HTTP ' + rTodos.status);
      const todos = extrairArray(await rTodos.json());
      let comFluxo = [];
      try {
        const rCF = await fetchRetry(ACTO + '/api/Fluxo/PesquisarServicosFluxoPrimeiros', req);
        if (rCF.ok) comFluxo = extrairArray(await rCF.json());
      } catch (_) { /* sem a lista, cai no filtro por codFluxo do próprio item */ }
      const usados = new Set(comFluxo.map(s => String(s.codCatalogo ?? s.codigo ?? '')));
      return todos.filter(s =>
        !usados.has(String(s.codCatalogo)) && !(parseInt(s.codFluxo, 10) > 0));
    }

    // Nova lista do catálogo preservando a seleção (por codCatalogo). Devolve
    // também os selecionados que deixaram de estar livres e quantos são novos.
    function mesclarServicosRecarregados(antigos, novos) {
      const k = s => String(s.codCatalogo);
      const sel = new Set((antigos || []).filter(s => s.checked).map(k));
      const conhecidos = new Set((antigos || []).map(k));
      const lista = (novos || []).map(s => {
        const { checked, ...limpo } = s;
        return sel.has(k(s)) ? { ...limpo, checked: true } : limpo;
      });
      const presentes = new Set(lista.map(k));
      return {
        lista,
        sumiram: (antigos || []).filter(s => s.checked && !presentes.has(k(s))).map(s => s.nome || k(s)),
        novos: lista.filter(s => !conhecidos.has(k(s))).length
      };
    }

    // "↻ Recarregar catálogo" dos modais de clone: busca de novo, ignorando
    // cache, os serviços do cliente/ambiente da sessão atual (no passo 2 do
    // clone para outro cliente a sessão já é a do DESTINO). A geração por
    // modal descarta respostas que chegam depois de fechar/reabrir.
    const catalogoGeracao = { cop: 0, cl: 0 };
    // Zera o estado de recarga do catálogo.
    function catalogoRecargaReset(chave) {
      catalogoGeracao[chave]++;
      const b = $(chave + 'RecarregarServ'), st = $(chave + 'ServStatus');
      if (b) { b.disabled = false; b.removeAttribute('aria-busy'); }
      if (st) { st.textContent = ''; st.style.color = 'var(--t3)'; }
    }
    // Recarrega serviços do catálogo sem cache.
    async function recarregarCatalogoServicos(chave, obterAntigos, aplicar) {
      const gen = ++catalogoGeracao[chave];
      const b = $(chave + 'RecarregarServ'), st = $(chave + 'ServStatus');
      b.disabled = true; b.setAttribute('aria-busy', 'true');
      st.style.color = 'var(--t3)';
      st.textContent = 'Recarregando catálogo...';
      try {
        const novos = await carregarServicosLivres({ semCache: true });
        if (catalogoGeracao[chave] !== gen) return;
        const m = mesclarServicosRecarregados(obterAntigos(), novos);
        aplicar(m.lista);
        st.textContent = 'Catálogo atualizado: ' + m.lista.length + ' serviço(s)' +
          (m.novos ? ', ' + m.novos + ' novo(s)' : '') +
          (m.sumiram.length ? '. Seleção desmarcada (não está mais livre): ' + m.sumiram.join(', ') : '') + '.';
      } catch (e) {
        if (catalogoGeracao[chave] !== gen) return;
        st.style.color = 'var(--danger)';
        st.textContent = 'Não foi possível recarregar o catálogo (' + e.message + '). A lista anterior foi mantida.';
      } finally {
        if (catalogoGeracao[chave] === gen) { b.disabled = false; b.removeAttribute('aria-busy'); }
      }
    }

    // Recarrega serviços do destino.
    async function recarregarServicosDestino() {
      if (!copCatalogoDe || copCatalogoDe !== $('copCliente').value) return copCarregarCatalogoDestino();
      showOv('Recarregando o catálogo do destino...');
      try {
        await copNoDestino(copDestinoDaLista(copCatalogoDe), () => recarregarCatalogoServicos('cop', () => copServicosDestino, lista => {
          copServicosDestino = lista;
          renderServicosDestino($('copServBusca').value);
        }));
      } catch (e) {
        $('copServStatus').textContent = 'Não foi possível recarregar o catálogo (' + e.message + ').';
      } finally { hideOv(); }
    }

    // Recarrega serviços sem fluxo.
    function recarregarServicosLivres() {
      return recarregarCatalogoServicos('cl',
        () => clServicosLivres.map(s => ({ ...s, checked: String(s.codCatalogo) === $('clServico').value })),
        lista => {
          const selecionado = (lista.find(s => s.checked) || {}).codCatalogo;
          clServicosLivres = lista.map(({ checked, ...s }) => s);
          renderServicosLivres($('clServBusca').value);
          if (selecionado !== undefined) $('clServico').value = String(selecionado);
        });
    }

    // ── CRIAR SERVIÇO NO CATÁLOGO (Catalogo/Inserir, HAR "CRIAR SERVICO NO CATALOGO") ──
    // Payload: {nome, descricao, tipo:1 (serviço; 0 = pasta), ativo:1,
    // codCatalogoPai (pasta), entidadeNegocio}. A resposta é só {data:true}: o
    // código do serviço novo NÃO vem nela. Ele é descoberto comparando
    // PesquisarServicoFilho (lista todos, com ou sem fluxo) antes e depois —
    // nunca reenviando o POST, que duplicaria o serviço.
    // O mesmo bloco de campos serve ao Novo Fluxo ('nf'), ao rascunho de fluxo
    // ('ia') e ao modal avulso ('ns'); o prefixo separa os ids.
    let catPastas = null, catPastasChave = '', catPastasVoo = null;
    // O clone para outro cliente troca o cliente do token sem mexer em
    // activeClientIdx: sem este marcador, as pastas da ORIGEM seriam
    // oferecidas para um serviço criado no DESTINO.
    let catPastasCtx = '';

    // Carrega as pastas do catálogo.
    async function catCarregarPastas() {
      const chave = String(activeEnvKey || '') + '|' + String(activeClientIdx) + '|' + catPastasCtx;
      if (catPastas && catPastasChave === chave) return catPastas;
      if (catPastasVoo && catPastasVoo.chave === chave) return catPastasVoo.p;
      const p = (async () => {
        const r = await fetchRetry(ACTO + '/api/Catalogo/PesquisarCatalogosTreeView');
        if (!r.ok) throw new Error('PesquisarCatalogosTreeView HTTP ' + r.status);
        const out = [];
        (function andar(nos, caminho) {
          for (const n of nos || []) {
            if (!n || Number(n.tipo) !== 0) continue;   // só pastas recebem serviço
            const rot = (caminho ? caminho + ' › ' : '') + String(n.label || '?');
            out.push({ cod: parseInt(n.codCatalogo || n.id, 10), caminho: rot, ativo: Number(n.ativo) === 1 });
            andar(n.children, rot);
          }
        })(extrairArray(await r.json()), '');
        return out.filter(x => x.cod > 0);
      })();
      catPastasVoo = { chave, p };
      try {
        const lista = await p;
        if (catPastasVoo && catPastasVoo.p === p) { catPastas = lista; catPastasChave = chave; }
        return lista;
      } finally {
        if (catPastasVoo && catPastasVoo.p === p) catPastasVoo = null;
      }
    }

    // HTML do cadastro de novo serviço.
    function catNovoServicoHtml(p) {
      return `<div class="cat-sv-novo">
        <div class="prop-row2 prop-section">
          <div>
            <label class="prop-label" for="${p}SvNome">Nome do servi&ccedil;o</label>
            <input class="prop-input" type="text" id="${p}SvNome" maxlength="200"
              placeholder="Como aparece no catálogo" oninput="catEspelharEntidade('${p}')">
          </div>
          <div>
            <label class="prop-label" for="${p}SvEntidade">Nome da entidade de neg&oacute;cio</label>
            <input class="prop-input" type="text" id="${p}SvEntidade" maxlength="200"
              placeholder="Única no cliente" oninput="this.dataset.editado = '1'">
          </div>
        </div>
        <div class="prop-section">
          <label class="prop-label" for="${p}SvDescricao">Descri&ccedil;&atilde;o do servi&ccedil;o</label>
          <textarea class="prop-input" id="${p}SvDescricao" rows="2" maxlength="2000"
            placeholder="Opcional — sem descrição, vai o nome do serviço"></textarea>
        </div>
        <div class="prop-section">
          <label class="prop-label" for="${p}SvPasta">Pasta do cat&aacute;logo</label>
          <input class="prop-input" type="text" id="${p}SvPastaBusca" placeholder="Pesquisar pasta..."
            aria-label="Pesquisar pasta do catálogo" oninput="catRenderPastas('${p}')" style="margin-bottom:6px">
          <select class="prop-select" id="${p}SvPasta" size="5" style="height:auto">
            <option value="">Carregando pastas...</option>
          </select>
        </div>
      </div>`;
    }

    // Enquanto o usuário não mexe na entidade, ela acompanha o nome (é o que
    // a tela do ACTO sugere e o que o HAR gravou).
    function catEspelharEntidade(p) {
      const ent = $(p + 'SvEntidade');
      if (ent && !ent.dataset.editado) ent.value = $(p + 'SvNome').value;
    }

    // Preenche o seletor de pastas.
    function catRenderPastas(p, codPreferido) {
      const sel = $(p + 'SvPasta');
      if (!sel || !catPastas) return;
      const atual = codPreferido != null ? String(codPreferido) : sel.value;
      const q = norm($(p + 'SvPastaBusca').value || '');
      const lista = catPastas.filter(x => !q || norm(x.caminho).includes(q));
      sel.innerHTML = lista.slice(0, 400).map(x =>
        `<option value="${x.cod}">${esc(x.caminho)}${x.ativo ? '' : ' (inativa)'}</option>`).join('')
        || '<option value="">Nenhuma pasta encontrada</option>';
      if (atual && lista.some(x => String(x.cod) === atual)) sel.value = atual;
    }

    // Pasta pelo nome (exato no último nível, depois contido no caminho);
    // sem nome, "SERVIÇOS EM CONSTRUÇÃO" — onde serviço novo nasce no ACTO.
    function catAcharPasta(nome) {
      if (!catPastas || !catPastas.length) return null;
      const alvo = norm(String(nome || ''));
      const ultimo = x => norm(x.caminho.split(' › ').pop());
      if (alvo) {
        return catPastas.find(x => ultimo(x) === alvo)
          || catPastas.find(x => norm(x.caminho).includes(alvo)) || null;
      }
      return catPastas.find(x => ultimo(x).includes('servicos em construcao')) || null;
    }

    // Monta (uma vez) e preenche o bloco. `dados`: {nome, entidade, descricao, pasta}.
    async function catPrepararNovoServico(p, dados) {
      const box = $(p + 'SvNovo');
      if (!box.dataset.montado) { box.innerHTML = catNovoServicoHtml(p); box.dataset.montado = '1'; }
      if (dados) {
        $(p + 'SvNome').value = String(dados.nome || '').slice(0, 200);
        const ent = $(p + 'SvEntidade');
        ent.value = String(dados.entidade || dados.nome || '').slice(0, 200);
        if (dados.entidade) ent.dataset.editado = '1'; else delete ent.dataset.editado;
        $(p + 'SvDescricao').value = String(dados.descricao || '').slice(0, 2000);
        $(p + 'SvPastaBusca').value = '';
      }
      try {
        await catCarregarPastas();
      } catch (e) {
        $(p + 'SvPasta').innerHTML = '<option value="">Erro ao carregar pastas: ' + esc(e.message) + '</option>';
        return null;
      }
      const atual = parseInt($(p + 'SvPasta').value, 10);
      const alvo = dados && dados.pasta ? catAcharPasta(dados.pasta) : null;
      const escolha = alvo || (atual > 0 ? { cod: atual } : catAcharPasta(''));
      catRenderPastas(p, escolha ? escolha.cod : '');
      return dados && dados.pasta && !alvo ? 'pasta-nao-encontrada' : 'ok';
    }

    // Diz se o modo é criar serviço novo.
    function catModoNovo(p) {
      const r = document.querySelector(`input[name="${p}SvModo"]:checked`);
      return !!r && r.value === 'novo';
    }

    // Alterna "serviço existente" × "criar novo". `forcar` = 'existente'|'novo'.
    function catModoServico(p, forcar) {
      if (forcar) {
        const r = document.querySelector(`input[name="${p}SvModo"][value="${forcar}"]`);
        if (r) r.checked = true;
      }
      const novo = catModoNovo(p);
      $(p + 'SvExistente').style.display = novo ? 'none' : '';
      $(p + 'SvNovo').style.display = novo ? '' : 'none';
      if (novo && !$(p + 'SvNovo').dataset.montado) catPrepararNovoServico(p);
    }

    // Lê e valida o bloco; lança Error com a mensagem para o usuário.
    function catLerNovoServico(p) {
      const nome = ($(p + 'SvNome') && $(p + 'SvNome').value || '').trim();
      const entidade = ($(p + 'SvEntidade') && $(p + 'SvEntidade').value || '').trim();
      const descricao = ($(p + 'SvDescricao') && $(p + 'SvDescricao').value || '').trim();
      const codPai = parseInt($(p + 'SvPasta') && $(p + 'SvPasta').value, 10);
      if (!nome) throw new Error('Informe o nome do novo serviço.');
      if (!entidade) throw new Error('Informe o nome da entidade de negócio do novo serviço.');
      if (!(codPai > 0)) throw new Error('Escolha a pasta do catálogo onde o serviço vai ficar.');
      const pasta = (catPastas || []).find(x => x.cod === codPai);
      return { nome, entidade, descricao: descricao || nome, codCatalogoPai: codPai, pasta: pasta ? pasta.caminho : String(codPai) };
    }

    // Explica a recusa do ACTO.
    function catMsgRecusa(msg, d) {
      const m = String(msg || '').trim();
      if (/entidade.*j[aá] existe/i.test(m)) {
        return `Já existe uma entidade de negócio chamada "${d.entidade}" neste cliente. Informe outro nome de entidade — nada foi criado.`;
      }
      return 'O ACTO recusou a criação do serviço: ' + (m || 'sem mensagem') + '. Nada foi criado.';
    }

    // Cadastra um serviço no catálogo.
    async function criarServicoCatalogo(d) {
      const mesmos = async () => {
        const r = await fetchRetry(ACTO + '/api/Catalogo/PesquisarServicoFilho?nome=');
        if (!r.ok) throw new Error('PesquisarServicoFilho HTTP ' + r.status);
        return extrairArray(await r.json()).filter(s => s && norm(s.nome || '') === norm(d.nome));
      };
      const antes = new Set((await mesmos()).map(s => String(s.codCatalogo)));
      let incerto = '';
      const ctrl = new AbortController();
      const relogio = setTimeout(() => ctrl.abort(), 60000);
      try {
        // fetch simples, sem retentativa: repetir um cadastro que pode ter
        // gravado criaria um segundo serviço com o mesmo nome.
        const r = await fetch(ACTO + '/api/Catalogo/Inserir', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
          body: JSON.stringify({
            nome: d.nome, descricao: d.descricao || d.nome, tipo: 1, ativo: 1,
            codCatalogoPai: d.codCatalogoPai, entidadeNegocio: d.entidade
          })
        });
        const txt = await r.text();
        let resp = null;
        try { resp = JSON.parse(txt); } catch (_) { /* corpo não-JSON: resultado incerto */ }
        if (resp && resp.result === false) throw Object.assign(new Error(catMsgRecusa(resp.message, d)), { recusado: true });
        if (!r.ok || !resp || resp.result !== true) incerto = 'HTTP ' + r.status;
      } catch (e) {
        if (e.recusado) throw e;
        incerto = e.name === 'AbortError' ? 'o ACTO não respondeu em 60 s' : e.message;
      } finally {
        clearTimeout(relogio);
      }
      // O código só aparece relendo a lista; dá um respiro se ainda não veio.
      for (let tent = 0; tent < 3; tent++) {
        if (tent) await pausa(1500);
        const novos = (await mesmos()).filter(s => !antes.has(String(s.codCatalogo)));
        if (novos.length === 1) return novos[0];
        if (novos.length > 1) {
          throw new Error(`Apareceram ${novos.length} serviços novos chamados "${d.nome}" (códigos `
            + novos.map(s => s.codCatalogo).join(', ') + '). Escolha o certo em "Serviço existente" — não crie de novo.');
        }
      }
      if (incerto) {
        throw new Error(`Não sei se o serviço "${d.nome}" foi criado (${incerto}) e ele não apareceu na lista. `
          + 'Confira no catálogo do ACTO antes de tentar de novo, para não duplicar.');
      }
      throw new Error(`O ACTO confirmou a criação de "${d.nome}", mas o serviço ainda não aparece na lista. `
        + 'Recarregue em instantes e escolha-o em "Serviço existente" — não crie de novo.');
    }

    // Depois de criado, o serviço vira "existente" na tela: se a etapa
    // seguinte (criar o fluxo) falhar, tentar de novo não recria o serviço.
    function catAdotarServico(p, lista, servico, renderizar) {
      if (!lista.some(s => String(s.codCatalogo) === String(servico.codCatalogo))) lista.unshift(servico);
      $(p === 'nf' ? 'nfServBusca' : 'iaServBusca').value = '';
      renderizar('');
      catModoServico(p, 'existente');
      $(p === 'nf' ? 'nfServico' : 'iaServico').value = String(servico.codCatalogo);
    }

    // Modal avulso (ação "criar_servico_catalogo" da Ísis, sem fluxo).
    async function abrirNovoServicoModal(dados) {
      if (activeClientIdx < 0) throw new Error('Selecione um cliente primeiro.');
      $('nsStatus').textContent = '';
      $('btnCriarServico').disabled = false;
      $('novoServicoModal').classList.add('on');
      return await catPrepararNovoServico('ns', dados || { nome: '' });
    }
    // Fecha o cadastro de serviço.
    function fecharNovoServicoModal() { $('novoServicoModal').classList.remove('on'); }

    // Cria um serviço avulso.
    async function criarServicoAvulso() {
      let d;
      try { d = catLerNovoServico('ns'); } catch (e) { $('nsStatus').textContent = e.message; return; }
      if (!(await confirmarAsync(`Criar no catálogo do ACTO o serviço "${d.nome}" (entidade "${d.entidade}") na pasta "${d.pasta}"?`, 'Criar serviço'))) return;
      $('btnCriarServico').disabled = true;
      $('nsStatus').textContent = 'Criando serviço no catálogo...';
      try {
        const sv = await criarServicoCatalogo(d);
        $('nsStatus').innerHTML = `<span style="color:var(--success)">✓ Serviço "${esc(sv.nome || d.nome)}" criado (cód ${esc(String(sv.codCatalogo))}).</span> `
          + `<button class="btn-s" type="button" onclick="fecharNovoServicoModal();abrirNovoFluxoModal({codServico:${parseInt(sv.codCatalogo, 10) || 0}})">Criar o fluxo deste serviço</button>`;
      } catch (e) {
        $('nsStatus').textContent = e.message;
        $('btnCriarServico').disabled = false;
      }
    }

    // Lista serviços sem fluxo para o clone.
    function renderServicosLivres(filtro) {
      const q = norm(filtro || '');
      const lista = clServicosLivres.filter(s => !q || norm(s.nome || s.descricao || '').includes(q));
      $('clServico').innerHTML = lista.slice(0, 300).map(s =>
        `<option value="${esc(String(s.codCatalogo))}">${esc(s.nome || '?')} (${esc(String(s.codCatalogo))})</option>`).join('')
        || '<option value="">Nenhum serviço livre encontrado</option>';
    }

    // Filtra serviços sem fluxo.
    function filtrarServicosLivres() { renderServicosLivres($('clServBusca').value); }

    // formulários dependem-se: invisibilidades, integrações e cópias de campo
    // só fazem sentido se os formulários forem clonados
    function clOpcoesChange() {
      const on = $('clOptForms').checked;
      document.querySelectorAll('#clOpcoes .cl-dep').forEach(c => {
        c.disabled = !on;
        if (!on) c.checked = false;
      });
    }

    // ── clone de ALERTAS ─────────────────────────────────────────────────────
    // Coleta os alertas de cada etapa do fluxo origem, com os detalhes de cada
    // canal e o NOME dos campos referenciados (destinatário "campo do
    // formulário"), para remapear no destino por nome de etapa e de campo.
    // lê todos os campos de um fluxo, um objeto {etapaNome, nome, id} por campo,
    // para cruzar por etapa+nome e remapear os IDs no clone dos alertas
    async function camposDoFluxo(fluxoId) {
      const out = [];
      const ets = (await etapasDoFluxo(fluxoId)).filter(e => e.codEtapa > 0 && e.codFormulario > 0);
      const vistos = new Set();
      for (const e of ets) {
        if (vistos.has(e.codFormulario)) continue;
        vistos.add(e.codFormulario);
        try {
          const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + e.codFormulario);
          (r.ok ? extrairArray(await r.json()) : []).forEach(c => {
            if (c.codFormularioCampo) out.push({ etapaNome: e.nome, nome: c.nome || '', id: c.codFormularioCampo });
          });
        } catch (_) { /* pula este form */ }
        await pausa(100);
      }
      return out;
    }

    // troca todas as ocorrências de um ID de campo antigo pelo novo, em texto que
    // possa conter tags do ACTO. O ID aparece como "ID785817" ou "ID785817-1234"
    // (pai-filho); a borda evita casar prefixos (ID785 dentro de ID785817).
    function iaRemapIdsTexto(txt, mapa) {
      if (!txt || typeof txt !== 'string') return txt;
      // duas passadas com placeholder para não reprocessar um ID recém-trocado
      let out = txt;
      const ph = [];
      Object.keys(mapa).forEach((velho, i) => {
        const token = '' + i + '';   // placeholder (área de uso privado, não ocorre no HTML)
        ph.push([token, String(mapa[velho])]);
        // "ID" ou "-" como prefixo cobre o formato pai-filho (ID<pai>-<filho>)
        out = out.replace(new RegExp('(ID|-)' + velho + '(?![0-9])', 'g'), '$1' + token);
      });
      ph.forEach(([token, novo]) => { out = out.split(token).join(novo); });
      return out;
    }

    // Clona o fluxo completo no mesmo cliente.
    async function clonarFluxoMesmoCliente() {
      const fluxoId = selFluxo?.codFluxo || selFluxo?.codigo;
      const nomeFluxo = $('clNome').value.trim();
      if (!nomeFluxo) { $('clStatus').textContent = 'Informe o nome do novo fluxo.'; return; }
      let servico = null, servicoCriadoAgora = null;
      if (catModoNovo('cl')) {
        let dadosSv;
        try { dadosSv = catLerNovoServico('cl'); } catch (e) { $('clStatus').textContent = e.message; return; }
        if (!(await confirmarAsync('Criar no catálogo o serviço "' + dadosSv.nome + '" (entidade "' + dadosSv.entidade
          + '", pasta "' + dadosSv.pasta + '") e, em seguida, clonar o fluxo como "' + nomeFluxo + '"?', 'Criar serviço e clonar'))) return;
        $('btnClonarLocal').disabled = true;
        $('clStatus').textContent = 'Criando serviço no catálogo...';
        showOv('Criando serviço "' + dadosSv.nome + '" no catálogo...');
        try {
          servico = await criarServicoCatalogo(dadosSv);
        } catch (e) {
          $('clStatus').textContent = e.message;
          return;
        } finally {
          hideOv();
          $('btnClonarLocal').disabled = false;
        }
        // Adota: se o clone falhar, o serviço aparece como existente (sem
        // fluxo) na próxima abertura e não é recriado.
        if (!clServicosLivres.some(s => String(s.codCatalogo) === String(servico.codCatalogo))) clServicosLivres.unshift(servico);
        servicoCriadoAgora = servico;
        $('clServBusca').value = '';
        renderServicosLivres('');
        catModoServico('cl', 'existente');
        $('clServico').value = String(servico.codCatalogo);
        $('clStatus').textContent = '✓ Serviço criado (cód ' + servico.codCatalogo + '). Clonando o fluxo...';
      } else {
        const codServ = parseInt($('clServico').value, 10);
        servico = clServicosLivres.find(s => String(s.codCatalogo) === String(codServ));
        if (!servico) { $('clStatus').textContent = 'Selecione o serviço que será relacionado ao novo fluxo ou crie um novo.'; return; }
      }
      // o que clonar (as etapas do fluxo são sempre criadas)
      const opts = {
        forms: $('clOptForms').checked,
        invis: $('clOptInvis').checked,
        integ: $('clOptInteg').checked,
        copias: $('clOptCopias').checked,
        estrut: $('clOptEstrut').checked,
        acoes: $('clOptAcoes').checked,
        alertas: $('clOptAlertas').checked,
        eventos: $('clOptEventos').checked,
        pdf: $('clOptPdf').checked
      };

      $('btnClonarLocal').disabled = true;
      const nomesForms = copNomesEscolhidos('cl');
      fecharClonarLocalModal();
      const naoLidos = [];   // leituras puladas na origem e formulários não criados
      const feitos = [];     // o que já foi gravado (informado se a clonagem for interrompida)
      try {
        ckInicio([{ id: 'ler', rotulo: 'Ler o fluxo de origem (etapas, formulários e configurações)' }], 'Clonagem do fluxo iniciada');
        const cliente = paramClientes[activeClientIdx];
        pgIniciar({ ler: 4 }, cliente ? pgRetomarCliente(cliente, activeEnvKey) : null, 16);
        ckPasso('ler', 'atual');
        // leitura opcional: se for pulada, segue sem o item e avisa no final
        const lerOpcional = async (nome, fn, vazio) => {
          try { return await pgItem('Leitura — ' + nome, fn); }
          catch (e) {
            if (e.pgParada) throw e;
            naoLidos.push(nome + ' (' + e.message + ')');
            return vazio;
          }
        };
        // 1) coleta na origem: etapas OFICIAIS (Fluxo/Pesquisar — o fluxograma
        // pode omitir etapas), formulários e cópias de campo internas
        showOv('Lendo etapas do fluxo origem...');
        const etapasOrigem = await pgItem('Leitura das etapas', () => etapasDoFluxo(fluxoId), { obrigatorio: true });
        const etapasNomes = etapasOrigem.map(e => e.nome);
        if (!etapasNomes.length) etapasNomes.push('ABERTURA');

        const formsOrigem = [];
        const formPorCodOrigem = {};
        if (opts.forms) {
          for (const e of etapas) {
            if (!(e.codFormulario > 0)) continue;
            // o mesmo formulário pode estar em várias etapas: lê uma vez e
            // acumula todas as etapas para o vínculo
            if (formPorCodOrigem[e.codFormulario]) {
              if (e.nomeEtapa) formPorCodOrigem[e.codFormulario].etapas.push(e.nomeEtapa);
              continue;
            }
            showOv('Lendo formulário ' + e.codFormulario + '...');
            const f = await pgItem('Leitura do formulário ' + (e.nome || e.codFormulario),
              () => lerFormularioOrigem(e.codFormulario, e.nome), { obrigatorio: true });
            f.etapas = e.nomeEtapa ? [e.nomeEtapa] : [];
            f.codOrigem = e.codFormulario;
            formPorCodOrigem[e.codFormulario] = f;
            formsOrigem.push(f);
          }
          copJuntarEtapas(formsOrigem, etapasOrigem);
        }

        // ações das etapas (com condições)
        let acoesColeta = null;
        if (opts.acoes) {
          showOv('Lendo ações das etapas...');
          acoesColeta = await lerOpcional('ações', () => coletarAcoesOrigem(fluxoId), null);
        }

        // cópias de campo dependem dos formulários (o mapeamento é por campo)
        let copiasOrigem = [];
        if (opts.forms && opts.copias) {
          showOv('Lendo cópias de campo da origem...');
          copiasOrigem = (await lerOpcional('cópias de campo', () => jsonArr(ACTO + '/api/Fluxo/ObterCopiaCampo?codFluxo=' + fluxoId), []))
            .filter(c => String(c.codFluxoFonte) === String(fluxoId) && String(c.codFluxoDestino) === String(fluxoId));
        }

        // alertas e eventos (etapas e fluxo), coletados da origem
        let alertasOrigem = { alertas: [], eventos: [], falhas: [] };
        if (opts.alertas || opts.eventos) {
          showOv('Lendo alertas e eventos do fluxo...');
          alertasOrigem = await coletarAlertasEventos(fluxoId, opts);
        }

        // Etapa PDF (layout por etapa + caixas de texto) da origem
        let pdfOrigem = { layouts: [], caixas: [], campos: [] };
        if (opts.pdf) {
          showOv('Lendo Etapa PDF do fluxo...');
          pdfOrigem = await lerOpcional('Etapa PDF', () => coletarEtapaPdfFluxo(fluxoId), pdfOrigem);
          naoLidos.push(...(pdfOrigem.falhas || []));
        }

        // estruturas por etapa (com condições) — só a LEITURA acontece aqui;
        // a recriação é o ÚLTIMO passo do clone (depende dos campos novos)
        let estruturasOrigem = null;
        if (opts.forms && opts.estrut) {
          showOv('Lendo estruturas das etapas... 0/0');
          estruturasOrigem = await pgItem('Leitura das estruturas', () => coletarEstruturasFluxo(fluxoId,
            (feitas, total) => showOv('Lendo estruturas das etapas... ' + feitas + '/' + total)), { obrigatorio: true });
        }

        // 2) cria o fluxo relacionado ao serviço livre escolhido
        ckAdd(passosCloneFluxo({
          nomeFluxo, nEtapas: etapasNomes.length, nServicos: 1, subforms: 0, forms: formsOrigem, opts,
          copias: copiasOrigem.length, acoes: acoesColeta?.acoes?.length || 0,
          alertas: alertasOrigem.alertas.length, eventos: alertasOrigem.eventos.length,
          pdf: pdfOrigem.layouts.length + pdfOrigem.caixas.length,
          estruturas: estruturasOrigem?.porEtapa?.length || 0,
          consumos: csConsumosComConteudo(formsOrigem.map(f => ({ formulario: f.nome, campos: f.campos }))).length
        }));
        pgPesos(pgPesosClone({
          forms: formsOrigem, nEtapas: etapasNomes.length, copias: copiasOrigem.length,
          acoes: acoesColeta?.acoes?.length || 0, alertas: alertasOrigem.alertas.length,
          eventos: alertasOrigem.eventos.length, pdf: pdfOrigem.layouts.length + pdfOrigem.caixas.length,
          estruturas: (estruturasOrigem?.porEtapa || []).reduce((n, e) => n + e.grupos.adm.length + e.grupos.exe.length + e.grupos.con.length, 0)
        }));
        ckPasso('fluxo', 'atual');
        showOv('Criando fluxo "' + nomeFluxo + '"...');
        const payloadFluxo = {
          codFluxo: 0, codServico: 0, ativo: 0,
          etapas: etapasNomes.map((nome, i) => ({
            nome, nomeGrupo: '', codFormulario: '', codFluxoEtapa: '', tipo: 0,
            flgCancSolic: '', flgObrigDefLocal: '', flgEtapaAntUsuario: 0,
            sequencia: i + 1, invisivel: 0, tempo: '',
            GruposAdm: [], GruposExe: [], EtapaAcoes: [],
            estruturasAdm: [], estruturasExe: [], ok: false, id: -(i + 1)
          })),
          servicos: [{ ...servico, checked: true }],
          campoCopia: [],
          nome: nomeFluxo,
          descricao: selFluxo?.descricao || nomeFluxo
        };
        const fluxosAntes = await pgListarFluxos().then(l => new Set(l.map(f => f.codFluxo ?? f.codigo)), () => null);
        const novoCodFluxo = await pgItem('Fluxo — ' + nomeFluxo,
          tentativa => pgCriarFluxo(payloadFluxo, fluxosAntes, tentativa), { peso: 2, obrigatorio: true });
        ckPasso('fluxo', 'ok', 'cod ' + novoCodFluxo);
        feitos.push('Fluxo "' + nomeFluxo + '" (cód ' + novoCodFluxo + ')');

        // 3) cópias dos formulários — nome livre contra TODOS os formulários já
        // existentes no cliente: 'X - COPIA', depois 'X - COPIA 2', 3, 4…
        ckPasso('nomes', 'atual');
        showOv('Verificando nomes de formulários existentes...');
        const nomesUsados = await pgItem('Nomes de formulários existentes', () => nomesFormulariosExistentes(), { obrigatorio: true });
        const criados = [];
        const formPorEtapa = {};
        const mapaNomeForm = {};   // nome origem → nome novo (p/ casar cópias de campo)
        const mapFormCod = {};     // cod origem → cod novo (p/ ações/condições)
        const exTotais = { regras: 0, integ: 0, integParams: 0, falhas: [] };
        const consumosForms = [], paresIds = [];   // Consumos: conteúdo e mapa de IDs (passo 10)
        for (const [iForm, f] of formsOrigem.entries()) {
          const nomeNovo = copNomeNovoFormulario(f, nomesForms, nomeFluxo, nomesUsados);
          ckPasso('form' + iForm, 'atual');
          showOv('Criando formulário "' + nomeNovo + '"...');
          let cod;
          try {
            cod = await pgItem('Formulário ' + (iForm + 1) + '/' + formsOrigem.length + ' — ' + nomeNovo,
              tentativa => pgCriarFormulario({ nome: nomeNovo, descricao: f.descricao, campos: f.campos }, tentativa), { peso: 4 });
          } catch (e) {
            if (e.pgParada || e.copCancelada) throw e;
            naoLidos.push('formulário "' + f.nome + '" não criado (' + e.message + ')');
            ckPasso('form' + iForm, 'falha', e.message);
            ckPasso('extras' + iForm, 'falha', 'formulário não criado');
            continue;
          }
          ckPasso('form' + iForm, 'ok', nomeNovo + ' (cod ' + cod + ')');
          criados.push({ nomeNovo, cod, texto: f.nome + ' → ' + nomeNovo + ' (cod ' + cod + ')' });
          feitos.push('Formulário ' + nomeNovo + ' (cod ' + cod + ')');
          consumosForms.push({ formulario: nomeNovo, campos: f.campos });
          paresIds.push({ campos: f.campos, cod });
          mapaNomeForm[f.nome] = nomeNovo;
          if (f.codOrigem) mapFormCod[String(f.codOrigem)] = cod;
          (f.etapas || []).forEach(nomeEt => { if (!formPorEtapa[nomeEt]) formPorEtapa[nomeEt] = cod; });
          // invisibilidades e integrações (remapeadas pelos IDs novos), só as
          // marcadas — passa um "extras" filtrado conforme as opções
          const extrasSel = f.extras ? {
            regras: opts.invis ? f.extras.regras : [],
            integracoes: opts.integ ? f.extras.integracoes : [],
            nomesCampos: f.extras.nomesCampos
          } : null;
          if (extrasSel && (extrasSel.regras.length || extrasSel.integracoes.length)) {
            ckPasso('extras' + iForm, 'atual');
            showOv('Copiando invisibilidades/integrações de "' + nomeNovo + '"...');
            const ex = await aplicarExtrasFormulario(extrasSel, cod, { nomeForm: nomeNovo });
            exTotais.regras += ex.regras; exTotais.integ += ex.integ;
            exTotais.integParams += ex.integParams; exTotais.falhas.push(...ex.falhas);
            ckResultado('extras' + iForm, ex.falhas, ex.regras + ' invisibilidade(s), ' + ex.integ + ' integração(ões)');
          }
          await pausa(200);
        }

        // 4) vincula formulários às etapas (Etapa/Carregar → PUT Etapa/Atualizar)
        let vinculo = '';
        if (novoCodFluxo && Object.keys(formPorEtapa).length) {
          ckPasso('vinc', 'atual');
          try {
            showOv('Vinculando formulários às etapas...');
            const vr = await vincularFormulariosNasEtapas(novoCodFluxo, formPorEtapa);
            vinculo = vr.falhas.length
              ? '\n\nVínculo etapa↔formulário: ' + vr.ok + '/' + vr.total + ' ✓ — falhas: ' + vr.falhas.join('; ')
              : '\n\nFormulários vinculados às etapas (' + vr.ok + ') ✓';
            ckResultado('vinc', vr.falhas, vr.ok + '/' + vr.total);
          } catch (e2) {
            if (e2.pgParada) throw e2;
            ckPasso('vinc', 'falha', e2.message); vinculo = '\n\nAtenção: vínculo etapa↔formulário falhou (' + e2.message + ').';
          }
        }

        // 5) recria as cópias de campo entre os NOVOS formulários
        let copiasMsg = '';
        if (novoCodFluxo && copiasOrigem.length) {
          ckPasso('copias', 'atual');
          try {
            showOv('Recriando cópias de campo (' + copiasOrigem.length + ')...');
            const estruturaNova = await (async () => {
              delete ccEstruturaCache[novoCodFluxo];
              return carregarEstruturaCopia(novoCodFluxo);
            })();
            const infoNovo = {
              codFluxo: novoCodFluxo,
              codCatalogo: servico.codCatalogo || 0,
              nomeCatalogo: servico.nome || '',
              codCliente: parseInt(paramClientes[activeClientIdx]?.valor, 10) || 0
            };
            const camposCache = {};
            const camposDe = async (codFormulario) => {
              if (!camposCache[codFormulario]) {
                camposCache[codFormulario] = await pgItem('Cópias — ler campos',
                  () => jsonArr(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + codFormulario), { peso: 0 });
              }
              return camposCache[codFormulario];
            };
            let ok = 0; const falhas = [];
            for (const [iCp, cp] of copiasOrigem.entries()) {
              const eF = estruturaNova.find(e => e.nomeEtapa === cp.etapaFonte);
              const eD = estruturaNova.find(e => e.nomeEtapa === cp.etapaDestino);
              if (!eF || !eD) { falhas.push((cp.nomeFonte || '?') + ' (etapa)'); continue; }
              const cF = (await camposDe(eF.codFormulario)).find(x => String(x.nome || '').toUpperCase() === String(cp.nomeFonte || '').toUpperCase());
              const cD = (await camposDe(eD.codFormulario)).find(x => String(x.nome || '').toUpperCase() === String(cp.nomeDestino || '').toUpperCase());
              if (!cF || !cD) { falhas.push((cp.nomeFonte || '?') + '→' + (cp.nomeDestino || '?') + ' (campo)'); continue; }
              try {
                await pgItem('Cópia ' + (iCp + 1) + '/' + copiasOrigem.length + ' — ' + (cp.nomeFonte || '?'), async tentativa => {
                  if (tentativa && await pgCopiaGravada(novoCodFluxo, cp)) return;
                  await postCopiaCampo(montarObjCopia(eF, cF, eD, cD, infoNovo));
                });
                ok++;
                await pausa(200);
              } catch (e3) {
                if (e3.pgParada) throw e3;
                falhas.push((cp.nomeFonte || '?') + ' (' + e3.message + ')');
              }
            }
            copiasMsg = '\n\nCópias de campo: ' + ok + '/' + copiasOrigem.length + ' recriadas' +
              (falhas.length ? '\nFalhas: ' + falhas.slice(0, 5).join('; ') + (falhas.length > 5 ? '…' : '') : ' ✓');
            ckResultado('copias', falhas, ok + '/' + copiasOrigem.length);
          } catch (e4) {
            if (e4.pgParada) throw e4;
            ckPasso('copias', 'falha', e4.message); copiasMsg = '\n\nAtenção: cópias de campo não recriadas (' + e4.message + ').';
          }
        }

        // 6) recria as ações das etapas com suas condições
        let acoesMsg = '';
        if (novoCodFluxo && acoesColeta && acoesColeta.acoes.length) {
          ckPasso('acoes', 'atual');
          try {
            showOv('Recriando ações das etapas (' + acoesColeta.acoes.length + ')...');
            const ar = await clonarAcoesNoDestino(acoesColeta, novoCodFluxo, mapFormCod);
            acoesMsg = '\n\nAções: ' + ar.okAcoes + '/' + ar.total + ' recriadas, ' + ar.okRegras + ' condição(ões)' +
              (ar.falhas.length ? '\nFalhas: ' + ar.falhas.slice(0, 5).join('; ') + (ar.falhas.length > 5 ? '…' : '') : ' ✓');
            ckResultado('acoes', ar.falhas, ar.okAcoes + '/' + ar.total);
          } catch (e5) {
            if (e5.pgParada) throw e5;
            ckPasso('acoes', 'falha', e5.message); acoesMsg = '\n\nAtenção: ações não recriadas (' + e5.message + ') — configure no ACTO.';
          }
        }

        const extrasMsg = msgExtrasClone(exTotais);

        // 7) recria alertas e eventos com os IDs do fluxo novo (etapa e campo casados pelo nome)
        const alertasMsg = await cnClonarComPassos(alertasOrigem, novoCodFluxo, { servicos: [servico] });

        // 8) Etapa PDF: layout por etapa e caixas de texto (tags conferidas no destino)
        let pdfMsg = '';
        if (novoCodFluxo && (pdfOrigem.layouts.length || pdfOrigem.caixas.length)) {
          ckPasso('pdf', 'atual');
          try {
            showOv('Recriando Etapa PDF (' + pdfOrigem.layouts.length + ' layout(s), ' + pdfOrigem.caixas.length + ' caixa(s))...');
            const pr = await clonarEtapaPdfNoDestino(pdfOrigem, novoCodFluxo);
            pdfMsg = epMsgClone(pr);
            ckResultado('pdf', ((pr && pr.falhas) || []).concat((pr && pr.tagsFaltantes) || []),
              pr ? pr.layoutsOk + ' layout(s), ' + pr.caixasOk + ' caixa(s)' : '');
          } catch (e8) {
            if (e8.pgParada) throw e8;
            ckPasso('pdf', 'falha', e8.message); pdfMsg = '\n\nAtenção: Etapa PDF não recriada (' + e8.message + ') — configure pelo botão PDF da etapa.';
          }
        }

        // 9) recria as ESTRUTURAS das etapas (com condições) — ÚLTIMO passo,
        // de propósito: as condições referenciam codFormularioCampo do
        // destino, que só existe depois que os formulários/campos (passo 3) e
        // o mapa forma origem→destino (mapFormCod) já estão prontos.
        let estruturasMsg = '';
        if (novoCodFluxo && estruturasOrigem && estruturasOrigem.porEtapa.length) {
          ckPasso('estrut', 'atual');
          try {
            showOv('Recriando estruturas das etapas... 0/0');
            const er = await clonarEstruturasNoDestino(estruturasOrigem, novoCodFluxo, mapFormCod,
              (feitas, total) => showOv('Recriando estruturas das etapas... ' + feitas + '/' + total));
            estruturasMsg = '\n\nEstruturas: ' + er.ok + '/' + er.total + ' vinculadas, ' + er.okCondicoes + ' condição(ões)' +
              (er.falhas.length ? '\nFalhas: ' + er.falhas.slice(0, 5).join('; ') + (er.falhas.length > 5 ? '…' : '') : ' ✓');
            ckResultado('estrut', er.falhas, er.ok + '/' + er.total);
          } catch (e7) {
            if (e7.pgParada) throw e7;
            ckPasso('estrut', 'falha', e7.message); estruturasMsg = '\n\nAtenção: estruturas não recriadas (' + e7.message + ').';
          }
        }

        // 10) Consumos: o Inserir criou o campo vazio; prepara o HTML com os
        // IDs dos campos novos para colar no botão "Dados" do fluxo novo
        let consumosItens = [], consumosMsg = '';
        if (csConsumosComConteudo(consumosForms).length) {
          ckPasso('consumos', 'atual');
          try {
            showOv('Preparando conteúdo dos campos Consumos...');
            consumosItens = await pgItem('Consumos — preparar conteúdo',
              () => csPrepararConsumosClone(consumosForms, paresIds, { mesmoCliente: true }), { peso: 2 });
            consumosMsg = csMsgClone(consumosItens);
            ckResultado('consumos', consumosItens.flatMap(it => it.semPar), consumosItens.length + ' campo(s)');
          } catch (e9) {
            if (e9.pgParada) throw e9;
            ckPasso('consumos', 'falha', e9.message); consumosMsg = '\n\nAtenção: conteúdo dos Consumos não preparado (' + e9.message + ') — copie do formulário de origem.';
          }
        }

        ckConcluirAtual('ok');
        hideOv();
        const naoLidosMsg = naoLidos.length ? '\n\nNão copiados:\n· ' + naoLidos.join('\n· ') : '';
        alert('✓ Fluxo "' + nomeFluxo + '" criado (cod ' + novoCodFluxo + ') relacionado ao serviço "' + servico.nome + '".\n\nFormulários:\n' +
          (criados.map(c => c.texto).join('\n') || '(nenhum)') + vinculo + copiasMsg + acoesMsg + extrasMsg + alertasMsg + pdfMsg + estruturasMsg + consumosMsg + naoLidosMsg);
        abrirConsumosPendentesModal(consumosItens);
        // recarrega a lista de fluxos do cliente
        if (activeClientIdx >= 0) selectClient(activeClientIdx);
      } catch (e) {
        ckConcluirAtual('falha', e.message);
        hideOv();
        const jaFeito = e.pgParada && feitos.length
          ? '\n\nJá criado (continua no ACTO; para desfazer, exclua por lá):\n· ' + feitos.join('\n· ') : '';
        alert((e.pgParada ? '' : 'Erro ao clonar fluxo: ') + e.message + jaFeito + (servicoCriadoAgora
          ? '\n\nO serviço "' + (servicoCriadoAgora.nome || '') + '" (cód ' + servicoCriadoAgora.codCatalogo + ') já foi criado e está sem fluxo: '
            + 'numa nova tentativa, escolha-o em "Serviço existente" — não crie outro.' : '') + ckResumo());
      } finally {
        pgFim();
        ckFim();
        $('btnClonarLocal').disabled = false;
      }
    }

    // ── ETAPAS DO FLUXO (renomear, vincular formulário, reordenar, criar) ──
    let etFluxo = null;       // objeto completo do Fluxo/Pesquisar
    let etEtapas = [];        // cópia editável das etapas
    let etForms = null;       // formulários do cliente p/ o select

    async function abrirEtapasModal() {
      const fluxoId = selFluxo?.codFluxo || selFluxo?.codigo;
      if (!fluxoId) { alert('Abra um fluxo primeiro.'); return; }
      $('etapasModal').classList.add('on');
      $('etList').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando...</div>';
      $('etStatus').textContent = '';
      try {
        const rp = await fetchRetry(ACTO + '/api/Fluxo/Pesquisar?codFluxo=' + fluxoId);
        const dp = await rp.json();
        etFluxo = dp?.data || dp || {};
        if (!Array.isArray(etFluxo.etapas)) throw new Error('Fluxo sem etapas na resposta do ACTO.');
        etEtapas = JSON.parse(JSON.stringify(etFluxo.etapas))
          .sort((a, b) => (a.sequencia || 0) - (b.sequencia || 0));
        etExcluidas = 0;
        // formulários do cliente para o select (cache)
        if (!etForms) {
          const rf = await fetchRetry(ACTO + '/api/Formulario/PesquisarFormulario?dataCriacaoFim=&dataCriacaoIni=&nome=');
          etForms = extrairArray(await rf.json())
            .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
        }
        renderEtapasEditor();
      } catch (e) {
        $('etList').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }
    // Fecha a edição de etapas.
    function fecharEtapasModal() { $('etapasModal').classList.remove('on'); }

    // Desenha as etapas editáveis.
    function renderEtapasEditor() {
      const optionsForm = et => '<option value="">(sem formulário)</option>' + (etForms || []).map(f =>
        `<option value="${f.codFormulario}"${String(et.codFormulario) === String(f.codFormulario) ? ' selected' : ''}>${esc(f.nome || '?')}</option>`).join('');
      $('etList').innerHTML = etEtapas.map((et, i) => `
        <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--bd)">
          <span style="font-size:11px;color:var(--t3);width:18px;text-align:right">${i + 1}.</span>
          <input class="prop-input" type="text" value="${esc(et.nome || '')}" maxlength="100" placeholder="Nome da etapa"
            style="flex:1" oninput="etEtapas[${i}].nome = this.value">
          <select class="prop-select" style="flex:1.2" onchange="etEtapas[${i}].codFormulario = this.value ? parseInt(this.value, 10) : ''">
            ${optionsForm(et)}
          </select>
          <button type="button" class="cols-move-btn" title="Mover para cima" ${i === 0 ? 'disabled' : ''}
            onclick="moverEtapa(${i}, -1)">▲</button>
          <button type="button" class="cols-move-btn" title="Mover para baixo" ${i === etEtapas.length - 1 ? 'disabled' : ''}
            onclick="moverEtapa(${i}, 1)">▼</button>
          <button type="button" class="cols-move-btn" title="Excluir etapa" style="color:var(--danger)"
            onclick="removerEtapaEditor(${i})">✕</button>
        </div>`).join('') || '<div style="padding:10px;font-size:12px;color:var(--t3)">Sem etapas.</div>';
    }

    // Reordena uma etapa.
    function moverEtapa(i, dir) {
      const j = i + dir;
      if (j < 0 || j >= etEtapas.length) return;
      [etEtapas[i], etEtapas[j]] = [etEtapas[j], etEtapas[i]];
      renderEtapasEditor();
    }

    let etExcluidas = 0;
    // Remove etapa da edição.
    function removerEtapaEditor(i) {
      const et = etEtapas[i];
      if (!et) return;
      if (etEtapas.length <= 1) { alert('O fluxo precisa de pelo menos uma etapa.'); return; }
      if (!confirm('Excluir a etapa "' + (et.nome || '?') + '"?\nSolicitações paradas nessa etapa podem ficar órfãs — confirme que ela não está em uso.')) return;
      etEtapas.splice(i, 1);
      etExcluidas++;
      renderEtapasEditor();
    }

    // nova etapa: template do construirEtapa do ACTO, id temporário negativo
    function adicionarEtapaNova() {
      const nome = prompt('Nome da nova etapa:');
      if (!nome || !nome.trim()) return;
      const menorId = Math.min(0, ...etEtapas.map(e => typeof e.id === 'number' ? e.id : 0));
      etEtapas.push({
        nome: nome.trim().toUpperCase(),
        nomeGrupo: '', codFormulario: '', codFluxoEtapa: '', tipo: 0,
        flgCancSolic: '', flgObrigDefLocal: '', flgEtapaAntUsuario: 0,
        sequencia: etEtapas.length + 1, invisivel: 0, tempo: '',
        GruposAdm: [], GruposExe: [], EtapaAcoes: [],
        estruturasAdm: [], estruturasExe: [], ok: false,
        id: menorId - 1
      });
      renderEtapasEditor();
    }

    // Grava as etapas no ACTO.
    async function salvarEtapasFluxo() {
      if (!etFluxo) return;
      if (etEtapas.some(e => !String(e.nome || '').trim())) { alert('Toda etapa precisa de um nome.'); return; }
      // Cerca da IA: se o salvar veio de um clique da Ísis, excluir etapa ou
      // desvincular formulário fica para a pessoa (ou para o próprio ACTO).
      if (iaOrigemAtiva()) {
        const violacoes = iaCercaEtapas(etFluxo.etapas, etEtapas);
        if (violacoes.length) {
          $('etStatus').textContent = IA_CERCA_MSG + ' Esta gravação iria ' + violacoes.join('; ') + '.';
          return;
        }
      }
      if (etExcluidas > 0 && !confirm(etExcluidas + ' etapa(s) serão EXCLUÍDAS do fluxo no ACTO. Continuar?')) return;
      $('btnSalvarEtapas').disabled = true;
      $('etStatus').textContent = 'Salvando...';
      try {
        // renumera a sequência conforme a ordem da lista
        etEtapas.forEach((e, i) => { e.sequencia = i + 1; });
        etFluxo.etapas = etEtapas;
        // mesmos campos do _.pick do atualizarFluxo do ACTO
        const pick = {};
        ['codFluxo', 'nome', 'descricao', 'servicos', 'etapas', 'protocoloPopup',
          'finalGerarPDF', 'cancelar', 'campoCopia', 'validarAnexo'].forEach(k => {
            if (etFluxo[k] !== undefined) pick[k] = etFluxo[k];
          });
        const r = await fetchRetry(ACTO + '/api/Fluxo/Atualizar', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pick)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);

        // O Fluxo/Atualizar grava nomes/ordem/novas etapas, mas NÃO o
        // codFormulario — o vínculo real é por etapa (Etapa/Atualizar)
        $('etStatus').textContent = 'Vinculando formulários às etapas...';
        const formPorEtapa = {};
        etEtapas.forEach(e => { formPorEtapa[e.nome] = e.codFormulario || ''; });
        const vr = await vincularFormulariosNasEtapas(etFluxo.codFluxo, formPorEtapa);
        $('etStatus').textContent = vr.falhas.length
          ? '✓ Etapas salvas; vínculos: ' + vr.ok + ' ✓ — falhas: ' + vr.falhas.join('; ')
          : '✓ Etapas e vínculos salvos no ACTO (' + vr.ok + ' etapa(s)).';
        // recarrega o picker para refletir os novos vínculos
        const idxFluxo = allFluxos.indexOf(selFluxo);
        if (idxFluxo >= 0) selectFluxo(idxFluxo);
        setTimeout(fecharEtapasModal, 1800);
      } catch (e) {
        $('etStatus').textContent = 'Erro ao salvar: ' + e.message;
      } finally {
        $('btnSalvarEtapas').disabled = false;
      }
    }

    // ── CÓPIAS DE CAMPO (réplica da tela Cópia de Campos do ACTO) ──────────
    // Suporta cópia dentro do mesmo fluxo e ENTRE FLUXOS do mesmo cliente.
    let ccCopias = [];
    let ccCamposFonte = [];
    let ccCamposDestino = [];
    let ccFluxoInfo = null;      // fluxo aberto (lista de cópias)
    let ccInfoFonte = null;
    let ccInfoDestino = null;
    let ccEstruturaFonte = [];
    let ccEstruturaDestino = [];
    let ccPropostas = [];
    const ccInfoCache = {};
    const ccEstruturaCache = {};

    // Lê etapas e formulários de um fluxo.
    async function carregarInfoFluxo(fluxoId) {
      if (!ccInfoCache[fluxoId]) {
        const rp = await fetchRetry(ACTO + '/api/Fluxo/Pesquisar?codFluxo=' + fluxoId);
        const dp = await rp.json();
        const fx = dp?.data || dp || {};
        const serv = Array.isArray(fx.servicos) && fx.servicos[0] ? fx.servicos[0] : {};
        ccInfoCache[fluxoId] = {
          codFluxo: parseInt(fluxoId, 10),
          codCatalogo: serv.codCatalogo || 0,
          nomeCatalogo: serv.nome || '',
          codCliente: parseInt(paramClientes[activeClientIdx]?.valor, 10) || serv.codCliente || 0
        };
      }
      return ccInfoCache[fluxoId];
    }

    // Abre as cópias de campo do fluxo.
    async function abrirCopiasModal() {
      const fluxoId = selFluxo?.codFluxo || selFluxo?.codigo;
      if (!fluxoId) { alert('Abra um fluxo primeiro.'); return; }
      $('copiasModal').classList.add('on');
      $('ccLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando...</div>';
      $('ccStatus').textContent = '';
      $('ccPropostasWrap').style.display = 'none';
      ccPropostas = [];
      try {
        ccFluxoInfo = await carregarInfoFluxo(fluxoId);
        // fluxos do cliente para os selects fonte/destino (padrão: fluxo aberto)
        const listaFluxos = (allFluxos && allFluxos.length) ? allFluxos : [selFluxo];
        const optsFluxo = listaFluxos.map(f => {
          const cod = f.codFluxo || f.codigo;
          return `<option value="${esc(String(cod))}"${String(cod) === String(fluxoId) ? ' selected' : ''}>${esc(f.nome || ('Fluxo ' + cod))}</option>`;
        }).join('');
        $('ccFluxoFonte').innerHTML = optsFluxo;
        $('ccFluxoDestino').innerHTML = optsFluxo;
        await ccFluxoChange('fonte');
        await ccFluxoChange('destino');
        await carregarCopiasExistentes(fluxoId);
      } catch (e) {
        $('ccStatus').textContent = 'Erro: ' + e.message;
      }
    }
    // Fecha as cópias de campo.
    function fecharCopiasModal() { $('copiasModal').classList.remove('on'); }

    // estrutura etapa+formulário de um fluxo (endpoint da tela de cópias do ACTO)
    async function carregarEstruturaCopia(fluxoId) {
      if (!ccEstruturaCache[fluxoId]) {
        const r = await fetchRetry(ACTO + '/api/Formulario/CarregarFormulariosCopiaCampos?codFluxo=' + fluxoId + '&codEtapa=0');
        if (!r.ok) throw new Error('CarregarFormulariosCopiaCampos HTTP ' + r.status);
        const arr = extrairArray(await r.json());
        ccEstruturaCache[fluxoId] = arr
          .map(it => ({
            codEtapa: it.codEtapa ?? it.codFluxoEtapa ?? 0,
            nomeEtapa: it.nomeEtapa || it.etapa || it.nome || '',
            codFormulario: it.codFormulario || 0,
            nomeFormulario: it.nomeFormulario || it.formulario || '',
            tipo: it.tipo ?? 0
          }))
          .filter(it => it.codEtapa > 0 && it.codFormulario > 0 && it.tipo === 0);
      }
      return ccEstruturaCache[fluxoId];
    }

    // troca de fluxo em um dos lados: recarrega estrutura e etapas daquele lado
    async function ccFluxoChange(lado) {
      const selId = lado === 'fonte' ? 'ccFluxoFonte' : 'ccFluxoDestino';
      const etapaSelId = lado === 'fonte' ? 'ccEtapaFonte' : 'ccEtapaDestino';
      const fluxoId = parseInt($(selId).value, 10);
      if (!fluxoId) return;
      $(etapaSelId).innerHTML = '<option value="">Carregando...</option>';
      $('ccPropostasWrap').style.display = 'none';
      try {
        const info = await carregarInfoFluxo(fluxoId);
        const estrutura = await carregarEstruturaCopia(fluxoId);
        if (lado === 'fonte') { ccInfoFonte = info; ccEstruturaFonte = estrutura; ccCamposFonte = []; $('ccCampoFonte').innerHTML = ''; }
        else { ccInfoDestino = info; ccEstruturaDestino = estrutura; ccCamposDestino = []; $('ccCampoDestino').innerHTML = ''; }
        $(etapaSelId).innerHTML = '<option value="">Selecione...</option>' + estrutura.map((e, i) =>
          `<option value="${i}">${esc(e.nomeEtapa)} — ${esc(e.nomeFormulario || ('form ' + e.codFormulario))}</option>`).join('');
      } catch (e) {
        $(etapaSelId).innerHTML = '<option value="">Erro: ' + esc(e.message) + '</option>';
      }
    }

    // Lê as cópias já cadastradas.
    async function carregarCopiasExistentes(fluxoId) {
      const r = await fetchRetry(ACTO + '/api/Fluxo/ObterCopiaCampo?codFluxo=' + fluxoId);
      ccCopias = r.ok ? extrairArray(await r.json()) : [];
      renderCopiasLista();
    }

    // Lista as cópias.
    function renderCopiasLista() {
      const el = $('ccLista');
      if (!ccCopias.length) { el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhuma cópia configurada.</div>'; return; }
      el.innerHTML = ccCopias.map((c, i) => {
        const externo = String(c.codFluxoFonte) !== String(c.codFluxoDestino);
        return `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--bd);font-size:12px">
          <span style="flex:1">${externo ? '🔗 ' : ''}${esc(c.etapaFonte || '?')} · <b>${esc(c.nomeFonte || '?')}</b> → ${esc(c.etapaDestino || '?')} · <b>${esc(c.nomeDestino || '?')}</b>${externo ? ' <span style="color:var(--t3)">(entre fluxos)</span>' : ''}</span>
          <button type="button" class="cols-move-btn" title="Excluir cópia" onclick="excluirCopiaDeCampo(${i})">✕</button>
        </div>`;
      }).join('');
    }

    // Exclui uma cópia de campo.
    async function excluirCopiaDeCampo(i) {
      const item = ccCopias[i];
      if (!item || !confirm('Excluir esta cópia de campo?')) return;
      try {
        const r = await fetchRetry(ACTO + '/api/Fluxo/ExcluirCopiaCampo', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify([item])
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        $('ccStatus').textContent = '✓ Cópia excluída.';
        await carregarCopiasExistentes(ccFluxoInfo.codFluxo);
      } catch (e) { alert('Erro ao excluir cópia: ' + e.message); }
    }

    // Carrega campos da etapa de origem.
    async function ccEtapaFonteChange() {
      ccCamposFonte = [];
      const e = ccEstruturaFonte[parseInt($('ccEtapaFonte').value, 10)];
      if (!e) { $('ccCampoFonte').innerHTML = ''; return; }
      $('ccCampoFonte').innerHTML = '<option value="">Carregando...</option>';
      const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + e.codFormulario);
      ccCamposFonte = r.ok ? extrairArray(await r.json()) : [];
      $('ccCampoFonte').innerHTML = '<option value="">Selecione...</option>' + ccCamposFonte.map((c, i) =>
        `<option value="${i}">${esc(c.nome || c.legenda || '?')} (${esc(tipoLabel(c.codCampo))})</option>`).join('');
      $('ccCampoDestino').innerHTML = '';
    }

    // Carrega campos da etapa de destino.
    async function ccEtapaDestinoChange() { await ccCarregarCamposDestino(); }
    // Filtra destinos compatíveis.
    async function ccCampoFonteChange() { await ccCarregarCamposDestino(); }

    // campos compatíveis no destino — a MESMA regra do ACTO (endpoint filtra por tipo)
    async function ccCarregarCamposDestino() {
      ccCamposDestino = [];
      const eD = ccEstruturaDestino[parseInt($('ccEtapaDestino').value, 10)];
      const cF = ccCamposFonte[parseInt($('ccCampoFonte').value, 10)];
      if (!eD || !cF) { $('ccCampoDestino').innerHTML = ''; return; }
      $('ccCampoDestino').innerHTML = '<option value="">Carregando...</option>';
      const r = await fetchRetry(ACTO + '/api/Formulario/ObterCamposFormularioDestino?codFormulario=' + eD.codFormulario +
        '&codCampo=' + (cF.codCampo || 0) + '&codEtapa=' + eD.codEtapa);
      ccCamposDestino = r.ok ? extrairArray(await r.json()) : [];
      $('ccCampoDestino').innerHTML = '<option value="">Selecione...</option>' + ccCamposDestino.map((c, i) =>
        `<option value="${i}">${esc(c.nome || c.legenda || '?')}</option>`).join('');
    }

    // objeto da cópia — réplica exata do vm.campo do controller do ACTO
    // (infoDestino opcional: cópia entre fluxos usa catálogo/fluxo de cada lado)
    function montarObjCopia(eF, cF, eD, cD, infoFonte, infoDestino) {
      const iD = infoDestino || infoFonte;
      return {
        codCatalogoDestino: iD.codCatalogo,
        codCatalogoFonte: infoFonte.codCatalogo,
        codEtapa: eD.codEtapa,
        codEtapaFonte: eF.codEtapa,
        codFluxoFonte: infoFonte.codFluxo,
        codFluxoDestino: iD.codFluxo,
        codFormularioCampoDestino: cD.codFormularioCampo,
        codFormularioCampoFonte: cF.codFormularioCampo,
        etapaDestino: eD.nomeEtapa,
        etapaFonte: eF.nomeEtapa,
        nomeCatalogoDestino: iD.nomeCatalogo,
        nomeCatalogoFonte: infoFonte.nomeCatalogo,
        nomeDestino: cD.nome,
        nomeFonte: cF.nome,
        codClienteFonte: infoFonte.codCliente,
        codClienteDestino: iD.codCliente
      };
    }

    // Diz se a cópia já existe.
    function copiaJaExiste(obj) {
      return ccCopias.some(s =>
        s.codEtapa === obj.codEtapa && s.codEtapaFonte === obj.codEtapaFonte &&
        s.codFormularioCampoDestino === obj.codFormularioCampoDestino &&
        s.codFormularioCampoFonte === obj.codFormularioCampoFonte);
    }

    // ── INTEGRAÇÕES DO FORMULÁRIO ────────────────────────────────────────────
    // Réplica do form-cadastro-integracao do ACTO. Cada parâmetro é gravado
    // individualmente (InserirMapeamentoParametro); o 1º parâmetro de uma
    // integração nova cria o mapeamento e devolve o codMapeamentoIntegracao.
    let intCatalogo = [];      // integrações disponíveis (ObterIntegracoesTodas)
    let intListagem = [];      // integrações já mapeadas neste formulário
    let intCur = null;         // integração sendo editada
    let intParams = [];        // parâmetros da integração em edição
    let intParamEdit = null;   // codMapeamentoParametro em edição (null = novo)

    const intCodForm = () => formRaw?.codFormulario || 0;

    // Leitura das rotas de integração.
    async function intGet(path) {
      const r = await fetchRetry(ACTO + '/api/Integracao/' + path);
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
      return extrairArray(d);
    }

    // Abre as integrações do formulário.
    async function abrirIntegModal() {
      if (!intCodForm()) {
        alert('Salve o formulário no ACTO antes de configurar integrações.');
        return;
      }
      $('integModal').classList.add('on');
      intVoltarLista();
      $('intListStatus').textContent = '';
      $('intLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando...</div>';
      try {
        const [cat, lst] = await Promise.all([
          intGet('ObterIntegracoesTodas?codFormulario=' + intCodForm()),
          intGet('pesquisarIntegracoesMapeamento?codFormulario=' + intCodForm())
        ]);
        intCatalogo = cat.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
        intListagem = lst;
        intRenderLista();
        intRenderCatalogo();
      } catch (e) {
        $('intLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }

    // Fecha as integrações.
    function fecharIntegModal() { $('integModal').classList.remove('on'); }
    // Volta à lista de integrações.
    function intVoltarLista() {
      $('intListPane').style.display = '';
      $('intEditPane').style.display = 'none';
      $('intTitle').textContent = 'Integrações do Formulário';
    }

    // Lista as integrações do formulário.
    function intRenderLista() {
      if (!intListagem.length) {
        $('intLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhuma integração configurada neste formulário.</div>';
        return;
      }
      $('intLista').innerHTML = intListagem.map((m, i) => `
        <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--bd);font-size:12px">
          <div style="flex:1;min-width:0">
            <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(m.nome)}</div>
            <div style="color:var(--t3);font-size:11px">${esc(m.integracao || '')} &middot; alterado em ${esc(m.alteradoEmFmt || '—')}</div>
          </div>
          <button class="btn-s" onclick="intEditar(${i})">Editar</button>
          <button class="btn-s" onclick="intDuplicar(${i})" title="Criar uma cópia desta integração neste mesmo formulário">Duplicar</button>
          <button class="btn-s" onclick="intExcluir(${i})" style="color:var(--danger);border-color:var(--danger)">Excluir</button>
        </div>`).join('');
    }

    // Preenche o catálogo de integrações.
    function intRenderCatalogo() {
      $('intCodIntegracao').innerHTML = '<option value="">Selecione a integração...</option>' +
        intCatalogo.map(c => `<option value="${c.codIntegracao}">${esc(c.nome)}</option>`).join('');
    }

    // Aplica os dados da integração escolhida.
    function intCatalogoChange() {
      const c = intCatalogo.find(x => String(x.codIntegracao) === $('intCodIntegracao').value);
      $('intUrlHint').textContent = c ? (c.urlCompleta || c.url || '') : '';
      intSugAtualizarVisibilidade();
    }

    // Mostra o painel de sugestão só para integração NOVA (ainda sem
    // codMapeamentoIntegracao) e com um codIntegracao já escolhido — depois do
    // 1º parâmetro salvo a integração já existe e o painel não faz sentido.
    function intSugAtualizarVisibilidade() {
      const codIntegracao = parseInt($('intCodIntegracao').value, 10) || 0;
      const nova = intCur && !intCur.codMapeamentoIntegracao;
      $('intSugWrap').style.display = (nova && codIntegracao) ? '' : 'none';
      if (!nova || !codIntegracao) intSugFechar();
    }

    // Fecha as sugestões de parâmetros.
    function intSugFechar() {
      $('intSugStatus').textContent = '';
      $('intSugLista').style.display = 'none';
      $('intSugLista').innerHTML = '';
      $('intSugAcoes').style.display = 'none';
      $('intSugFaltWrap').style.display = 'none';
      $('intSugIaLista').style.display = 'none';
      $('intSugIaLista').innerHTML = '';
      $('intSugIaAcoes').style.display = 'none';
      intSugestoesAuto = [];
      intSugFaltantes = [];
      intSugCamposDest = [];
      intSugSugestoesIA = [];
    }

    // Campos do formulário aberto. Rótulo "legenda (nome - cód)" e exclusão dos
    // Campos Integrados (codCampo 27), como o tipoInteg='valor' do ACTO — o modo
    // Domínio/Campos Integrados não é coberto por esta tela.
    function intRenderCampos() {
      const opts = campos
        .filter(c => c.codFormularioCampo && c.codCampo !== 27)
        .slice()
        .sort((a, b) => String(a.legenda || a.nome || '').localeCompare(String(b.legenda || b.nome || ''), 'pt-BR', { sensitivity: 'base' }))
        .map(c => `<option value="${c.codFormularioCampo}">${esc((c.legenda || '-') + ' (' + (c.nome || '') + ' - ' + c.codFormularioCampo + ')')}</option>`)
        .join('');
      $('intCampo').innerHTML = '<option value="0">(nenhum)</option>' + opts;
    }

    // ── SUGESTÃO DE PARÂMETROS PARA INTEGRAÇÃO NOVA ─────────────────────────
    // Não existe endpoint do ACTO que devolva o "dicionário" de uma integração
    // (o parametroHttp esperado pelo serviço). Na ausência dele, o "BD
    // apontado" é inferido pelo uso real: olhamos como o MESMO codIntegracao já
    // foi mapeado em OUTROS formulários (todos os formulários pesquisáveis) e
    // tratamos os parâmetros mais usados como o dicionário de referência dessa
    // integração. Cada parâmetro de referência é então cruzado com os campos
    // do formulário aberto — por nome exato primeiro (automático); o que sobra
    // sem correspondência pode ser perguntado à IA (mesmo núcleo do
    // "Clonar de outro formulário").
    let intSugestoesAuto = [];   // [{parametroHttp, entrada, saida, campoNome, codFormularioCampo, usos}]
    let intSugFaltantes = [];    // parâmetros de referência sem candidato automático
    let intSugCamposDest = [];   // campos do formulário aberto, no formato usado pela IA (nome/legenda/tipo)
    let intSugSugestoesIA = [];

    // Varre até N formulários (o catálogo pode ser grande) atrás de mapeamentos
    // do mesmo codIntegracao. Reaproveita camposCache quando disponível para
    // não repetir PesquisarFormularioCodigo.
    async function intSugColetarReferencia(codIntegracao) {
      const ref = {};   // parametroHttp (upper) → { parametroHttp, entrada, saida, campoNome, usos }
      let formsVarridos = 0;
      const MAX_FORMS = 60;   // limite defensivo — não varrer o catálogo inteiro
      let listaForms = icFormsCache;
      if (!listaForms) {
        const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarFormulario?dataCriacaoFim=&dataCriacaoIni=&nome=');
        listaForms = r.ok ? extrairArray(await r.json()) : [];
        icFormsCache = listaForms;
      }
      for (const f of listaForms) {
        if (f.codFormulario === intCodForm()) continue;
        if (formsVarridos >= MAX_FORMS) break;
        let maps;
        try {
          maps = await intGet('pesquisarIntegracoesMapeamento?codFormulario=' + f.codFormulario);
        } catch (_) { continue; }
        const dosCod = maps.filter(m => String(m.codIntegracao) === String(codIntegracao));
        if (!dosCod.length) continue;
        formsVarridos++;
        for (const mp of dosCod) {
          let params;
          try {
            params = await intGet('pesquisarMapeamentosParametroPorIntegracao?codMapeamentoIntegracao=' +
              mp.codMapeamentoIntegracao + '&codFormulario=' + f.codFormulario + '&codIntegracao=' + (mp.codIntegracao ?? 0));
          } catch (_) { continue; }
          await pausa(80);
          let camposDoForm = null;
          for (const p of params) {
            if (!p.parametroHttp) continue;
            // só mapeamento de campo (tipoValor 1) vira referência: "EntidadeNegocio"
            // (valor fixo) e o invólucro "Filtro" (estrutura JSON) não representam um
            // campo do formulário e seriam sugeridos como parâmetro sem sentido
            if ((p.tipoValor ?? 1) !== 1) continue;
            const k = String(p.parametroHttp).trim().toUpperCase();
            if (!ref[k]) ref[k] = { parametroHttp: p.parametroHttp, entrada: 0, saida: 0, campoNomes: {}, usos: 0 };
            ref[k].entrada = Math.max(ref[k].entrada, p.entrada ? 1 : 0);
            ref[k].saida = Math.max(ref[k].saida, p.saida ? 1 : 0);
            ref[k].usos++;
            if (p.tipoValor === 1 && p.codFormularioCampo) {
              if (!camposDoForm) {
                if (!camposCache[f.codFormulario]) {
                  try {
                    const rc = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + f.codFormulario);
                    camposCache[f.codFormulario] = rc.ok ? extrairArray(await rc.json()) : [];
                  } catch (_) { camposCache[f.codFormulario] = []; }
                }
                camposDoForm = camposCache[f.codFormulario];
              }
              const cd = camposDoForm.find(c => c.codFormularioCampo === p.codFormularioCampo);
              const nome = String(cd?.nome || '').trim().toUpperCase();
              if (nome) ref[k].campoNomes[nome] = (ref[k].campoNomes[nome] || 0) + 1;
            }
          }
        }
        if (formsVarridos >= 12 && Object.keys(ref).length >= 6) break;   // referência já razoável
      }
      // nome de campo mais frequente por parâmetro vira o "candidato típico"
      return Object.values(ref).map(r => {
        let campoTipico = '';
        let max = 0;
        Object.entries(r.campoNomes).forEach(([n, c]) => { if (c > max) { max = c; campoTipico = n; } });
        return { parametroHttp: r.parametroHttp, entrada: r.entrada, saida: r.saida, campoTipico, usos: r.usos };
      }).sort((a, b) => b.usos - a.usos);
    }

    // Sugere parâmetros para a integração.
    async function intSugerirParametros() {
      const codIntegracao = parseInt($('intCodIntegracao').value, 10) || 0;
      if (!codIntegracao) { $('intSugStatus').textContent = 'Selecione a integração de serviços primeiro.'; return; }
      const btn = $('intSugBtn');
      btn.disabled = true;
      const txtOriginal = btn.textContent;
      btn.textContent = 'Analisando uso em outros formulários...';
      $('intSugStatus').textContent = '';
      $('intSugLista').style.display = 'none';
      $('intSugAcoes').style.display = 'none';
      $('intSugFaltWrap').style.display = 'none';
      try {
        const referencia = await intSugColetarReferencia(codIntegracao);
        if (!referencia.length) {
          $('intSugStatus').textContent = 'Nenhum outro formulário usa esta integração ainda — sem referência para sugerir. Cadastre os parâmetros manualmente.';
          return;
        }
        const idPorNome = {};
        campos.forEach(c => { idPorNome[String(c.nome || '').trim().toUpperCase()] = c; });
        intSugestoesAuto = [];
        intSugFaltantes = [];
        referencia.forEach(r => {
          const cf = r.campoTipico ? idPorNome[r.campoTipico] : null;
          if (cf) {
            intSugestoesAuto.push({
              parametroHttp: r.parametroHttp, entrada: r.entrada, saida: r.saida,
              codFormularioCampo: cf.codFormularioCampo, campoNome: cf.nome, usos: r.usos
            });
          } else {
            intSugFaltantes.push(r);
          }
        });
        if (intSugestoesAuto.length) {
          $('intSugLista').innerHTML = intSugestoesAuto.map((s, i) => `
            <label style="display:flex;align-items:flex-start;gap:8px;padding:7px 0;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer">
              <input type="checkbox" class="int-sug-chk" data-i="${i}" checked style="accent-color:var(--blue);margin-top:2px">
              <div style="flex:1;min-width:0">
                <strong>${esc(s.parametroHttp)}</strong>
                &nbsp;→&nbsp; ${esc(s.campoNome)}
                <span style="color:var(--t3)"> &middot; ${[s.entrada ? 'Entrada' : '', s.saida ? 'Saída' : ''].filter(Boolean).join(' + ')} &middot; usado em ${s.usos} mapeamento(s)</span>
              </div>
            </label>`).join('');
          $('intSugLista').style.display = '';
          $('intSugAcoes').style.display = 'flex';
        }
        if (intSugFaltantes.length) {
          intSugCamposDest = campos
            .filter(c => c.codFormularioCampo && c.codCampo !== 27)
            .map(c => ({ nome: c.nome, legenda: c.legenda, codCampo: c.codCampo, codFormularioCampo: c.codFormularioCampo }));
          $('intSugFaltQtd').textContent = intSugFaltantes.length + ' parâmetro(s) típico(s) desta integração sem campo com nome equivalente neste formulário.';
          $('intSugFaltWrap').style.display = '';
        }
        if (!intSugestoesAuto.length && !intSugFaltantes.length) {
          $('intSugStatus').textContent = 'Nada para sugerir.';
        } else {
          $('intSugStatus').textContent = referencia.length + ' parâmetro(s) típico(s) encontrados em outros formulários que usam esta integração.';
        }
      } catch (e) {
        $('intSugStatus').textContent = 'Erro ao analisar: ' + e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = txtOriginal;
      }
    }

    // Salva, um a um, os parâmetros automáticos marcados via InserirMapeamentoParametro
    // (mesmo endpoint/payload do intSalvarParam, reaproveitado aqui).
    async function intSugAplicar() {
      const marcados = [...document.querySelectorAll('#intSugLista .int-sug-chk')]
        .filter(c => c.checked).map(c => intSugestoesAuto[parseInt(c.dataset.i, 10)]);
      if (!marcados.length) { $('intSugStatus').textContent = 'Marque ao menos um parâmetro para salvar.'; return; }
      const nome = $('intNome').value.trim();
      if (!nome) { $('intSugStatus').textContent = 'Informe o nome da integração antes de salvar os parâmetros sugeridos.'; return; }
      const codIntegracao = parseInt($('intCodIntegracao').value, 10) || 0;
      try {
        showOv('Salvando parâmetros sugeridos...');
        let falhas = 0;
        for (const s of marcados) {
          const maxOrdem = intParams.length ? Math.max(...intParams.map(p => p.ordem || 0)) : 0;
          const payload = {
            codIntegracao,
            codFormularioCampo: String(s.codFormularioCampo),
            parametroHttp: s.parametroHttp,
            entrada: s.entrada ? 1 : 0,
            saida: s.saida ? 1 : 0,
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
          } catch (_) { falhas++; }
          await pausa(100);
        }
        hideOv();
        await intRecarregarListagem();
        $('intStatus').textContent = falhas
          ? (marcados.length - falhas) + ' parâmetro(s) salvo(s); ' + falhas + ' falha(s).'
          : marcados.length + ' parâmetro(s) salvo(s) a partir da sugestão.';
        intSugestoesAuto = [];
        $('intSugLista').style.display = 'none';
        $('intSugAcoes').style.display = 'none';
        intSugAtualizarVisibilidade();
      } catch (e) {
        hideOv();
        $('intSugStatus').textContent = 'Erro ao salvar sugestões: ' + e.message;
      }
    }

    // Para os parâmetros típicos sem candidato automático, reaproveita o mesmo
    // núcleo de IA usado no "Clonar de outro formulário" — a IA recebe o nome
    // de cada parâmetro de referência e o dicionário de campos deste
    // formulário, e sugere qual campo representa o mesmo dado.
    async function intSugAskIA() {
      if (!aiConfig.configurada) {
        $('intSugStatus').textContent = 'Configure a chave de IA no Painel Administrativo do ACTO AI antes de usar as sugestões.';
        return;
      }
      if (!intSugFaltantes.length) return;
      const btn = $('intSugIaBtn');
      btn.disabled = true;
      const txtOriginal = btn.textContent;
      btn.textContent = 'Consultando a IA...';
      try {
        // "faltantes" no formato { campo } exigido por iaCorrespondenciasCampos,
        // usando o parametroHttp como se fosse o nome do campo de origem —
        // camposOrigem fica vazio (sem legenda/tipo de origem, só o nome importa).
        const faltantesFmt = intSugFaltantes.map(r => ({ campo: r.parametroHttp }));
        const r = await iaCorrespondenciasCampos(faltantesFmt, [], intSugCamposDest, 'este formulário');
        intSugSugestoesIA = r.sugestoes;
        const el = $('intSugIaLista');
        if (!intSugSugestoesIA.length) {
          el.innerHTML = '<div style="padding:8px 0;font-size:12px;color:var(--t3)">A IA não encontrou correspondência para nenhum parâmetro.'
            + (r.descartadas.length ? '<br>Descartadas: ' + esc(r.descartadas.join('; ')) : '') + '</div>';
          el.style.display = '';
          $('intSugIaAcoes').style.display = 'none';
          return;
        }
        el.innerHTML = iaCorrespHtml(intSugSugestoesIA, r.descartadas, intSugCamposDest, 'int-sug-ia');
        el.style.display = '';
        $('intSugIaAcoes').style.display = 'flex';
      } catch (e) {
        $('intSugStatus').textContent = 'Erro na sugestão de IA: ' + e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = txtOriginal;
      }
    }

    // Confirma as correspondências da IA e salva os parâmetros correspondentes
    // como Entrada/Saída conforme o típico observado em outros formulários.
    async function intSugIaAplicar() {
      const mapa = iaMapaMarcado('intSugIaLista', 'int-sug-ia', intSugSugestoesIA);   // NOME parâmetro (upper) → codFormularioCampo
      const qtd = Object.keys(mapa).length;
      if (!qtd) { $('intSugStatus').textContent = 'Marque ao menos uma correspondência para usar.'; return; }
      const nome = $('intNome').value.trim();
      if (!nome) { $('intSugStatus').textContent = 'Informe o nome da integração antes de salvar.'; return; }
      const codIntegracao = parseInt($('intCodIntegracao').value, 10) || 0;
      const idPorNomeParam = {};
      intSugFaltantes.forEach(r => { idPorNomeParam[String(r.parametroHttp).trim().toUpperCase()] = r; });
      try {
        showOv('Salvando correspondências confirmadas...');
        let falhas = 0, salvos = 0;
        for (const [paramUpper, codFormularioCampo] of Object.entries(mapa)) {
          const ref = idPorNomeParam[paramUpper];
          if (!ref) continue;
          const maxOrdem = intParams.length ? Math.max(...intParams.map(p => p.ordem || 0)) : 0;
          const payload = {
            codIntegracao,
            codFormularioCampo: String(codFormularioCampo),
            parametroHttp: ref.parametroHttp,
            entrada: ref.entrada ? 1 : 0,
            saida: ref.saida ? 1 : 0,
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
        hideOv();
        await intRecarregarListagem();
        $('intStatus').textContent = falhas
          ? salvos + ' parâmetro(s) salvo(s) via IA; ' + falhas + ' falha(s).'
          : salvos + ' parâmetro(s) salvo(s) a partir da correspondência da IA.';
        intSugSugestoesIA = [];
        $('intSugIaLista').style.display = 'none';
        $('intSugIaAcoes').style.display = 'none';
        intSugAtualizarVisibilidade();
      } catch (e) {
        hideOv();
        $('intSugStatus').textContent = 'Erro ao salvar: ' + e.message;
      }
    }

