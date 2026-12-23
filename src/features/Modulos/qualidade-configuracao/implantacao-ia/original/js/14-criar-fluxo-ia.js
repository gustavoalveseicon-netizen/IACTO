// Implantação IA · criar-fluxo-ia
// Criar fluxo com IA: formulário base, subformulários, plano, rascunho automático.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── CRIAR FLUXO COM IA ───────────────────────────────────────────────
    // A IA gera um PLANO do fluxo (etapas, formulários+campos, ações+condições);
    // o usuário revisa e só então o plano é executado no ACTO reaproveitando as
    // funções de escrita já existentes (Fluxo/Cadastrar, Formulario/Inserir,
    // vínculo etapa↔form, Etapa/AtualizarEtapaAcao + InserirEtapaAcoesRegra).
    // A carta de serviço (entidade do ACTO) é pesquisada e seu texto entra no
    // prompt como contexto. Escopo desta versão: fluxo + etapas + formulários +
    // ações/condições (integrações, alertas, cópias e entidades ficam de fora).
    let iaServicos = [];          // serviços da busca de carta (passo 1)
    let iaCartaTexto = '';        // texto da carta selecionada
    let iaCartaNome = '';
    let iaDocTexto = '';          // instruções do documento anexado
    let iaDocNome = '';
    let iaPlano = null;           // plano gerado pela IA
    let iaServicosLivres = [];    // serviços livres p/ relacionar (passo 2)
    let iaSvPlanejado = null;     // {nome, descricao} do "Implantar" do planejamento
    let iaModoEdicao = false;     // true = editando um fluxo existente
    let iaOrigem = null;          // {codFluxo, etapas:[{nome,codEtapa,codFormulario,campos:[{nome,codFormularioCampo}]}]}

    // Livro-razão da criação por IA: guarda o progresso já gravado no ACTO para
    // que "Tentar novamente" RETOME de onde parou, sem recriar o que já existe.
    //  • codFluxo: fluxo já cadastrado (não recadastra na retomada);
    //  • formCods[etapa\u0001nome] = cod: formulário já inserido (não reinsere);
    //  • formPorEtapa/criados/integTot/integFalhas: acumulados entre tentativas;
    //  • formPulados[chave]: campos inválidos pulados por formulário (relatório).
    // É criado do zero a cada nova execução (retomar === false).
    let iaExecLedger = null;
    // Contexto do último erro de inserção de formulário (para o tratamento em
    // tela "Remover campo e continuar") e o índice do campo escolhido.
    let iaErroFormAtual = null;
    let iaCampoRemoverIdx = null;
    // Registro do que a execução do plano já criou.
    function iaNovoLedger() {
      return {
        codFluxo: null, nomeFluxo: null, formCods: {}, formNomes: {}, formPorEtapa: {}, criados: [],
        integTot: 0, integFalhas: [], formPulados: {}, camposRemovidos: {}, copiaFeita: false
      };
    }          // {codFluxo, etapas:[{nome,codEtapa,codFormulario,campos:[{nome,codFormularioCampo}]}]}

    // ── IA Externa: ponte com o chat do Copilot da Eicon ──────────────────
    // O mesmo assistente, com outro transporte: em vez de o hub chamar o
    // provedor configurado no Painel, o pedido vai ao chat lateral, que fala com
    // o Copilot do eicon.ghe.com pela conta do próprio usuário. Tudo o que vem
    // depois (parse, saneamento, rascunho, gravação no ACTO) é o caminho já
    // existente.
    let iaModoExterno = false;    // true = chat lateral com o Copilot da Eicon

    // Formulário base do ACTO: cabeçalho (Identificação do Interessado), rodapé
    // (Registro) e integrações padrão. Em vez de reconstruir os blocos, cada
    // formulário gerado PARTE DE UM CLONE deste — a IA só acrescenta os campos
    // da etapa. Lido uma única vez do ACTO.
    const IA_FORM_PADRAO = 30168;
    let iaBase = { carregado: false, erro: '', campos: [], integracoes: [], regras: [] };

    // ── Origem do formulário base ──
    // modo 'sistema' = o 30168 de sempre; 'nenhum' = sem cabeçalho/rodapé;
    // 'proprios' = um ou mais formulários do ambiente, combinados em um só base.
    // A escolha fica em localStorage por ambiente+cliente, porque o código de
    // formulário só vale dentro de um ambiente.
    let iaBaseConfig = { modo: 'sistema', cods: [], nomes: {} };
    let iaBaseBuscaTimer = null;

    // Chave local da configuração de formulário base.
    function iaBaseConfigChave() {
      return 'iaBaseConfig:' + String(activeEnvKey || '') + ':' + String(paramClientes[activeClientIdx]?.id ?? paramClientes[activeClientIdx]?.valor ?? '');
    }
    // Carrega a origem do formulário base.
    function iaBaseConfigCarregar() {
      let cfg = null;
      try { cfg = JSON.parse(localStorage.getItem(iaBaseConfigChave()) || 'null'); } catch (_) { cfg = null; }
      const modo = ['sistema', 'nenhum', 'proprios'].includes(cfg?.modo) ? cfg.modo : 'sistema';
      const cods = Array.isArray(cfg?.cods) ? cfg.cods.map(n => parseInt(n, 10)).filter(n => Number.isInteger(n) && n > 0) : [];
      const nomes = (cfg?.nomes && typeof cfg.nomes === 'object') ? cfg.nomes : {};
      const novo = { modo, cods: [...new Set(cods)].slice(0, IA_BASE_MAX), nomes };
      if (JSON.stringify(novo) !== JSON.stringify(iaBaseConfig)) iaBaseResetar();
      iaBaseConfig = novo;
      iaBaseRenderConfig();
    }
    // Grava a origem do formulário base.
    function iaBaseConfigGravar() {
      try { localStorage.setItem(iaBaseConfigChave(), JSON.stringify(iaBaseConfig)); } catch (_) { /* sem persistência: segue só na sessão */ }
    }
    // Qualquer troca de origem invalida o base já lido.
    function iaBaseResetar() {
      Object.assign(iaBase, { carregado: false, erro: '', dominiosOk: false, campos: [], integracoes: [], regras: [] });
      iaBaseCtl.ger++;
    }
    // Rótulo da origem do formulário base.
    function iaBaseRotulo() {
      if (iaBaseConfig.modo === 'nenhum') return 'nenhum';
      if (iaBaseConfig.modo === 'proprios') {
        return iaBaseConfig.cods.length ? 'formulário(s) ' + iaBaseConfig.cods.join(', ') : 'nenhum formulário escolhido';
      }
      return String(IA_FORM_PADRAO);
    }
    // Muda a origem do formulário base.
    function iaBaseTrocarModo(modo) {
      if (!['sistema', 'nenhum', 'proprios'].includes(modo)) return;
      iaBaseConfig.modo = modo;
      iaBaseConfigGravar();
      iaBaseResetar();
      iaBaseRenderConfig();
    }
    // Desenha a configuração do formulário base.
    function iaBaseRenderConfig() {
      const sel = $('iaBaseModo');
      if (!sel) return;
      sel.value = iaBaseConfig.modo;
      $('iaBaseProprios').style.display = iaBaseConfig.modo === 'proprios' ? '' : 'none';
      const box = $('iaBaseSel');
      if (!iaBaseConfig.cods.length) {
        box.innerHTML = iaBaseConfig.modo === 'proprios'
          ? '<span style="color:var(--danger)">Nenhum formulário escolhido — pesquise acima e clique para adicionar.</span>' : '';
        return;
      }
      box.innerHTML = iaBaseConfig.cods.map((cod, i) => `
        <div style="display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--bd)">
          <span style="color:var(--t3);font-family:monospace;min-width:22px">${i + 1}.</span>
          <span style="flex:1">${esc(iaBaseConfig.nomes[cod] || ('FORM_' + cod))} <span style="color:var(--t3);font-family:monospace">${cod}</span></span>
          <button class="btn-s" style="padding:1px 6px" title="Subir na ordem" aria-label="Subir ${esc(iaBaseConfig.nomes[cod] || cod)}" ${i === 0 ? 'disabled' : ''} onclick="iaBaseMover(${cod},-1)">↑</button>
          <button class="btn-s" style="padding:1px 6px" title="Descer na ordem" aria-label="Descer ${esc(iaBaseConfig.nomes[cod] || cod)}" ${i === iaBaseConfig.cods.length - 1 ? 'disabled' : ''} onclick="iaBaseMover(${cod},1)">↓</button>
          <button class="btn-s" style="padding:1px 6px;color:var(--danger);border-color:var(--danger)" title="Remover da lista" aria-label="Remover ${esc(iaBaseConfig.nomes[cod] || cod)}" onclick="iaBaseRemoverCod(${cod})">✕</button>
        </div>`).join('');
    }
    // Busca formulários base (com espera).
    function iaBaseBuscar() {
      clearTimeout(iaBaseBuscaTimer);
      iaBaseBuscaTimer = setTimeout(iaBaseBuscarAgora, 300);
    }
    // Consulta formulários para usar como base.
    async function iaBaseBuscarAgora() {
      const q = $('iaBaseBusca').value.trim();
      const cx = $('iaBaseLista');
      if (q.length < 2) { cx.style.display = 'none'; return; }
      cx.style.display = '';
      cx.innerHTML = '<div style="padding:8px;font-size:12px;color:var(--t3)">Buscando...</div>';
      try {
        const all = await listaTodosFormularios();
        const qn = norm(q);
        const res = all.filter(f => norm(f.nome || '').includes(qn) || String(f.codFormulario || '').includes(q)).slice(0, 40);
        cx.innerHTML = res.length
          ? res.map(f => {
            const cod = parseInt(f.codFormulario, 10) || 0;
            const ja = iaBaseConfig.cods.includes(cod);
            return `<div style="padding:7px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:${ja ? 'default' : 'pointer'};opacity:${ja ? '.55' : '1'}"
              ${ja ? '' : `onclick="iaBaseAdicionarCod(${cod})"`}
              onmouseover="this.style.background='var(--bg)'" onmouseout="this.style.background=''">
              ${esc(f.nome || '?')}
              <span style="color:var(--t3);font-family:monospace"> ${cod}</span>${ja ? ' <span style="color:var(--t3)">(já na lista)</span>' : ''}
            </div>`;
          }).join('')
          : '<div style="padding:8px;font-size:12px;color:var(--t3)">Nenhum formulário encontrado.</div>';
      } catch (e) {
        cx.innerHTML = '<div style="padding:8px;font-size:12px;color:var(--danger)">Não foi possível pesquisar os formulários (' + esc(e.message) + '). Confira a conexão e a sessão do ambiente e tente de novo.</div>';
      }
    }
    // Adiciona um formulário base.
    function iaBaseAdicionarCod(cod) {
      cod = parseInt(cod, 10);
      if (!(cod > 0) || iaBaseConfig.cods.includes(cod)) return;
      if (iaBaseConfig.cods.length >= IA_BASE_MAX) {
        // aviso inline (sem alert): #iaBaseSel é aria-live, o leitor de tela anuncia
        iaBaseRenderConfig();
        $('iaBaseSel').insertAdjacentHTML('afterbegin', '<div style="color:var(--danger);padding:4px 0">No máximo ' + IA_BASE_MAX + ' formulários padrões. Remova um da lista antes de adicionar outro.</div>');
        $('iaBaseLista').style.display = 'none';
        return;
      }
      iaBaseConfig.cods.push(cod);
      iaBaseConfig.nomes[cod] = (allForms || []).find(f => parseInt(f.codFormulario, 10) === cod)?.nome || ('FORM_' + cod);
      $('iaBaseBusca').value = '';
      $('iaBaseLista').style.display = 'none';
      iaBaseConfigGravar();
      iaBaseResetar();
      iaBaseRenderConfig();
    }
    // Remove um formulário base.
    function iaBaseRemoverCod(cod) {
      iaBaseConfig.cods = iaBaseConfig.cods.filter(c => c !== cod);
      delete iaBaseConfig.nomes[cod];
      iaBaseConfigGravar();
      iaBaseResetar();
      iaBaseRenderConfig();
    }
    // Reordena formulários base.
    function iaBaseMover(cod, delta) {
      const i = iaBaseConfig.cods.indexOf(cod), j = i + delta;
      if (i < 0 || j < 0 || j >= iaBaseConfig.cods.length) return;
      [iaBaseConfig.cods[i], iaBaseConfig.cods[j]] = [iaBaseConfig.cods[j], iaBaseConfig.cods[i]];
      iaBaseConfigGravar();
      iaBaseResetar();
      iaBaseRenderConfig();
    }

    // Combina N formulários lidos do ACTO em um único base: cabeçalhos (antes
    // do bloco REGISTRO) de todos, na ordem, seguidos dos rodapés de todos.
    // Nome de campo repetido entra uma vez só (o primeiro vence) — a integração
    // ou regra que apontava para a cópia descartada segue apontando para o
    // campo original, que tem o mesmo nome.
    function iaBaseCombinar(lidos) {
      const nk = s => String(s || '').trim().toUpperCase();
      const vistos = new Set();
      const cabecalho = [], rodape = [];
      const integracoes = [], regras = [];
      const push = (alvo, c) => { const n = nk(c.nome); if (n && vistos.has(n)) return; if (n) vistos.add(n); alvo.push(c); };
      lidos.forEach(f => {
        const div = iaBaseDividido({ campos: f.campos });
        div.cabecalho.forEach(c => push(cabecalho, c));
        div.rodape.forEach(c => push(rodape, c));
        integracoes.push(...((f.extras || {}).integracoes || []));
        regras.push(...((f.extras || {}).regras || []));
      });
      return { campos: [...cabecalho, ...rodape], integracoes, regras };
    }

    // O arquivo base contém IDs de OUTRO cliente. Preservamos os controles no
    // rascunho, mas nunca usamos esses IDs sem uma escolha explícita no ambiente.
    let iaSubformConfig = { modo: 'ignorar', mapeamentos: {} };
    let iaSubformCatalogo = [];

    // Diz se o campo é subformulário.
    function iaEhSubform(c) {
      return Number(c?.codCampo ?? c?.tipoCampo) === 24;
    }

    // Referência de um subformulário.
    function iaSubformRef(c) {
      const tipo = String(c.subformTipo || '').trim().toUpperCase();
      const numero = Number(c.codFormularioSub);
      const cod = !c._iaSubArquivo && Number.isInteger(numero) && numero > 0 ? numero : 0;
      if (tipo) return { chave: 'tipo:' + tipo, nome: tipo, cod };
      if (cod) {
        return { chave: 'acto:' + cod, nome: 'Código ' + cod, cod };
      }
      const nome = String(c.nome || c.legenda || '').trim().toUpperCase();
      return { chave: 'base:' + nome, nome: nome || '(sem tipo)', cod: 0 };
    }

    // Subformulários citados no plano.
    function iaSubformRefsPlano(p, incluirDefinicoes = true) {
      const refs = new Map();
      const registrar = c => {
        const r = iaSubformRef(c), anterior = refs.get(r.chave);
        r.ambiguo = !!anterior?.ambiguo || !!(anterior?.cod && r.cod && anterior.cod !== r.cod);
        r.cod = anterior?.cod || r.cod;
        refs.set(r.chave, r);
      };
      (p.formularios || []).forEach(f => {
        const lista = iaEditor.formularios.get(f)?.campos || iaCamposFormularioPlano(f, [], []);
        lista.filter(iaEhSubform).forEach(registrar);
      });
      // Tipos aninhados também precisam de escolha explícita.
      if (incluirDefinicoes) (p.subformularios || []).forEach(s =>
        (Array.isArray(s?.campos) ? s.campos : []).filter(iaEhSubform).forEach(registrar));
      return [...refs.values()];
    }

    // Muda o tratamento de subformulários.
    function iaSubformTrocarModo(modo) {
      if (iaExecLedger?.plano) {
        $('iaSubformStatus').textContent = 'A execução está congelada. Retome pelo acompanhamento.';
        iaSubformRender();
        return;
      }
      if (!['reutilizar', 'novos', 'ignorar'].includes(modo)) return;
      iaGuardarEditor();
      iaSubformConfig = { ...iaSubformConfig, modo };
      if (iaPlano) iaPlano.subformConfig = JSON.parse(JSON.stringify(iaSubformConfig));
      iaSubformRender();
    }

    // Desenha as opções de subformulários.
    function iaSubformRender() {
      const config = iaPlano?.subformConfig || iaSubformConfig;
      const bloqueado = !!iaExecLedger?.plano;
      for (const id of ['iaSubformModo1', 'iaSubformModo2']) {
        $(id).value = config.modo;
        $(id).disabled = bloqueado;
      }
      $('iaSubformAtualizar').disabled = bloqueado;
      const el = $('iaSubformVinculos');
      el.textContent = '';
      if (!iaPlano) return;
      if (config.modo === 'ignorar') {
        el.textContent = 'Nenhum subformulário será criado ou associado. Os demais campos e suas opções serão preservados.';
        return;
      }
      for (const ref of iaSubformRefsPlano(iaPlano)) {
        const gerado = config.modo === 'novos' && ref.chave.startsWith('tipo:') &&
          iaPlano.subformularios?.some(s => 'tipo:' + String(s?.tipo || '').trim().toUpperCase() === ref.chave);
        const label = document.createElement('label');
        label.className = 'prop-label';
        label.textContent = ref.nome + (gerado ? ' — definição gerada (uma cópia neste fluxo)' :
          config.modo === 'novos' ? ' — modelo a clonar' : ' — destino a reaproveitar (estrutura existente, sem alterações)');
        el.appendChild(label);
        if (gerado) {
          const def = iaPlano.subformularios.find(s => 'tipo:' + String(s?.tipo || '').trim().toUpperCase() === ref.chave);
          const detalhes = document.createElement('details'), resumo = document.createElement('summary'), conteudo = document.createElement('pre');
          resumo.textContent = 'Ver campos do tipo (para mudar, peça um ajuste à IA)';
          conteudo.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px';
          conteudo.textContent = JSON.stringify(def, null, 2);
          detalhes.append(resumo, conteudo); el.appendChild(detalhes);
          continue;
        }
        const select = document.createElement('select');
        select.className = 'prop-select';
        select.disabled = bloqueado;
        label.appendChild(select);
        select.add(new Option('Escolha pelo nome e código — não há associação automática por nome', ''));
        iaSubformCatalogo.forEach(s => select.add(new Option(s.nome + ' · código ' + s.codFormulario, s.codFormulario)));
        select.value = (Object.hasOwn(config.mapeamentos, ref.chave) ? config.mapeamentos[ref.chave] : !ref.ambiguo && ref.cod) || '';
        select.onchange = () => {
          if (iaExecLedger?.plano) return;
          config.mapeamentos[ref.chave] = Number(select.value) || 0;
          iaSubformConfig = JSON.parse(JSON.stringify(config));
        };
      }
    }

    // Carrega os subformulários do cliente.
    async function iaSubformLerCatalogo() {
      const arr = await iaLerListaCadastro(ACTO + '/api/Formulario/carregarSubFormularios', 'subformulários');
      // Mesmo endpoint/flags do seletor de subformulários do editor completo.
      return arr.filter(f => {
        if (!f || typeof f !== 'object') return false;
        const flagKey = Object.keys(f).find(k => /permiteSub|subForm|flgSub/i.test(k));
        return iaCodigoCadastro(f.codFormulario) != null && (!flagKey || Number(f[flagKey]) > 0);
      });
    }

    // Atualiza o mapeamento de subformulários.
    async function iaSubformAtualizarLista() {
      if (iaExecLedger?.plano) return;
      try { iaGuardarEditor(); }
      catch (e) { $('iaSubformStatus').textContent = e.message; return; }
      const config = iaPlano?.subformConfig || iaSubformConfig, env = activeEnvKey, cliente = activeClientIdx;
      const clienteId = String(paramClientes[cliente]?.id);
      const atual = () => config === (iaPlano?.subformConfig || iaSubformConfig) && env === activeEnvKey &&
        cliente === activeClientIdx && clienteId === String(paramClientes[activeClientIdx]?.id);
      $('iaSubformAtualizar').disabled = true;
      $('iaSubformStatus').textContent = 'Lendo os subformulários do ambiente…';
      try {
        const lista = await iaSubformLerCatalogo();
        if (!atual() || iaExecLedger?.plano) return;
        iaSubformCatalogo = lista;
        iaSubformRender();
        $('iaSubformStatus').textContent = iaSubformCatalogo.length + ' subformulário(s). Nomes iguais não são associados automaticamente; confira o código.';
      } catch (e) {
        if (atual()) $('iaSubformStatus').textContent = e.message;
      } finally { if (atual()) $('iaSubformAtualizar').disabled = !!iaExecLedger?.plano; }
    }

    // Trecho do prompt sobre subformulários.
    function iaSubformPrompt() {
      const modo = (iaPlano?.subformConfig || iaSubformConfig).modo;
      return `SUBFORMULÁRIOS: modo escolhido = ${modo}.
Use tipoCampo:24 e subformTipo:"TIPO_LOGICO" nos campos de subformulário, repetindo EXATAMENTE o mesmo
subformTipo em todas as etapas que usam a mesma estrutura. Não invente codFormularioSub.
Inclua no topo "subformularios":[{"tipo":"TIPO_LOGICO","nome":"SUB_TIPO","campos":[...]}].
Os campos filhos usam o mesmo contrato de campos, inclusive opcoes, mas NÃO podem conter outro subformulário.
O ACTO não permite tipos 18, 24, 25, 26, 30 ou 31 dentro de um subformulário. Não gere aninhamentos nem ciclos.
Defina cada tipo uma única vez; tipos repetidos precisam ter definição idêntica.
Em novos, a definição é obrigatória: será criado um subformulário por tipo POR FLUXO, compartilhado nas etapas.
Em reutilizar, o operador escolherá o existente no rascunho; nenhuma definição será criada ou aplicada ao existente.
Em ignorar, não gere campos tipo 24 nem definições. Os controles tipo 24 do base/editor serão excluídos na criação.`;
    }

    // Lê um subformulário modelo.
    async function iaSubformLerModelo(cod, nome) {
      const ler = rota => iaLerDadosCadastro(ACTO + '/api/' + rota, 'modelo "' + nome + '"');
      // Não usar coletarExtrasFormulario aqui: ele filtra só invisibilidade e
      // engole falhas de leitura. Ausência de resposta não prova ausência de regras.
      for (const rota of ['Regra/ObterRegrasFormulario', 'Integracao/pesquisarIntegracoesMapeamento']) {
        if (extrairArray(await ler(rota + '?codFormulario=' + cod)).length) {
          throw new Error('O modelo "' + nome + '" tem integrações/regras. Use Reaproveitar ou um modelo sem essas configurações; a clonagem parcial foi bloqueada.');
        }
      }
      const meta = await ler('Formulario/PesquisarFormularioCodigo?codFormulario=' + cod);
      const d = await ler('Formulario/PesquisarCampos?codFormulario=' + cod + '&configMode=true');
      const raw = d?.data ?? d;
      const campos = Array.isArray(raw) ? raw : (raw?.camposformulario || extrairArray(raw));
      if (!campos.length) throw new Error('Modelo "' + nome + '" sem campos. Escolha outro modelo antes de criar.');
      const hidr = await embutirOpcoesInternas(campos, { lerJson: iaLerDadosCadastro });
      if (hidr?.falhas?.length) throw new Error('Opções incompletas no subformulário ' + nome + ': ' + hidr.falhas.join('; '));
      return { nome: meta?.data?.nome || nome, descricao: meta?.data?.descricao || nome, campos };
    }

    // Pré-validação só lê. Resolve TODAS as dependências antes de qualquer
    // escrita, sem casar por nome e sem chamar o clone cross-env (que deduplica
    // no ambiente e descarta ciclos, semânticas erradas para esta opção).
    async function iaSubformPreparar(p) {
      const config = p.subformConfig || { modo: 'ignorar', mapeamentos: {} };
      const refs = iaSubformRefsPlano(p);
      const preparado = { modo: config.modo, ordem: [], existentes: {} };
      if (config.modo === 'ignorar' || !refs.length) return preparado;
      let ids;
      const definicoes = new Map();
      const canonico = x => JSON.stringify(x, function(k, v) {
        return v && !Array.isArray(v) && typeof v === 'object'
          ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v;
      });
      for (const s of p.subformularios || []) {
        const tipo = String(s?.tipo || '').trim().toUpperCase();
        if (!tipo || !Array.isArray(s.campos)) throw new Error('Definição de subformulário inválida. Peça à IA tipo e campos em subformularios.');
        const chave = 'tipo:' + tipo;
        const anterior = definicoes.get(chave);
        if (anterior && canonico(anterior) !== canonico(s)) throw new Error('Definições conflitantes para ' + tipo + '. Ajuste o rascunho: uma definição por tipo.');
        definicoes.set(chave, s);
      }
      const visitados = new Set(), pilha = new Set(), leituras = new Map();
      const visitar = async ref => {
        if (pilha.has(ref.chave)) throw new Error('Ciclo de subformulários em ' + ref.nome + '. Remova a referência circular no rascunho/modelo antes de criar.');
        if (visitados.has(ref.chave)) return;
        if (visitados.size + pilha.size >= 100) throw new Error('Mais de 100 tipos de subformulário. Reduza o plano antes de criar.');
        const cod = Number(Object.hasOwn(config.mapeamentos, ref.chave) ? config.mapeamentos[ref.chave] : ref.cod);
        const def = definicoes.get(ref.chave);
        if (config.modo === 'reutilizar' || !def) {
          if (ref.ambiguo && !Object.hasOwn(config.mapeamentos, ref.chave)) throw new Error('O tipo "' + ref.nome +
            '" tem códigos diferentes entre os formulários. Escolha um único código em Revisar vínculos / carregar ambiente.');
          if (!ids) ids = new Set((await iaSubformLerCatalogo()).map(s => Number(s.codFormulario)));
          if (!ids.has(cod)) throw new Error('Subformulário "' + ref.nome + '" sem vínculo válido. Em Revisar vínculos / carregar ambiente, escolha o código ' +
            (config.modo === 'novos' ? 'do modelo a clonar. Para tipos gerados, peça à IA subformTipo e sua definição em subformularios; o arquivo base não contém os campos filhos, então exige um modelo local ou a opção Ignorar.' : 'a reaproveitar. Nada será criado automaticamente.'));
        }
        pilha.add(ref.chave);
        if (config.modo === 'reutilizar') {
          preparado.existentes[ref.chave] = cod;
        } else {
          let campos, nome, descricao;
          if (def) {
            if (!def.campos.length) throw new Error('Tipo ' + ref.nome + ' sem campos. Peça a definição completa à IA.');
            const usados = new Set();
            campos = def.campos.map((c, i) => {
              if (!c || !(c.nome || c.legenda) || ![1, 2, 3, 4, 5, 7, 9, 11, 21, 24].includes(Number(c.tipoCampo))) {
                throw new Error('Campo inválido no tipo ' + ref.nome + '. Corrija a definição antes de criar.');
              }
              return iaCriarCampoLocal(c, usados, i + 1);
            });
            campos.forEach((c, i) => { c.codFormularioCampo = 'iaSub_' + i; });
            nome = def.nome || ref.nome; descricao = def.descricao || nome;
          } else {
            if (!leituras.has(cod)) {
              const f = await iaSubformLerModelo(cod, ref.nome);
              leituras.set(cod, f);
            }
            const f = leituras.get(cod);
            campos = iaClonarCamposEditor(f.campos); nome = f.nome; descricao = f.descricao;
          }
          for (const c of campos.filter(iaEhSubform)) await visitar(iaSubformRef(c));
          preparado.ordem.push({ chave: ref.chave, nome, descricao, campos });
        }
        pilha.delete(ref.chave); visitados.add(ref.chave);
      };
      // Só raízes usadas pelas etapas. Definições não referenciadas não criam
      // órfãos; dependências são percorridas a partir destas raízes.
      for (const ref of iaSubformRefsPlano(p, false)) await visitar(ref);
      // Fonte: app172.js/tipoInvalidoSubformulario + formatarCampos. O clone
      // cross-env aceitava dependências, mas isso NÃO prova que um formulário
      // habilitado como subformulário possa conter outro (tipo 24 é proibido).
      for (const s of preparado.ordem) {
        const invalido = s.campos.find(c => [18, 24, 25, 26, 30, 31].includes(Number(c.codCampo)));
        if (invalido) throw new Error('O ACTO não permite o campo "' + invalido.nome + '" (tipo ' + invalido.codCampo +
          ') dentro do subformulário "' + s.nome + '". Remova o aninhamento/tipo não permitido no rascunho ou escolha outro modelo antes de criar.');
      }
      return preparado;
    }

    // Aplica o modo de subformulário aos campos.
    function iaSubformAplicar(lista, L) {
      const modo = L.subforms?.modo || 'ignorar';
      if (modo === 'ignorar') return lista.filter(c => !iaEhSubform(c));
      return lista.map(c => {
        if (!iaEhSubform(c)) return c;
        const ref = iaSubformRef(c);
        const cod = modo === 'reutilizar' ? L.subforms.existentes[ref.chave] : L.subformCods[ref.chave];
        if (!(Number(cod) > 0)) throw new Error('Vínculo não resolvido: ' + ref.nome + '. Revise os subformulários antes de criar.');
        return { ...c, codFormularioSub: Number(cod) };
      });
    }

    // Cria os subformulários novos no ACTO.
    async function iaSubformCriar(L, ctx) {
      if (L.subforms.modo !== 'novos') return;
      if (L.subformIncerto) throw new Error('Confirme no acompanhamento o código do subformulário "' +
        L.subformIncerto.nome + '". A resposta anterior não confirmou o resultado; repetir poderia duplicar o cadastro.');
      L.subformCods ||= {};
      L.subformNomes ||= {};
      for (const s of L.subforms.ordem) {
        if (L.subformCods[s.chave]) continue;
        const nome = L.subformNomes[s.chave] ||= iaNomeLivre('SUB_' + iaNomeToken(ctx.servicoNome) + '_' + iaNomeToken(s.nome), ctx.nomesUsados);
        ctx.nomesUsados.add(nome.toUpperCase());
        const campos = iaSubformAplicar(iaClonarCamposEditor(s.campos), L);
        iaLog('Criando subformulário "' + nome + '"…');
        L.subformIncerto = { chave: s.chave, nome };
        let cod;
        try {
          cod = await inserirFormularioNoDestino({ nome, descricao: s.descricao, campos, permiteSubFormulario: true }, { timeoutMs: 30000 });
        } catch (e) {
          if (e.actoRejeitou) L.subformIncerto = null;
          throw e;
        }
        if (iaCodigoCadastro(cod) == null) throw new Error('ACTO não confirmou o código de "' + nome + '". Confira o cadastro no ACTO antes de tentar novamente.');
        // Registrar IMEDIATAMENTE após a resposta, antes de logs/pausas.
        L.subformCods[s.chave] = Number(cod);
        L.subformIncerto = null;
        iaLog('Subformulário "' + nome + '" criado (cod ' + cod + '), compartilhado neste fluxo.', 'ok');
        await pausa(200);
      }
    }

    // Confere criação incerta de subformulário.
    async function iaSubformReverCriacao() {
      return iaReverCriacaoIncerta('subform');
    }

    // Confere criação incerta de fluxo.
    async function iaFluxoReverCriacao() {
      return iaReverCriacaoIncerta('fluxo');
    }

    // Pede confirmação de criação sem resposta clara.
    async function iaReverCriacaoIncerta(tipo) {
      const fluxo = tipo === 'fluxo', chave = fluxo ? 'fluxoIncerto' : 'subformIncerto';
      const L = iaExecLedger, pendente = L?.[chave];
      if (!pendente || L.executando) return;
      const mesmoAmbiente = () => L.ambiente === activeEnvKey && L.cliente === String(paramClientes[activeClientIdx]?.id);
      const ambienteErro = 'Volte ao ambiente/cliente original para confirmar o cadastro.';
      const consulta = {};
      const vigente = () => L === iaExecLedger && L[chave] === pendente && el._iaConsulta === consulta;
      const ler = () => fluxo ? iaLerListaCadastro(FLUXOS_URL, 'fluxos') : iaSubformLerCatalogo();
      const codigo = s => iaCodigoCadastro(fluxo ? s.codFluxo ?? s.codigo : s.codFormulario);
      const candidatos = lista => lista.filter(s => s && codigo(s) != null &&
        String(s.nome).trim().toUpperCase() === pendente.nome.toUpperCase() &&
        !(pendente.codigosAnteriores || []).includes(codigo(s)));
      iaAcompLimparExtra();
      const el = $('iaAcompExtra');
      el._iaConsulta = consulta;
      el.hidden = false;
      el.textContent = 'Lendo o cadastro para confirmar "' + pendente.nome + '"…';
      try {
        if (!mesmoAmbiente()) throw new Error(ambienteErro);
        const lista = await ler();
        if (!vigente()) return;
        if (!mesmoAmbiente()) throw new Error(ambienteErro);
        el.textContent = 'Confira o nome e o código no ACTO. Só associe o cadastro criado nesta execução. ';
        const select = document.createElement('select');
        select.className = 'prop-select';
        select.setAttribute('aria-label', (fluxo ? 'Fluxo' : 'Subformulário') + ' já criado a confirmar');
        select.add(new Option('Selecione o cadastro confirmado', ''));
        candidatos(lista).forEach(s => select.add(new Option(s.nome + ' · ' + codigo(s), codigo(s))));
        el.appendChild(select);
        const btn = document.createElement('button');
        btn.className = 'btn-a'; btn.textContent = 'Confirmar código e retomar';
        btn.onclick = async () => {
          const cod = iaCodigoCadastro(select.value);
          if (!cod || !vigente() || L.executando || btn.disabled) return;
          btn.disabled = true;
          try {
            if (!mesmoAmbiente()) throw new Error(ambienteErro);
            const confirmados = candidatos(await ler()).filter(s => codigo(s) === cod);
            if (!vigente() || L.executando) return;
            if (!mesmoAmbiente()) throw new Error(ambienteErro);
            if (confirmados.length !== 1) throw new Error('O código não foi confirmado no cadastro atual. Recarregue a consulta e confira o nome/código no ACTO.');
            if (fluxo) L.codFluxo = cod;
            else L.subformCods[pendente.chave] = cod;
            L[chave] = null;
            await iaExecutarPlano(true);
          } catch (e) { if (vigente()) aviso.textContent = e.message; }
          finally { btn.disabled = false; }
        };
        el.appendChild(btn);
        const aviso = document.createElement('p');
        aviso.textContent = 'Se o cadastro não aparecer, recarregue esta consulta após conferir no ACTO. Não inicie outra criação: o resultado anterior ainda não foi confirmado. Não haverá reenvio automático.';
        el.appendChild(aviso);
      } catch (e) { if (vigente()) el.textContent = e.message; }
      if (vigente()) {
        const reload = document.createElement('button');
        reload.className = 'btn-s'; reload.textContent = 'Recarregar consulta';
        reload.onclick = () => iaReverCriacaoIncerta(tipo); el.appendChild(reload);
      }
    }

    // O 30168 (cliente onde o padrão foi extraído) tem 2 campos Subformulário
    // (codCampo 24) no meio do cabeçalho — "SUB_FAM_ACTO" e
    // "SUB_COMPOSICAO_FAMILIAR_CADUNICO", específicos de CadÚnico daquele
    // município, com `codFormularioSub` (31527/28578) apontando para
    // formulários que só existem NAQUELE cliente. Como cada formulário
    // gerado clona o base inteiro, em qualquer outro cliente o ACTO recusa
    // o INSERT do vínculo de subformulário com "ORA-02291: …
    // FK_CODFRMSUBFRM … parent key not found" — a chave referenciada não
    // existe no cliente atual. Diferente da cópia de formulário/fluxo entre
    // clientes (que lê o subformulário de origem e recria/remapeia), o
    // padrão universal não tem de onde recriar esses dois — são
    // específicos do 30168, não fazem parte do cabeçalho/rodapé genérico —
    // então são descartados aqui.
    function filtrarCamposSubform(campos) {
      return (campos || []).filter(c => Number(c.codCampo) !== 24);
    }

    // Carrega o formulário base: ao vivo do ACTO; form-padrao.json só como degradê.
    // Subformulários do base seguem a configuração iaSubform* (não são mais
    // descartados por filtrarCamposSubform).
    // Estado de controle da leitura do base:
    //  ger   — geração; iaBaseResetar() incrementa, e uma leitura iniciada em
    //          geração antiga descarta o resultado em vez de gravar cache velho
    //  prom  — leitura em curso, compartilhada por quem chegar no meio
    //  lidos — cache por formulário já lido com sucesso (modo próprios), para
    //          reordenar/remover/tentar de novo sem reler o que já deu certo
    const iaBaseCtl = { ger: 0, prom: null, lidos: new Map() };
    const IA_BASE_MAX = 5;
    const IA_BASE_CACHE_MAX = 10;

    // Lê o base conforme a configuração e devolve o resultado SEM tocar em
    // iaBase; quem grava é iaCarregarBase, e só se a geração não mudou.
    async function iaCarregarBaseLer() {
      const r = { campos: [], integracoes: [], regras: [], erro: '', carregado: false, dominiosOk: false };
      // Sem formulário padrão: base vazio, pronto. Nada a ler do ACTO.
      if (iaBaseConfig.modo === 'nenhum') {
        r.dominiosOk = true; r.carregado = true;
        return r;
      }
      // Formulários próprios: lê cada um ao vivo e combina. Sem degradê por
      // arquivo — o snapshot form-padrao.json é só do 30168.
      if (iaBaseConfig.modo === 'proprios') {
        if (!iaBaseConfig.cods.length) {
          r.erro = 'Escolha ao menos um formulário padrão no passo 1 (ou troque para o padrão do sistema).';
          return r;
        }
        try {
          const lidos = [];
          for (const cod of iaBaseConfig.cods.slice(0, IA_BASE_MAX)) {
            const chave = String(activeEnvKey || '') + ':' + cod;
            let f = iaBaseCtl.lidos.get(chave);
            if (!f) {
              f = await lerFormularioOrigem(cod, iaBaseConfig.nomes[cod] || ('FORM_' + cod));
              if (!(f.dominiosFalhas || []).length) {
                // teto do cache: descarta a entrada mais antiga
                if (iaBaseCtl.lidos.size >= IA_BASE_CACHE_MAX) iaBaseCtl.lidos.delete(iaBaseCtl.lidos.keys().next().value);
                iaBaseCtl.lidos.set(chave, f);
              }
            }
            lidos.push(f);
          }
          const falhas = lidos.flatMap(f => f.dominiosFalhas || []);
          const comb = iaBaseCombinar(lidos);
          r.campos = comb.campos; r.integracoes = comb.integracoes; r.regras = comb.regras;
          if (falhas.length) {
            r.erro = 'Combos/radios do formulário base sem valores (' + falhas.length +
              '): ' + falhas.slice(0, 3).join('; ') + '. Recarregue para tentar de novo.';
            return r;
          }
          r.dominiosOk = true; r.carregado = true;
          return r;
        } catch (e) {
          r.erro = 'Falha ao carregar o(s) formulário(s) padrão(ões) ' + iaBaseConfig.cods.join(', ') + ': ' + e.message;
          return r;
        }
      }
      // Fonte de verdade dos campos + domínios: LIVE, seguindo o HAR do ACTO
      // (PesquisarCampos configMode traz codDomProcesso/codFonte/externo/
      // tipoObterValor; CarregarDominioCat por campo traz as opções de
      // combo/radio, internas e externas). O snapshot form-padrao.json perdeu
      // TODO domínio (codFonte/codDomProcesso zerados) — combos saíam vazios —,
      // então ele só entra como DEGRADÊ quando o ACTO não responde, sempre com
      // aviso e SEM marcar o base como completo em silêncio.
      try {
        const f = await lerFormularioOrigem(IA_FORM_PADRAO, 'PADRÃO');
        r.campos = f.campos;
        const extras = f.extras || {};
        r.integracoes = extras.integracoes || [];
        r.regras = extras.regras || [];
        const falhas = f.dominiosFalhas || [];
        if (falhas.length) {
          // hidratação incompleta NÃO pode marcar o base como pronto: o próximo
          // uso reprocessa e o aviso fica visível para o usuário agir.
          r.erro = 'Combos/radios do formulário base sem valores (' + falhas.length +
            '): ' + falhas.slice(0, 3).join('; ') + '. Recarregue para tentar de novo.';
          return r;   // carregado permanece false → nova tentativa
        }
        r.dominiosOk = true;
        r.carregado = true;
        return r;
      } catch (eLive) {
        // DEGRADÊ: snapshot (combos podem ficar sem valores). Avisa e NÃO marca
        // dominiosOk nem carregado — assim o app volta ao vivo quando o ACTO
        // responder, em vez de fixar um base incompleto.
        try {
          // Cada módulo tem o seu snapshot (/ia e /implantacao podem divergir).
          // `typeof`: os testes extraem esta função sozinha, sem o resto do script.
          const urlPadrao = typeof sigaFormPadraoUrl === 'function'
            ? sigaFormPadraoUrl(typeof SIGA_MODULO !== 'undefined' ? SIGA_MODULO : 'implantacao')
            : '/implantacao/form-padrao.json';
          const resp = await fetch(urlPadrao.replace(/^\/(implantacao|ia)\//, ''), { cache: 'no-store' });
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          const d = await resp.json();
          r.campos = (d.campos || []).map(c => iaEhSubform(c) ? { ...c, _iaSubArquivo: true } : c);
          r.integracoes = d.integracoes || [];
          r.regras = Array.isArray(d.regras) ? d.regras : [];
          r.erro = 'Formulário base lido do arquivo (ACTO indisponível: ' + eLive.message +
            '); combos podem ficar sem valores — recarregue quando o ACTO responder.';
          return r;   // carregado false → retry; aviso visível
        } catch (eFile) {
          r.erro = 'Falha ao carregar o formulário base: ' + eLive.message;
          return r;
        }
      }
    }

    // Carrega o formulário base conforme iaBaseConfig. Uma leitura por vez:
    // chamadas simultâneas compartilham a mesma Promise, e se a configuração
    // mudar no meio (geração diferente) o resultado é descartado e a leitura
    // recomeça com a configuração atual — nunca grava base de outra escolha.
    async function iaCarregarBase() {
      if (iaBase.carregado) return iaBase;
      if (iaBaseCtl.prom) return iaBaseCtl.prom;
      iaBaseCtl.prom = (async () => {
        try {
          for (;;) {
            const ger = iaBaseCtl.ger;
            iaBase.dominiosOk = false;
            iaBase.erro = '';
            const r = await iaCarregarBaseLer();
            if (ger !== iaBaseCtl.ger) continue;
            Object.assign(iaBase, r);
            return iaBase;
          }
        } finally {
          iaBaseCtl.prom = null;
        }
      })();
      return iaBaseCtl.prom;
    }

    // índice do bloco Registro (rodapé): o Label "LBL_REGISTRO"/"REGISTRO"
    function iaBaseRegistroIdx(base = iaBase) {
      const nk = s => String(s || '').trim().toUpperCase();
      return base.campos.findIndex(c => nk(c.nome) === 'LBL_REGISTRO' || nk(c.legenda) === 'REGISTRO');
    }

    // divide o base em cabeçalho (antes do Registro) e rodapé (Registro em diante)
    function iaBaseDividido(base = iaBase) {
      const idx = iaBaseRegistroIdx(base);
      return idx < 0
        ? { cabecalho: base.campos, rodape: [] }
        : { cabecalho: base.campos.slice(0, idx), rodape: base.campos.slice(idx) };
    }

    // monta os campos de um formulário: clone do base com os campos da etapa
    // inseridos antes do bloco Registro
    // estilo do Label de divisão (acordeon), igual ao do formulário padrão
    const IA_LABEL_STYLE = '{"font-size":"16px","font-family":"Arial","font-weight":"bold","font-style":"normal","color":"#000000","background":"transparent","padding":0}';

    // `pulados` (opcional) recebe os campos que a IA descreveu de forma inválida:
    // cada campo é montado em try/catch, o inválido é PULADO e registrado, e os
    // demais seguem. `indices` (opcional) recebe, para cada campo montado, o
    // índice dele em `camposEtapa` (vínculo com o resumo do plano).
    function iaCamposComBase(camposEtapa, pulados, indices) {
      const base = iaBase.campos.map(c => JSON.parse(JSON.stringify(c)));
      const usados = new Set(base.map(c => String(c.nome || '').trim().toUpperCase()));
      const meio = [];
      (camposEtapa || []).forEach((c, i) => {
        try {
          meio.push(iaCriarCampoLocal(c, usados, meio.length + 1));
          if (indices) indices.push(i);
        } catch (e) {
          if (pulados) pulados.push({ nome: (c && c.nome) || '', legenda: (c && c.legenda) || '', motivo: e.message });
        }
      });

      // seções do acordeon: cada Label abre uma seção nova; os campos seguintes
      // pertencem a ela. Numera a partir do maior pai do base para não colidir
      // (a renumeração no fim recoloca tudo na ordem certa).
      const baseMaxSecao = base.reduce((m, c) => Math.max(m, parseInt(c.codFormularioCampoPai, 10) || 0), 0);
      let secao = baseMaxSecao, ordem = 0, temSecao = false;
      meio.forEach(campo => {
        if (campo.codCampo === 1) {
          secao++; ordem = 0; temSecao = true;      // Label encabeça uma seção nova
          campo.style = IA_LABEL_STYLE;
          campo.datatype = '2';
          campo.tabIndex = '1';
        } else if (!temSecao) {
          secao++; ordem = 0; temSecao = true;      // campos antes de qualquer Label
        }
        campo.codFormularioCampoPai = secao;
        campo.ordenacao = ++ordem;                  // ordenação é DENTRO da seção
      });

      if (!base.length) return iaRenumerarSecoes(meio);
      const idx = iaBaseRegistroIdx();
      const campos = idx < 0
        ? [...base, ...meio]                                       // base sem bloco Registro
        : [...base.slice(0, idx), ...meio, ...base.slice(idx)];    // cabeçalho, etapa, rodapé
      return iaRenumerarSecoes(campos);
    }

    // Renumera as seções (codFormularioCampoPai) na ordem em que aparecem no array.
    // O ACTO monta o acordeon ordenando pelo NÚMERO da seção, não pela ordem dos
    // campos: sem isso, os campos da etapa (numerados acima dos do base) apareceriam
    // DEPOIS do rodapé "REGISTRO" (seção 8 do 30168). Renumerando, o rodapé fica
    // sempre com as últimas seções — ou seja, sempre no fim do formulário.
    function iaRenumerarSecoes(campos) {
      const mapa = new Map();
      let prox = 0;
      campos.forEach(c => {
        const pai = parseInt(c.codFormularioCampoPai, 10) || 0;
        if (!pai) return;                           // campo sem seção — não mexe
        if (!mapa.has(pai)) mapa.set(pai, ++prox);
        c.codFormularioCampoPai = mapa.get(pai);
      });
      return campos;
    }

    // `externo` = usar o chat do Copilot da Eicon (eicon.ghe.com) por
    // copiar/colar, em vez da IA configurada no Painel Administrativo. Nesse
    // modo não há chave nossa para exigir: o cérebro é a conta GHE de quem
    // está na frente da tela, então `aiConfig.configurada` não se aplica.
    function abrirIaFluxoModal(externo) {
      if (iaRetomadaObrigatoria()) return;
      iaSoltarEditor(true);
      if (activeClientIdx < 0) { alert('Selecione um cliente primeiro.'); return; }
      iaModoExterno = !!externo;
      if (!iaModoExterno && !aiConfig.configurada) {
        alert('A IA não está configurada. Peça ao administrador para configurar o Assistente de IA no Painel Administrativo (admin).');
        return;
      }
      iaModoEdicao = false; iaOrigem = null; iaEtapasFechadas = null; iaEditor.clipboard = null;
      copPlano.implantando = null;
      if ($('iaServBusca')) $('iaServBusca').value = '';
      catModoServico('ia', 'existente');
      $('iaModalTitle').textContent = '✨ Criar fluxo com IA';
      copResetFluxo();  // zera a conversa e acerta o rótulo de "gerar"
      $('iaBtnAlterar').style.display = 'none';
      $('iaServicoWrap').style.display = '';
      iaPlano = null; iaExecLedger = null; iaCartaTexto = ''; iaCartaNome = '';
      iaSubformConfig = { modo: 'ignorar', mapeamentos: {} };
      iaSubformCatalogo = [];
      iaSubformRender();
      iaDocTexto = ''; iaDocNome = '';
      $('iaDesc').value = '';
      $('iaCartaBusca').value = '';
      $('iaCartaLista').style.display = 'none';
      $('iaCartaSel').textContent = '';
      $('iaDocArquivo').value = '';
      $('iaDocSel').textContent = '';
      refFormReset('ia');
      iaBaseConfigCarregar();
      $('iaStatus1').textContent = '';
      iaVoltarPasso1();
      $('iaFluxoModal').classList.add('on');
      iaAutosaveOferecer(null);
    }

    // converte um campo do ACTO para o formato do plano da IA
    function iaCampoActoParaPlano(c) {
      return {
        nome: c.nome || '', legenda: c.legenda || c.nome || '', descricao: c.descricao || '',
        tipoCampo: c.codCampo, largura: campoLargura(c),
        ...(iaEhSubform(c) ? { subformTipo: c.subformTipo || '', codFormularioSub: c.codFormularioSub || 0 } : {}),
        ...aiResumoOpcoes(c),
        obrigatorio: String(c.mandatory) === '1' || Number(c.mandatoryActo) > 0,
        mascara: (c.codCampo === 2 && c.mask && c.mask !== '0') ? c.mask : '',
        editavel: Number(c.habilitado) !== 0
      };
    }

    // Abre o editor de fluxo por IA com o FLUXO ATUAL carregado como rascunho.
    // Lê etapas, formulários+campos e ações do fluxo aberto e monta o plano; ao
    // aplicar o usuário escolhe "Alterar este fluxo" ou "Criar fluxo novo".
    async function abrirIaEditarFluxo() {
      if (iaRetomadaObrigatoria()) return;
      iaSoltarEditor(true);
      limparErroAbertura();
      const fluxoId = selFluxo?.codFluxo || selFluxo?.codigo;
      if (!fluxoId || !etapas.length) { alert('Abra um fluxo primeiro.'); return; }
      iaModoExterno = false;   // este botão é o da IA configurada no hub
      copPlano.implantando = null;
      copResetFluxo();
      if (!aiConfig.configurada) {
        alert('A IA não está configurada. Peça ao administrador para configurar o Assistente de IA no Painel Administrativo (admin).');
        return;
      }
      if (await iaAutosaveOferecer({ codFluxo: fluxoId })) return;
      try {
        showOv('Lendo o fluxo para edição...');
        iaBaseConfigCarregar();
        await iaCarregarBase();   // para o ajuste por IA respeitar o padrão
        const up = s => String(s || '').trim().toUpperCase();
        const etapasNomes = (await etapasDoFluxo(fluxoId)).map(e => up(e.nome));
        const etapasUnicas = [];
        etapasNomes.forEach(n => { if (n && !etapasUnicas.includes(n)) etapasUnicas.push(n); });

        const plano = { nome: up(selFluxo?.nome) || 'FLUXO', descricao: selFluxo?.descricao || '', etapas: etapasUnicas, formularios: [], acoes: [] };
        const origem = { codFluxo: fluxoId, etapas: [] };
        // Mesma leitura do seletor de formulários (renderEtapas): um vínculo
        // etapa→formulário por vez. Antes havia um `vistos[codFormulario]` que
        // pulava o MESMO formulário usado em duas etapas — a segunda etapa
        // perdia o formulário real e o saneamento a preenchia com um stub
        // vazio. O cache abaixo evita reler o formulário sem descartar o vínculo.
        const cacheForm = {};
        const semEtapa = [];      // formulários do fluxo sem etapa vinculada
        const duplicados = [];    // 2º formulário de uma etapa que já tem um
        for (const e of etapas) {
          if (!(e.codFormulario > 0)) continue;
          const et = up(e.nomeEtapa);
          showOv('Lendo formulário ' + e.codFormulario + '...');
          if (!cacheForm[e.codFormulario]) cacheForm[e.codFormulario] = await lerFormularioOrigem(e.codFormulario, e.nome, { preservarIds: true, somenteInternas: true });
          const f = cacheForm[e.codFormulario];
          if (f.dominiosFalhas?.length) throw new Error('Não foi possível carregar as opções: ' + f.dominiosFalhas.join('; '));
          // o rascunho é "um formulário por etapa": sem etapa não há onde pendurar
          if (!et) { semEtapa.push(e.nome || ('#' + e.codFormulario)); continue; }
          if (plano.formularios.some(x => x.etapa === et)) { duplicados.push((e.nome || ('#' + e.codFormulario)) + ' (etapa ' + et + ')'); continue; }
          // etapa que só o fluxograma conhece entra na lista, senão o
          // saneamento descartaria este formulário
          if (!plano.etapas.includes(et)) plano.etapas.push(et);
          const formulario = {
            etapa: et, nome: up(f.nome), descricao: f.descricao || '',
            campos: (f.campos || []).map(iaCampoActoParaPlano)
          };
          plano.formularios.push(formulario);
          iaEditor.formularios.set(formulario, {
            campos: iaClonarCamposEditor(f.campos || []), baseIds: new Set(), pulados: [],
            selecionado: null, selecao: [], clipboard: null
          });
          origem.etapas.push({
            nome: et, codEtapa: e.codEtapa || 0, codFormulario: e.codFormulario,
            campos: (f.campos || []).map(c => ({ nome: c.nome || '', codFormularioCampo: c.codFormularioCampo }))
          });
        }

        // ações → formato do plano
        try {
          const col = await coletarAcoesOrigem(fluxoId);
          (col.acoes || []).forEach(g => {
            plano.acoes.push({
              etapa: up(g.etapaNome), acao: up(g.acao.nome),
              destinos: (g.destinos || []).map(up),
              condicoes: (g.regras || []).map(r => ({ etapaCampo: up(r.etapaOrigemNome), campo: up(r.campoNome), valor: r.valor == null ? '' : String(r.valor) }))
            });
          });
        } catch (_) { /* segue sem ações */ }

        iaPlano = iaSanitizarPlano(plano);
        iaExecLedger = null;
        iaOrigem = origem;
        iaModoEdicao = true;
        iaEditor.clipboard = null;
        $('iaModalTitle').textContent = '✨ Editar fluxo com IA — ' + (selFluxo?.nome || plano.nome);

        // abre direto no passo 2 (rascunho), com os dois botões de aplicar
        $('iaFluxoModal').classList.add('on');
        $('iaPasso1').style.display = 'none';
        $('iaPasso2').style.display = '';
        $('iaBtnAlterar').style.display = '';
        $('iaServicoWrap').style.display = '';   // ainda permite "criar novo"
        catModoServico('ia', 'existente');
        iaEditKey = null;
        iaEtapasFechadas = null;   // plano novo: 1ª etapa aberta, demais recolhidas
        iaRenderRascunho();
        // o que o seletor de formulários mostra e o rascunho não comporta sai
        // explicitado — sumir em silêncio é o que fazia parecer que a tela
        // "não reconhece" os formulários do fluxo
        let fora = '';
        if (semEtapa.length) fora += ' ' + semEtapa.length + ' formulário(s) sem etapa vinculada ficaram de fora (' + semEtapa.join(', ') + ').';
        if (duplicados.length) fora += ' ' + duplicados.length + ' formulário(s) ignorado(s) porque a etapa já tem um — o rascunho usa um formulário por etapa (' + duplicados.join(', ') + ').';
        $('iaStatus2').textContent = 'Fluxo carregado: ' + plano.etapas.length + ' etapa(s) e ' +
          plano.formularios.length + ' formulário(s).' + fora +
          ' Edite aqui ou peça ajustes à IA; depois escolha alterar este fluxo ou criar um novo.';
        try { iaServicosLivres = await carregarServicosLivres(); iaRenderServicosLivres(''); }
        catch (_) { $('iaServico').innerHTML = '<option value="">(serviços indisponíveis)</option>'; }
        hideOv();
      } catch (e) {
        hideOv();
        mostrarErroAbertura('Erro ao carregar o fluxo: ' + e.message, abrirIaEditarFluxo);
      }
    }

    // Modo "Alterar este fluxo": atualiza os formulários das etapas que já
    // existem (Formulario/Atualizar — campos casados por nome mantêm o ID, os
    // ausentes o ACTO exclui, os novos são criados). Reestruturações maiores
    // (criar/remover etapa, ações) ficam para o modo "Criar fluxo novo".
    // O plano é da IA: tudo o que esta gravação mandar ao ACTO sai marcado
    // (cerca contra exclusão de formulário/fluxo — ver IA_CERCA_ROTAS).
    function iaAlterarFluxo() { return iaComOrigem(iaAlterarFluxoNucleo); }
    // Aplica o plano alterando o fluxo aberto.
    async function iaAlterarFluxoNucleo() {
      if (!iaPlano || !iaOrigem) return;
      try { iaPlano = iaSanitizarPlano(iaPlano); }
      catch (e) { $('iaStatus2').textContent = e.message; return; }
      const nk = s => String(s || '').trim().toUpperCase();
      const origPorEtapa = {};
      iaOrigem.etapas.forEach(e => { origPorEtapa[nk(e.nome)] = e; });

      // O mesmo formulário ACTO pode servir a duas etapas. Cada Atualizar
      // substitui o formulário inteiro, então enviar os dois snapshots criaria
      // os campos herdados em dobro e o segundo desfaria o primeiro. Vale o
      // snapshot da ÚLTIMA etapa, que já recebeu a propagação das anteriores.
      const alteraveis = iaPlano.formularios.filter((f, i, lista) => {
        const cod = origPorEtapa[nk(f.etapa)]?.codFormulario;
        return cod && !lista.slice(i + 1).some(g => origPorEtapa[nk(g.etapa)]?.codFormulario === cod);
      });
      const novas = iaPlano.etapas.filter(et => !origPorEtapa[nk(et)]);
      const removidas = iaOrigem.etapas.filter(e => !iaPlano.etapas.map(nk).includes(nk(e.nome)));
      if (!alteraveis.length) { $('iaStatus2').textContent = 'Nenhum formulário de etapa existente para atualizar.'; return; }
      if (alteraveis.some(f => (iaEditor.formularios.get(f)?.campos || f.campos)
        .some(c => iaEhSubform(c) && !(Number(c.codFormularioSub) > 0)))) {
        $('iaStatus2').textContent = 'Há subformulários novos sem vínculo. Use Criar fluxo novo com a opção de subformulários, ou selecione um código existente no editor antes de alterar este fluxo.';
        return;
      }
      // Só a parte dos campos excluídos: as ações do fluxo lido do ACTO podem
      // apontar para etapas que o rascunho não comporta, e isso não é erro aqui.
      try { iaValidarReferenciasEditor({ formularios: alteraveis, acoes: [] }); }
      catch (e) { $('iaStatus2').textContent = e.message; return; }

      let aviso = '';
      if (novas.length) aviso += '\n• Etapas novas (' + novas.join(', ') + ') não são criadas neste modo — use "Criar fluxo novo".';
      if (removidas.length) aviso += '\n• Etapas removidas no rascunho NÃO são apagadas do fluxo (evita perda acidental).';
      if (!await confirmarAsync('Alterar ' + alteraveis.length + ' formulário(s) do fluxo "' + iaPlano.nome + '"?' +
        '\nOs campos que você removeu do rascunho serão EXCLUÍDOS no ACTO.' + aviso, 'Alterar fluxo')) return;

      if (iaSoltarEditor() === false) return;
      $('iaBtnAlterar').disabled = true;
      iaLogInicio();
      iaLog('Alterando ' + alteraveis.length + ' formulário(s) do fluxo...');
      const ok = [], falhas = [];
      try {
        for (const f of alteraveis) {
          const orig = origPorEtapa[nk(f.etapa)];
          showOv('Atualizando "' + f.nome + '"...');
          iaLog('Atualizando "' + f.nome + '"...');
          try {
            // meta atual do formulário (payload do Atualizar espera o objeto)
            const rm = await fetchRetry(ACTO + '/api/Formulario/PesquisarFormularioCodigo?codFormulario=' + orig.codFormulario);
            const meta = (await rm.json().catch(() => ({})))?.data || {};
            const idPorNome = {};
            orig.campos.forEach(c => { idPorNome[nk(c.nome)] = c.codFormularioCampo; });

            const usados = new Set();
            const revisado = iaEditor.formularios.get(f);
            const campos = (revisado ? iaClonarCamposEditor(revisado.campos) : f.campos).map((item, i) => {
              const campo = revisado ? item : iaCriarCampoLocal(item, usados, i + 1);
              delete campo.subformTipo;
              delete campo._iaSubArquivo;
              const idAntigo = idPorNome[nk(campo.nome)];
              if (idAntigo) campo.codFormularioCampo = idAntigo;   // mantém → altera
              campo.codFormulario = orig.codFormulario;
              if (campo.propriedade && typeof campo.propriedade === 'object') campo.propriedade = JSON.stringify(campo.propriedade);
              if (campo.estilo && typeof campo.estilo === 'object') campo.style = JSON.stringify(campo.estilo);
              if (campo.estiloConteudo && typeof campo.estiloConteudo === 'object') campo.estiloConteudo = JSON.stringify(campo.estiloConteudo);
              return campo;
            });

            const payload = { formulario: { ...meta, nome: f.nome || meta.nome }, campos };
            const r = await fetchRetry(ACTO + '/api/Formulario/Atualizar', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
            });
            const d = await r.json().catch(() => ({}));
            if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
            ok.push(f.nome);
            iaLog('"' + f.nome + '" atualizado.', 'ok');
            await pausa(200);
          } catch (e) { falhas.push(f.nome + ' (' + e.message + ')'); iaLog('"' + f.nome + '": ' + e.message, 'erro'); }
        }
        iaLog('Concluído. ' + ok.length + ' formulário(s) atualizado(s).', 'ok');
        hideOv();
        iaLogFim();
        if (!falhas.length) iaAutosaveLimpar();   // com falha, o rascunho fica para retomar
        fecharIaFluxoModal();
        alert('✓ ' + ok.length + ' formulário(s) atualizado(s).' +
          (falhas.length ? '\n\nFalhas:\n' + falhas.join('\n') : '') +
          (novas.length || removidas.length ? '\n\nObs:' + aviso : ''));
        // recarrega o fluxo aberto
        const idx = allFluxos.findIndex(fx => String(fx.codFluxo || fx.codigo) === String(iaOrigem.codFluxo));
        if (idx >= 0) selectFluxo(idx);
      } catch (e) {
        // painel de acompanhamento está à frente: oferece o fechamento EM TELA
        // (o antigo botão do overlay ficava atrás e deixava o usuário preso)
        hideOv();
        iaLog('Erro: ' + e.message, 'erro');
        iaAcompTitulo('Erro ao alterar');
        iaAcompBusy(false);
        iaAcompAcao([{ texto: 'Fechar', tipo: 's', onClick: () => { iaLogFim(); } }]);
        $('iaStatus2').textContent = 'Erro ao alterar: ' + e.message + ' (veja o acompanhamento)';
      } finally {
        $('iaBtnAlterar').disabled = false;
      }
    }
    // Fecha a criação de fluxo por IA.
    function fecharIaFluxoModal() {
      // Conflito pendente no editor embutido mantém o modal aberto com o erro à vista.
      if (iaSoltarEditor() === false) return;
      $('iaFluxoModal').classList.remove('on');
    }
    // Volta ao primeiro passo da criação por IA.
    function iaVoltarPasso1() {
      if (iaSoltarEditor() === false || iaRetomadaObrigatoria()) return;
      $('iaPasso1').style.display = '';
      $('iaPasso2').style.display = 'none';
    }

    // ── Salvar / carregar o plano do fluxo (arquivo JSON local) ────────────
    // O arquivo leva o plano (etapas, formulários, campos, ações), a descrição
    // digitada e a escolha de formulário padrão. Nada vai ao servidor: é um
    // download do navegador, e a leitura passa pelo MESMO `iaSanitizarPlano`
    // que trata a resposta da IA — o JSON do arquivo não injeta estado do editor.
    const IA_PLANO_ARQ_TIPO = 'siga-plano-fluxo';
    const IA_PLANO_ARQ_VERSAO = 1;
    const IA_PLANO_ARQ_MAX = 4 * 1024 * 1024;
    const IA_PLANO_BASE_MODOS = ['sistema', 'nenhum', 'proprios'];
    const IA_PLANO_SUBFORM_MODOS = ['reutilizar', 'novos', 'ignorar'];

    // Monta o arquivo do plano.
    function iaPlanoExportar(plano, ctx) {
      const base = ctx && ctx.base ? ctx.base : {};
      const cliente = ctx && ctx.cliente ? ctx.cliente : {};
      return {
        tipo: IA_PLANO_ARQ_TIPO,
        versao: IA_PLANO_ARQ_VERSAO,
        geradoEm: new Date().toISOString(),
        ambiente: String((ctx && ctx.ambiente) || ''),
        cliente: { id: cliente.id == null ? null : cliente.id, nome: String(cliente.nome || '') },
        descricao: String((ctx && ctx.descricao) || ''),
        base: {
          modo: IA_PLANO_BASE_MODOS.includes(base.modo) ? base.modo : 'sistema',
          cods: (Array.isArray(base.cods) ? base.cods : []).map(n => parseInt(n, 10)).filter(n => Number.isInteger(n) && n > 0)
        },
        plano: JSON.parse(JSON.stringify(plano))
      };
    }

    // Aceita o envelope gravado por iaPlanoExportar ou um plano cru (o mesmo
    // JSON que a IA devolve). Lança com mensagem pronta para a tela.
    function iaPlanoImportar(obj) {
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('O arquivo não contém um objeto JSON.');
      const envelope = obj.tipo === IA_PLANO_ARQ_TIPO;
      if (envelope && Number(obj.versao) > IA_PLANO_ARQ_VERSAO) {
        throw new Error('Arquivo salvo por uma versão mais nova do Editor (versão ' + obj.versao + '). Atualize a página (F5) e tente de novo.');
      }
      const plano = envelope ? obj.plano : obj;
      if (!plano || typeof plano !== 'object' || Array.isArray(plano)
          || (!Array.isArray(plano.etapas) && !Array.isArray(plano.formularios))) {
        throw new Error('O JSON é válido, mas não é um plano de fluxo (não tem "etapas" nem "formularios").');
      }
      let base = null;
      if (envelope && obj.base && IA_PLANO_BASE_MODOS.includes(obj.base.modo)) {
        const cods = (Array.isArray(obj.base.cods) ? obj.base.cods : [])
          .map(n => parseInt(n, 10)).filter(n => Number.isInteger(n) && n > 0);
        base = { modo: obj.base.modo, cods: [...new Set(cods)].slice(0, IA_BASE_MAX) };
      }
      const sub = plano.subformConfig;
      const subformModo = sub && IA_PLANO_SUBFORM_MODOS.includes(sub.modo) ? sub.modo : null;
      return {
        plano,
        descricao: envelope ? String(obj.descricao || '') : '',
        base,
        subformModo,
        ambiente: envelope ? String(obj.ambiente || '') : '',
        clienteId: envelope && obj.cliente && obj.cliente.id != null ? String(obj.cliente.id) : ''
      };
    }

    // Baixa o plano em JSON.
    function iaSalvarPlano() {
      if (!iaPlano) return;
      iaGuardarEditor();
      const cli = paramClientes[activeClientIdx] || {};
      const dados = iaPlanoExportar(iaPlano, {
        descricao: $('iaDesc').value, base: iaBaseConfig, ambiente: activeEnvKey,
        cliente: { id: cli.id ?? cli.valor ?? null, nome: cli.chave || '' }
      });
      const nome = 'plano-fluxo-' + String(iaPlano.nome || 'fluxo').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 60)
        + '-' + new Date().toISOString().slice(0, 10) + '.json';
      const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      $('iaStatus2').innerHTML = '<span style="color:var(--ok)">Plano salvo em "' + esc(nome)
        + '". Para continuar depois, abra "Criar fluxo com IA" e escolha o arquivo em "Plano salvo", no passo 1.</span>';
    }

    let iaPlanoCarregando = false;
    // Lê um arquivo de plano.
    function iaCarregarPlanoArquivo(input) {
      const file = input.files && input.files[0];
      const el = $('iaPlanoSel');
      if (!file) { el.textContent = ''; return; }
      if (file.size > IA_PLANO_ARQ_MAX) { el.textContent = 'Arquivo grande demais (máx. 4 MB).'; input.value = ''; return; }
      if (iaPlanoCarregando) { el.textContent = 'Aguarde: já há um plano sendo carregado.'; input.value = ''; return; }
      iaPlanoCarregando = true; input.disabled = true;
      const liberar = () => { iaPlanoCarregando = false; input.disabled = false; input.value = ''; };
      const reader = new FileReader();
      reader.onerror = () => { el.innerHTML = '<span style="color:var(--danger)">Não consegui ler o arquivo. Verifique se ele não está aberto em outro programa e escolha-o de novo.</span>'; liberar(); };
      reader.onload = () => { iaAplicarPlanoArquivo(String(reader.result || ''), file.name).finally(liberar); };
      reader.readAsText(file, 'utf-8');
    }

    // Aplica um plano carregado.
    async function iaAplicarPlanoArquivo(texto, nomeArq) {
      const el = $('iaPlanoSel');
      if (iaRetomadaObrigatoria()) return;
      if (iaModoEdicao) {
        el.innerHTML = '<span style="color:var(--danger)">Carregar plano só vale ao criar um fluxo novo. Feche esta janela e abra "Criar fluxo com IA".</span>';
        return;
      }
      let lido;
      try { lido = iaPlanoImportar(JSON.parse(texto)); }
      catch (e) {
        const msg = e instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : e.message;
        el.innerHTML = '<span style="color:var(--danger)">' + esc(msg) + '</span>' + (iaPlano ? ' O rascunho atual foi mantido.' : '');
        return;
      }
      if (iaPlano && !await confirmarAsync('Substituir o rascunho atual pelo plano do arquivo "' + nomeArq
          + '"? As edições não salvas do rascunho atual serão perdidas.', 'Carregar plano')) {
        el.textContent = 'Carregamento cancelado — o rascunho atual foi mantido.';
        return;
      }
      await iaAbrirPlanoLido(lido, nomeArq, null);
    }

    // Aplica um plano já validado (arquivo ou autosave) e abre o passo 2.
    // `opts.modoEdicao`/`opts.origem` restauram a edição de um fluxo existente.
    async function iaAbrirPlanoLido(lido, nomeArq, opts) {
      const el = $('iaPlanoSel');
      const modoEdicao = !!(opts && opts.modoEdicao && opts.origem);
      const cli = paramClientes[activeClientIdx] || {};
      const mesmoDestino = lido.ambiente === String(activeEnvKey || '')
        && lido.clienteId === String(cli.id ?? cli.valor ?? '');
      const avisos = [];
      // Códigos de formulário só valem no ambiente/cliente em que foram escolhidos.
      if (lido.base) {
        if (lido.base.modo !== 'proprios' || mesmoDestino) {
          iaBaseConfig = { modo: lido.base.modo, cods: lido.base.cods, nomes: iaBaseConfig.nomes || {} };
          iaBaseConfigGravar(); iaBaseResetar(); iaBaseRenderConfig();
        } else {
          avisos.push('O arquivo apontava formulário(s) padrão de outro ambiente/cliente (' + lido.base.cods.join(', ')
            + '); mantido o padrão atual (' + iaBaseRotulo() + ').');
        }
      }
      if (lido.subformModo) {
        iaSubformConfig = {
          modo: lido.subformModo,
          mapeamentos: mesmoDestino && lido.plano.subformConfig.mapeamentos && typeof lido.plano.subformConfig.mapeamentos === 'object'
            ? JSON.parse(JSON.stringify(lido.plano.subformConfig.mapeamentos)) : {}
        };
      }
      if (lido.descricao) $('iaDesc').value = lido.descricao;
      $('iaBtnGerar').disabled = true;
      el.innerHTML = '<span style="color:var(--blue)">Lendo o formulário base (' + esc(iaBaseRotulo()) + ') e abrindo o rascunho de "' + esc(nomeArq) + '"...</span>';
      try {
        await iaCarregarBase();
        if (iaBase.erro) avisos.push('Formulário base (' + iaBaseRotulo() + ') não lido (' + iaBase.erro + ') — o rascunho segue sem cabeçalho/rodapé.');
        // Antes do saneamento: o editor embutido decide pelo modo como monta os campos.
        iaModoEdicao = modoEdicao;
        iaOrigem = modoEdicao ? opts.origem : null;
        iaExecLedger = null;
        iaEditor.clipboard = null;
        iaPlano = iaSanitizarPlano(lido.plano);
        iaEtapasFechadas = null;
        iaSubformRender();
        iaRenderRascunho();
        $('iaServico').innerHTML = '<option value="">Carregando serviços livres...</option>';
        $('iaFluxoModal').classList.add('on');
        $('iaPasso1').style.display = 'none';
        $('iaPasso2').style.display = '';
        $('iaBtnAlterar').style.display = modoEdicao ? '' : 'none';
        $('iaServicoWrap').style.display = '';
        if (opts && opts.titulo) $('iaModalTitle').textContent = opts.titulo;
        el.textContent = 'Plano "' + nomeArq + '" carregado.';
        $('iaStatus2').innerHTML = (modoEdicao ? 'Edição retomada de "' : 'Plano carregado de "') + esc(nomeArq) + '" (' + iaPlano.etapas.length + ' etapa(s), '
          + iaPlano.formularios.length + ' formulário(s)). Revise o rascunho abaixo.'
          + avisos.map(a => '<br><span style="color:var(--t2)">Aviso: ' + esc(a) + '</span>').join('');
        try {
          iaServicosLivres = await carregarServicosLivres();
          iaRenderServicosLivres('');
        } catch (e) {
          $('iaServico').innerHTML = '<option value="">Erro: ' + esc(e.message) + '</option>';
        }
      } catch (e) {
        el.innerHTML = '<span style="color:var(--danger)">Erro ao abrir o plano: ' + esc(e.message) + '</span>';
        $('iaStatus2').textContent = 'Erro ao abrir o plano: ' + e.message;
      } finally {
        $('iaBtnGerar').disabled = false;
      }
    }

    // ── Autosave do rascunho (localStorage deste navegador) ────────────────
    // Fechar a aba sem querer era perder o rascunho inteiro. A cada mudança o
    // plano vai para o localStorage, por ambiente+cliente, no MESMO envelope do
    // "Salvar plano" (+ modo/origem da edição). Nada vai ao servidor nem ao
    // ACTO; ao abrir "Criar/Editar fluxo com IA" a tela oferece retomar, e o
    // registro some quando o fluxo é criado/alterado de fato.
    const IA_AUTOSAVE_PREFIXO = 'siga.ia.rascunho.';
    const IA_AUTOSAVE_MAX = 1024 * 1024;        // caracteres: o localStorage guarda UTF-16 (2 bytes cada)
    const IA_AUTOSAVE_DIAS = 30;                 // rascunhos de outros clientes mais velhos que isto saem
    const IA_AUTOSAVE_ATRASO = 1200;
    let iaAutosaveTimer = null;
    let iaAutosaveSuspenso = false;   // durante a própria restauração
    let iaAutosaveIgnorado = '';      // oferta recusada nesta sessão da página

    function iaAutosaveChave() {
      const cli = paramClientes[activeClientIdx] || {};
      return IA_AUTOSAVE_PREFIXO + String(activeEnvKey || '') + ':' + String(cli.id ?? cli.valor ?? '');
    }
    // Mostra o status do salvamento automático.
    function iaAutosaveInfo(txt) { const el = $('iaAutosaveInfo'); if (el) el.textContent = txt || ''; }

    // Criação em curso no ACTO: o livro-razão manda, e um rascunho restaurado
    // por cima dele recriaria o que já existe.
    function iaAutosaveBloqueado() {
      return !!(iaExecLedger && (iaExecLedger.executando || iaExecLedger.codFluxo != null || iaExecLedger.fluxoIncerto));
    }

    // Agenda o salvamento do rascunho.
    function iaAutosaveAgendar() {
      if (!iaPlano || iaAutosaveSuspenso) return;
      clearTimeout(iaAutosaveTimer);
      iaAutosaveTimer = setTimeout(() => iaAutosaveGravar(false), IA_AUTOSAVE_ATRASO);
    }

    // `imediato` = descarga síncrona (beforeunload/aba oculta): aí vale guardar
    // também o campo ainda em edição no editor embutido.
    function iaAutosaveGravar(imediato) {
      clearTimeout(iaAutosaveTimer); iaAutosaveTimer = null;
      if (!iaPlano || iaAutosaveSuspenso || iaAutosaveBloqueado()) return;
      try {
        if (imediato) {
          try { iaGuardarEditor(); } catch (_) { /* guarda o último estado propagado */ }
          clearTimeout(iaAutosaveTimer); iaAutosaveTimer = null;   // o guardar reagenda; esta gravação já cobre
        }
        const cli = paramClientes[activeClientIdx] || {};
        const dados = iaPlanoExportar(iaPlano, {
          ambiente: activeEnvKey, descricao: $('iaDesc').value, base: iaBaseConfig,
          cliente: { id: cli.id ?? cli.valor ?? null, nome: cli.chave || '' }
        });
        dados.autosave = {
          salvoEm: new Date().toISOString(),
          modoEdicao: !!(iaModoEdicao && iaOrigem),
          origem: iaModoEdicao && iaOrigem ? JSON.parse(JSON.stringify(iaOrigem)) : null,
          titulo: $('iaModalTitle').textContent,
          nomeFluxo: String(iaPlano.nome || '')
        };
        const txt = JSON.stringify(dados);
        if (txt.length > IA_AUTOSAVE_MAX) { iaAutosaveInfo('Rascunho grande demais para guardar automaticamente — use "Salvar plano".'); return; }
        const chave = iaAutosaveChave();
        iaAutosavePodar(chave);
        localStorage.setItem(chave, txt);
        iaAutosaveInfo('Rascunho guardado neste navegador às '
          + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '.');
      } catch (e) {
        iaAutosaveInfo('Não consegui guardar o rascunho automaticamente (' + e.message + ') — use "Salvar plano".');
      }
    }

    // Lê o rascunho salvo.
    function iaAutosaveLer() {
      try {
        const txt = localStorage.getItem(iaAutosaveChave());
        if (!txt) return null;
        const o = JSON.parse(txt);
        return o && typeof o === 'object' && o.autosave && o.plano ? o : null;
      } catch (_) { return null; }
    }

    // Poda ao gravar: chaves de outros ambientes/clientes com `salvoEm` velho
    // saem, senão rascunhos abandonados consomem a cota da origem inteira.
    function iaAutosavePodar(chaveAtual) {
      try {
        const limite = Date.now() - IA_AUTOSAVE_DIAS * 86400000;
        const velhas = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || !k.startsWith(IA_AUTOSAVE_PREFIXO) || k === chaveAtual) continue;
          let quando = NaN;
          try { quando = Date.parse((JSON.parse(localStorage.getItem(k)) || {}).autosave?.salvoEm); } catch (_) { /* lixo: sai */ }
          if (isNaN(quando) || quando < limite) velhas.push(k);
        }
        velhas.forEach(k => localStorage.removeItem(k));
      } catch (_) { /* modo privado */ }
    }

    // Apaga o rascunho salvo.
    function iaAutosaveLimpar() {
      clearTimeout(iaAutosaveTimer); iaAutosaveTimer = null;
      try { localStorage.removeItem(iaAutosaveChave()); } catch (_) { /* modo privado */ }
      iaAutosaveInfo('');
    }

    // Oferece retomar o rascunho guardado. Sem `filtro`: só rascunhos de
    // criação; com `filtro.codFluxo`: só a edição daquele fluxo. Recusar deixa
    // o registro como está (até outro plano o substituir) e não pergunta de
    // novo nesta sessão da página.
    async function iaAutosaveOferecer(filtro) {
      const auto = iaAutosaveLer();
      if (!auto) return false;
      const a = auto.autosave;
      const origem = a.origem && typeof a.origem === 'object' && Array.isArray(a.origem.etapas) ? a.origem : null;
      const modoEdicao = !!(a.modoEdicao && origem);
      if (filtro && filtro.codFluxo != null) {
        if (!modoEdicao || String(origem.codFluxo) !== String(filtro.codFluxo)) return false;
      } else if (modoEdicao) return false;
      const marca = iaAutosaveChave() + '|' + String(a.salvoEm || '');
      if (iaAutosaveIgnorado === marca) return false;
      const quando = new Date(a.salvoEm);
      const ok = await confirmarAsync('Há um rascunho guardado automaticamente neste navegador'
        + (isNaN(quando) ? '' : ' em ' + quando.toLocaleString('pt-BR'))
        + (a.nomeFluxo ? ' ("' + a.nomeFluxo + '")' : '')
        + ', que não chegou a ser aplicado no ACTO. "Continuar" retoma de onde parou; "Cancelar" segue sem ele'
        + ' (o rascunho fica guardado até você gerar ou carregar outro plano).', 'Retomar rascunho');
      if (!ok) { iaAutosaveIgnorado = marca; return false; }
      let lido;
      try { lido = iaPlanoImportar(auto); }
      catch (e) {
        iaAutosaveLimpar();
        $('iaStatus1').textContent = 'O rascunho guardado estava inválido e foi descartado: ' + e.message;
        return false;
      }
      iaAutosaveSuspenso = true;
      try {
        iaBaseConfigCarregar();
        await iaAbrirPlanoLido(lido, 'rascunho guardado automaticamente', { modoEdicao, origem, titulo: a.titulo });
      } finally { iaAutosaveSuspenso = false; }
      if (iaPlano) iaAutosaveAgendar();
      return true;
    }

    // Edições que não passam por iaRenderRascunho (nome/descrição do fluxo,
    // selects do passo 2) e a descarga ao sair da página.
    document.addEventListener('DOMContentLoaded', () => {
      const modal = $('iaFluxoModal');
      if (modal) modal.addEventListener('change', () => iaAutosaveAgendar());
      window.addEventListener('beforeunload', () => { if (iaAutosaveTimer || iaEditor.ativo) iaAutosaveGravar(true); });
      document.addEventListener('visibilitychange', () => { if (document.hidden && (iaAutosaveTimer || iaEditor.ativo)) iaAutosaveGravar(true); });
    });

