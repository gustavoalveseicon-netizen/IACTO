// Implantação IA · invisibilidades-diferencas
// Cópia de invisibilidades e comparação entre formulários.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── COPIAR INVISIBILIDADES ENTRE DOIS FORMULÁRIOS ────────────────────────
    // Mesmo padrão do copiar integrações: origem e destino escolhidos, regras
    // remapeadas pelo NOME dos campos. O valorDeAcao é reencontrado pela
    // descrição da opção no campo do destino (remapearValorDeAcao — os IDs de
    // opção de fonte interna mudam entre formulários). Regra idêntica que já
    // existe no destino não é recriada.
    let cvOrig = null, cvDest = null;
    let cvRegras = [];             // regras da origem ({origNome, destNome, valorDeAcao, descAcao})
    let cvCamposDest = [];         // campos do destino (para remapear por nome)
    let cvChavesDest = new Set();  // regras já existentes no destino (dedup)
    // "Clonar invisibilidades" (barra do editor): o destino é o formulário
    // aberto, só a origem é pesquisada e a lista mostra só as que faltam nele.
    let cvDestFixo = false;
    let cvCarga = 0;               // descarta carga antiga se a origem trocar no meio

    // Equiparação de nomes: sem acento, espaços colapsados, caixa alta
    const cvNk = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ').trim().toUpperCase();

    const cvChaveRegra = rg => {
      // -1 é o sentinela "Sem Valor"; para os demais a descrição é a identidade
      const valor = String(rg.valorDeAcao) === '-1' ? '-1' : cvNk(rg.descAcao) || String(rg.valorDeAcao);
      return cvNk(rg.origNome) + '|' + cvNk(rg.destNome) + '|' + valor;
    };

    // Cruza cada regra da origem com o destino:
    //   'existe'   → já há regra equivalente no destino (ou repetida na origem)
    //   'semCampo' → campo de origem ou de destino sem nome equivalente no destino
    //   'nova'     → pode ser copiada
    function cvClassificar(regras, idPorNome, chavesDest) {
      const vistas = new Set();
      return regras.map((rg, i) => {
        const chave = cvChaveRegra(rg);
        const faltando = [rg.origNome, rg.destNome].filter(n => !idPorNome[cvNk(n)]);
        const estado = chavesDest.has(chave) || vistas.has(chave) ? 'existe' : (faltando.length ? 'semCampo' : 'nova');
        vistas.add(chave);
        return { i, rg, estado, faltando };
      });
    }

    // Abre o clone de invisibilidades.
    async function abrirClonarInvModal() {
      const cod = intCodForm();
      if (!cod) { showToast('applyToast', 'Salve o formulário no ACTO antes de clonar invisibilidades.'); return; }
      await abrirCopiaInvModal({ codFormulario: cod, nome: formRaw?.nome || ('#' + cod) });
    }

    // Abre a cópia de invisibilidades entre formulários.
    async function abrirCopiaInvModal(destFixo) {
      $('copiaInvModal').classList.add('on');
      cvCarga++;
      cvDestFixo = !!(destFixo && destFixo.codFormulario);
      cvOrig = null;
      cvDest = cvDestFixo ? destFixo : null;
      cvRegras = []; cvCamposDest = []; cvChavesDest = new Set();
      $('cvTitulo').textContent = cvDestFixo
        ? 'Clonar invisibilidades para "' + cvDest.nome + '"'
        : 'Copiar Invisibilidades entre Formulários';
      $('cvIntro').style.display = cvDestFixo ? 'none' : '';
      $('cvIntroFixo').style.display = cvDestFixo ? '' : 'none';
      $('cvColDest').style.display = cvDestFixo ? 'none' : '';
      $('cvGrade').style.gridTemplateColumns = cvDestFixo ? '1fr' : '1fr 1fr';
      $('cvRotOrig').textContent = cvDestFixo ? '1. Clonar de qual formulário?' : '1. Formulário de origem';
      $('cvRotRegras').textContent = cvDestFixo ? '2. Invisibilidades que não existem neste formulário' : '3. Regras a copiar';
      $('cvMarcarTodos').checked = true;
      $('cvRegrasWrap').style.display = 'none';
      $('cvStatus').textContent = '';
      $('cvRelatorio').innerHTML = '';
      $('cvResumo').textContent = '';
      $('cvBuscaOrig').value = ''; $('cvBuscaDest').value = '';
      $('cvSelOrig').textContent = '';
      $('cvSelDest').textContent = cvDestFixo ? 'Destino: ' + cvDest.nome + ' (cód. ' + cvDest.codFormulario + ')' : '';
      try {
        if (!icFormsCache) {
          const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarFormulario?dataCriacaoFim=&dataCriacaoIni=&nome=');
          if (!r.ok) throw new Error('PesquisarFormulario HTTP ' + r.status);
          icFormsCache = extrairArray(await r.json())
            .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
        }
        cvRenderForms('orig'); cvRenderForms('dest');
      } catch (e) {
        const err = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
        $('cvListaOrig').innerHTML = err; $('cvListaDest').innerHTML = err;
      }
    }

    // Fecha a cópia de invisibilidades.
    function fecharCopiaInvModal() { $('copiaInvModal').classList.remove('on'); }

    // Lista formulários de um lado.
    function cvRenderForms(lado) {
      const orig = lado === 'orig';
      const q = norm($(orig ? 'cvBuscaOrig' : 'cvBuscaDest').value);
      const sel = orig ? cvOrig : cvDest;
      const outro = orig ? cvDest : cvOrig;   // não deixa escolher o mesmo dos dois lados
      const base = (icFormsCache || []).filter(f => !outro || f.codFormulario !== outro.codFormulario);
      const lista = (q ? base.filter(f => norm(f.nome).includes(q) || String(f.codFormulario).includes(q)) : base).slice(0, 120);
      $(orig ? 'cvListaOrig' : 'cvListaDest').innerHTML = lista.length
        ? lista.map(f => {
          const on = sel && sel.codFormulario === f.codFormulario;
          return `
          <div style="padding:7px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer;${on ? 'background:var(--blue);color:#fff' : ''}"
            onclick="cvSelecionar('${lado}',${f.codFormulario})"
            onmouseover="if(!${on})this.style.background='var(--bg)'" onmouseout="if(!${on})this.style.background=''">
            <div style="font-weight:600">${esc(f.nome)}</div>
            <div style="font-size:11px;${on ? 'color:#e8e8e8' : 'color:var(--t3)'}">cód. ${f.codFormulario}</div>
          </div>`;
        }).join('')
        : '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum formulário encontrado.</div>';
    }

    // Escolhe origem ou destino.
    async function cvSelecionar(lado, codFormulario) {
      const f = (icFormsCache || []).find(x => x.codFormulario === codFormulario);
      if (!f) return;
      if (lado === 'orig') { cvOrig = f; $('cvSelOrig').textContent = 'Origem: ' + f.nome + ' (cód. ' + f.codFormulario + ')'; }
      else { cvDest = f; $('cvSelDest').textContent = 'Destino: ' + f.nome + ' (cód. ' + f.codFormulario + ')'; }
      $('cvRelatorio').innerHTML = '';
      cvRenderForms('orig'); cvRenderForms('dest');
      if (cvOrig && cvDest) await cvCarregar();
    }

    // Lê as regras da origem (com nome dos campos), os campos do destino e as
    // regras que o destino já possui (para não duplicar).
    async function cvCarregar() {
      const carga = ++cvCarga;
      $('cvRegrasWrap').style.display = '';
      $('cvStatus').textContent = '';
      $('cvResumo').textContent = '';
      $('cvRegras').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t2)">Carregando regras e campos...</div>';
      const lerCampos = async cod => {
        const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + cod);
        return r.ok ? extrairArray(await r.json()) : [];
      };
      try {
        // origem e destino são independentes: lidos em paralelo
        const [camposOrigem, regrasOrigem, camposDest, regrasDest] = await Promise.all([
          lerCampos(cvOrig.codFormulario),
          jsonArr(ACTO + '/api/Regra/ObterRegrasFormulario?codFormulario=' + cvOrig.codFormulario),
          lerCampos(cvDest.codFormulario),
          jsonArr(ACTO + '/api/Regra/ObterRegrasFormulario?codFormulario=' + cvDest.codFormulario)
        ]);
        if (carga !== cvCarga) return;   // outra origem foi escolhida no meio da leitura
        const nomePorId = {};
        camposOrigem.forEach(c => { nomePorId[String(c.codFormularioCampo)] = c.nome || ''; });
        const regras = regrasOrigem
          .filter(rg => rg.codRegra === 1)
          .map(rg => ({
            origNome: rg.formularioCampoRegraOrig || nomePorId[String(rg.codFormularioCampo)] || '',
            destNome: rg.formularioCampoRegraDest || nomePorId[String(rg.codFormularioCampoDest)] || '',
            valorDeAcao: rg.valorDeAcao,
            descAcao: rg.descAcao || ''
          }))
          .filter(rg => rg.origNome && rg.destNome);

        const nomeDestPorId = {};
        camposDest.forEach(c => { nomeDestPorId[String(c.codFormularioCampo)] = c.nome || ''; });
        const chavesDest = new Set(
          regrasDest
            .filter(rg => rg.codRegra === 1)
            .map(rg => cvChaveRegra({
              origNome: rg.formularioCampoRegraOrig || nomeDestPorId[String(rg.codFormularioCampo)] || '',
              destNome: rg.formularioCampoRegraDest || nomeDestPorId[String(rg.codFormularioCampoDest)] || '',
              valorDeAcao: rg.valorDeAcao, descAcao: rg.descAcao || ''
            })));

        cvRegras = regras; cvCamposDest = camposDest; cvChavesDest = chavesDest;
        cvRenderRegras();
      } catch (e) {
        if (carga !== cvCarga) return;
        $('cvRegras').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Não foi possível ler as regras (' + esc(e.message) + '). Escolha a origem de novo para tentar outra vez.</div>';
      }
    }

    const cvIdPorNome = () => {
      const m = {};
      cvCamposDest.forEach(c => { m[cvNk(c.nome)] = c.codFormularioCampo; });
      return m;
    };

    // Lista regras de invisibilidade.
    function cvRenderRegras() {
      if (!cvRegras.length) {
        $('cvResumo').textContent = '';
        $('cvRegras').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t2)">O formulário de origem não tem regras de invisibilidade.</div>';
        return;
      }
      const itens = cvClassificar(cvRegras, cvIdPorNome(), cvChavesDest);
      const conta = e => itens.filter(x => x.estado === e).length;
      const nNova = conta('nova'), nExiste = conta('existe'), nSem = conta('semCampo');
      $('cvResumo').textContent = itens.length + ' regra(s) na origem · ' + nNova + ' a copiar · ' +
        nExiste + ' já existe(m) ' + (cvDestFixo ? 'neste formulário' : 'no destino') +
        (nSem ? ' · ' + nSem + ' sem campo correspondente' : '');
      // no "Clonar invisibilidades" as que já existem nem aparecem
      const visiveis = cvDestFixo ? itens.filter(x => x.estado !== 'existe') : itens;
      if (!visiveis.length) {
        $('cvRegras').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t2)">Todas as invisibilidades da origem já existem neste formulário.</div>';
        return;
      }
      $('cvRegras').innerHTML = visiveis.map(({ i, rg, estado, faltando }) => {
        const bloqueada = estado !== 'nova';
        const aviso = estado === 'existe'
          ? '<div style="color:var(--warn,#b26b00);font-size:11px">Já existe no destino — não será copiada.</div>'
          : (estado === 'semCampo'
            ? `<div style="color:var(--danger);font-size:11px">Campo(s) sem correspondência ${cvDestFixo ? 'neste formulário' : 'no destino'}: ${esc(faltando.join(', '))}</div>`
            : '');
        const valor = String(rg.valorDeAcao) === '-1' ? '-- Sem Valor --' : (rg.descAcao || rg.valorDeAcao);
        return `
        <label style="display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:${bloqueada ? 'not-allowed' : 'pointer'};opacity:${bloqueada ? '.55' : '1'}">
          <input type="checkbox" class="cv-chk" data-i="${i}" ${bloqueada ? 'disabled' : 'checked'} style="accent-color:var(--blue);margin-top:2px">
          <div style="flex:1;min-width:0">
            <div><strong>${esc(rg.origNome)}</strong> = ${esc(String(valor))} &nbsp;→&nbsp; oculta <strong>${esc(rg.destNome)}</strong></div>
            ${aviso}
          </div>
        </label>`;
      }).join('');
      $('cvMarcarTodos').checked = true;
    }

    // Marca todas as regras.
    function cvToggleTodos() {
      const on = $('cvMarcarTodos').checked;
      document.querySelectorAll('#cvRegras .cv-chk').forEach(c => { if (!c.disabled) c.checked = on; });
    }

    // Copia as regras marcadas.
    async function cvExecutar() {
      if (!cvOrig || !cvDest) {
        $('cvStatus').textContent = cvDestFixo ? 'Selecione o formulário de origem.' : 'Selecione o formulário de origem e o de destino.';
        return;
      }
      const sel = [...document.querySelectorAll('#cvRegras .cv-chk')]
        .filter(c => c.checked && !c.disabled)
        .map(c => cvRegras[parseInt(c.dataset.i, 10)]);
      if (!sel.length) {
        $('cvStatus').textContent = 'Selecione ao menos uma regra que ainda não exista ' + (cvDestFixo ? 'neste formulário.' : 'no destino.');
        return;
      }

      const idPorNome = cvIdPorNome();
      const res = { falhas: [] };
      $('cvBtnExec').disabled = true;
      try {
        showOv('Copiando invisibilidades...');
        // Limpa o cache de opções: o remapeio lê as opções do campo DESTINO,
        // e o cache pode ter sobrado de outro formulário aberto na sessão.
        Object.keys(opcoesCache).forEach(k => delete opcoesCache[k]);
        const payload = [];
        for (const rg of sel) {
          const o = idPorNome[cvNk(rg.origNome)];
          const d = idPorNome[cvNk(rg.destNome)];
          if (!o || !d) { res.falhas.push('regra ' + rg.origNome + '→' + rg.destNome + ' (campo não encontrado)'); continue; }
          const valor = await remapearValorDeAcao(o, rg, res);
          payload.push({
            codFormularioCampo: o,
            codFormularioCampoDest: d,
            codRegra: '1',
            selecionado: true,
            sequencia: 0,
            valorDeAcao: valor,
            descAcao: rg.descAcao
          });
        }
        let criadas = 0;
        if (payload.length) {
          const r = await fetchRetry(ACTO + '/api/Regra/Incluir', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const d = await r.json().catch(() => ({}));
          if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
          criadas = payload.length;
        }
        hideOv();
        sel.forEach(rg => cvChavesDest.add(cvChaveRegra(rg)));
        cvRenderRegras();
        $('cvStatus').textContent = criadas + ' regra(s) de invisibilidade criada(s) em "' + cvDest.nome + '".';
        $('cvRelatorio').innerHTML = res.falhas.length
          ? `<div class="prop-divider"></div>
             <span class="prop-label" style="display:block;margin-bottom:6px">Avisos (${res.falhas.length})</span>
             <div style="border:1px solid var(--bd);border-radius:var(--r);max-height:160px;overflow-y:auto;padding:8px 10px;font-size:11px;color:var(--danger)">
               ${res.falhas.map(f => '<div>' + esc(f) + '</div>').join('')}
             </div>`
          : '<div style="font-size:11px;color:var(--ok,#1a7f37);margin-top:6px">Todas as regras foram remapeadas sem avisos.</div>';
      } catch (e) {
        hideOv();
        $('cvStatus').textContent = 'Erro ao copiar: ' + e.message;
      } finally {
        $('cvBtnExec').disabled = false;
      }
    }

    // ── DIFERENÇA ENTRE FORMULÁRIOS ──────────────────────────────────────────
    // Compara os campos de dois formulários (por NOME, igual ao padrão dos
    // outros dois "copiar entre formulários" acima) e permite criar, em um
    // lado, os campos que só existem no outro. Usa PesquisarCampos?configMode
    // (a mesma fonte do openForm) em vez de PesquisarCamposComValor, porque
    // aqui os campos marcados são efetivamente GRAVADOS de novo — precisam da
    // definição completa (mandatory/habilitado/propriedade/mask etc.), não só
    // nome+valor. Reaproveita PRESERVAR_ZERO_CLONE e iaCorrespondenciasCampos/
    // iaCorrespHtml/iaMapaMarcado já existentes.
    let dfA = null, dfB = null;
    let dfCamposA = [], dfCamposB = [];   // definição completa dos campos (configMode)
    let dfMetaA = null, dfMetaB = null;   // PesquisarFormularioCodigo — usado no Atualizar
    let dfSoA = [], dfSoB = [];           // campos só em A / só em B (definição completa)
    let dfMarcA = new Set(), dfMarcB = new Set();   // nomes marcados para criar no OUTRO lado
    let dfIaSugA = [], dfIaSugB = [];

    // Abre a comparação entre formulários.
    async function abrirDfModal() {
      $('dfModal').classList.add('on');
      dfA = dfB = null;
      dfCamposA = dfCamposB = []; dfMetaA = dfMetaB = null;
      dfSoA = dfSoB = []; dfMarcA = new Set(); dfMarcB = new Set();
      dfIaSugA = dfIaSugB = [];
      $('dfDiffWrap').style.display = 'none';
      $('dfStatus').textContent = '';
      $('dfRelatorio').innerHTML = '';
      $('dfBuscaA').value = ''; $('dfBuscaB').value = '';
      $('dfSelA').textContent = ''; $('dfSelB').textContent = '';
      try {
        if (!icFormsCache) {
          const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarFormulario?dataCriacaoFim=&dataCriacaoIni=&nome=');
          if (!r.ok) throw new Error('PesquisarFormulario HTTP ' + r.status);
          icFormsCache = extrairArray(await r.json())
            .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
        }
        dfRenderForms('a'); dfRenderForms('b');
      } catch (e) {
        const err = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
        $('dfListaA').innerHTML = err; $('dfListaB').innerHTML = err;
      }
    }

    // Fecha a comparação.
    function fecharDfModal() { $('dfModal').classList.remove('on'); }

    // Lista formulários de um lado.
    function dfRenderForms(lado) {
      const isA = lado === 'a';
      const q = norm($(isA ? 'dfBuscaA' : 'dfBuscaB').value);
      const sel = isA ? dfA : dfB;
      const outro = isA ? dfB : dfA;
      const base = (icFormsCache || []).filter(f => !outro || f.codFormulario !== outro.codFormulario);
      const lista = (q ? base.filter(f => norm(f.nome).includes(q) || String(f.codFormulario).includes(q)) : base).slice(0, 120);
      $(isA ? 'dfListaA' : 'dfListaB').innerHTML = lista.length
        ? lista.map(f => {
          const on = sel && sel.codFormulario === f.codFormulario;
          return `
          <div style="padding:7px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer;${on ? 'background:var(--blue);color:#fff' : ''}"
            onclick="dfSelecionar('${lado}',${f.codFormulario})"
            onmouseover="if(!${on})this.style.background='var(--bg)'" onmouseout="if(!${on})this.style.background=''">
            <div style="font-weight:600">${esc(f.nome)}</div>
            <div style="font-size:11px;${on ? 'color:#e8e8e8' : 'color:var(--t3)'}">cód. ${f.codFormulario}</div>
          </div>`;
        }).join('')
        : '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum formulário encontrado.</div>';
    }

    // Escolhe um formulário para comparar.
    async function dfSelecionar(lado, codFormulario) {
      const f = (icFormsCache || []).find(x => x.codFormulario === codFormulario);
      if (!f) return;
      if (lado === 'a') { dfA = f; $('dfSelA').textContent = 'A: ' + f.nome + ' (cód. ' + f.codFormulario + ')'; }
      else { dfB = f; $('dfSelB').textContent = 'B: ' + f.nome + ' (cód. ' + f.codFormulario + ')'; }
      $('dfRelatorio').innerHTML = '';
      dfRenderForms('a'); dfRenderForms('b');
      if (dfA && dfB) await dfCarregar();
    }

    // Campos completos de um formulário.
    async function dfCamposCompletos(codFormulario) {
      const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCampos?codFormulario=' + codFormulario + '&configMode=true');
      if (!r.ok) throw new Error('PesquisarCampos HTTP ' + r.status);
      const d = await r.json();
      const raw = d.data || d || [];
      let lista;
      if (Array.isArray(raw)) lista = raw;
      else if (raw.camposformulario) lista = raw.camposformulario;
      else {
        const k = Object.keys(raw).find(k => Array.isArray(raw[k]) && raw[k][0]?.codFormularioCampo !== undefined);
        lista = k ? raw[k] : [];
      }
      // propriedade/estilo chegam como string JSON — mesma normalização do openForm
      lista.forEach(c => {
        if (typeof c.propriedade === 'string' && c.propriedade.trim()) {
          try { c.propriedade = JSON.parse(c.propriedade); } catch (_) { /* mantém string */ }
        }
        if (typeof c.estilo === 'string' && c.estilo.trim().startsWith('{')) {
          try { c.estilo = JSON.parse(c.estilo); } catch (_) { /* mantém string */ }
        }
        if (!c.estilo && typeof c.style === 'string' && c.style.trim().startsWith('{')) {
          try { c.estilo = JSON.parse(c.style); } catch (_) { /* ignora */ }
        }
      });
      return lista;
    }

    // Compara os dois formulários.
    async function dfCarregar() {
      $('dfDiffWrap').style.display = '';
      $('dfNomeA2').textContent = dfA.nome; $('dfNomeB2').textContent = dfB.nome;
      $('dfResumo').textContent = 'Carregando campos dos dois formulários...';
      ['dfSoA', 'dfSoB'].forEach(id => $(id).innerHTML = '');
      dfIaEsconder('a'); dfIaEsconder('b');
      try {
        const [ma, mb, ca, cb] = await Promise.all([
          fetchRetry(ACTO + '/api/Formulario/PesquisarFormularioCodigo?codFormulario=' + dfA.codFormulario).then(r => r.json()).then(d => d.data || d || {}),
          fetchRetry(ACTO + '/api/Formulario/PesquisarFormularioCodigo?codFormulario=' + dfB.codFormulario).then(r => r.json()).then(d => d.data || d || {}),
          dfCamposCompletos(dfA.codFormulario),
          dfCamposCompletos(dfB.codFormulario)
        ]);
        dfMetaA = ma; dfMetaB = mb;
        dfCamposA = ca; dfCamposB = cb;

        const nk = s => String(s || '').trim().toUpperCase();
        const nomesA = new Set(dfCamposA.map(c => nk(c.nome)));
        const nomesB = new Set(dfCamposB.map(c => nk(c.nome)));
        dfSoA = dfCamposA.filter(c => !nomesB.has(nk(c.nome)));
        dfSoB = dfCamposB.filter(c => !nomesA.has(nk(c.nome)));
        dfMarcA = new Set(); dfMarcB = new Set();

        const iguais = dfCamposA.length - dfSoA.length;
        $('dfResumo').textContent = iguais + ' campo(s) com o mesmo nome nos dois. ' +
          dfSoA.length + ' só em "' + dfA.nome + '". ' + dfSoB.length + ' só em "' + dfB.nome + '".';
        dfRenderSo('a'); dfRenderSo('b');
      } catch (e) {
        $('dfResumo').innerHTML = '<span style="color:var(--danger)">Erro ao comparar: ' + esc(e.message) + '</span>';
      }
    }

    // Lista campos existentes só em um lado.
    function dfRenderSo(lado) {
      const isA = lado === 'a';
      const lista = isA ? dfSoA : dfSoB;
      const marc = isA ? dfMarcA : dfMarcB;
      const el = $(isA ? 'dfSoA' : 'dfSoB');
      if (!lista.length) {
        el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum campo exclusivo deste lado.</div>';
        return;
      }
      el.innerHTML = lista.map((c, i) => `
        <label style="display:flex;align-items:flex-start;gap:8px;padding:7px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer">
          <input type="checkbox" class="df-chk-${lado}" data-i="${i}" ${marc.has(c.nome) ? 'checked' : ''}
            onchange="dfMarcarToggle('${lado}',${i},this.checked)" style="accent-color:var(--blue);margin-top:2px">
          <div style="flex:1;min-width:0">
            <div><strong>${esc(c.nome)}</strong> <span style="color:var(--t3)">(${esc(tipoLabel(c.codCampo))})</span></div>
            ${c.legenda ? `<div style="color:var(--t3);font-size:11px">${esc(c.legenda)}</div>` : ''}
          </div>
        </label>`).join('');
    }

    // Marca um campo para copiar.
    function dfMarcarToggle(lado, i, checked) {
      const isA = lado === 'a';
      const c = (isA ? dfSoA : dfSoB)[i];
      if (!c) return;
      const marc = isA ? dfMarcA : dfMarcB;
      if (checked) marc.add(c.nome); else marc.delete(c.nome);
    }

    // Esconde sugestões da IA.
    function dfIaEsconder(lado) {
      $('dfIaListaA'.replace('A', lado === 'a' ? 'A' : 'B')).style.display = 'none';
      $('dfIaAcoes' + lado.toUpperCase()).style.display = 'none';
    }

    // A IA recebe os campos sem par de um lado e o dicionário do OUTRO lado —
    // reaproveita o mesmo núcleo usado em "Copiar Integrações"/"Copiar
    // invisibilidades" (iaCorrespondenciasCampos/iaCorrespHtml/iaMapaMarcado).
    async function dfSugerirIA(lado) {
      if (!aiConfig.configurada) {
        $('dfStatus').textContent = 'Configure a chave de IA no Painel Administrativo do ACTO AI antes de usar as sugestões.';
        return;
      }
      const isA = lado === 'a';
      const faltantes = (isA ? dfSoA : dfSoB).map(c => ({ campo: c.nome }));
      if (!faltantes.length) { $('dfStatus').textContent = 'Não há campo exclusivo deste lado para a IA resolver.'; return; }
      const camposOrigem = isA ? dfSoA : dfSoB;
      const camposDest = isA ? dfCamposB : dfCamposA;
      const nomeDestino = isA ? dfB.nome : dfA.nome;
      const btn = $(isA ? 'dfIaBtnA' : 'dfIaBtnB');
      btn.disabled = true;
      const txtOriginal = btn.textContent;
      btn.textContent = 'Consultando a IA…';
      try {
        const r = await iaCorrespondenciasCampos(faltantes, camposOrigem, camposDest, nomeDestino);
        if (isA) dfIaSugA = r.sugestoes; else dfIaSugB = r.sugestoes;
        const elLista = $(isA ? 'dfIaListaA' : 'dfIaListaB');
        const elAcoes = $(isA ? 'dfIaAcoesA' : 'dfIaAcoesB');
        if (!r.sugestoes.length) {
          elLista.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">A IA não encontrou correspondência.'
            + (r.descartadas.length ? '<br>Descartadas: ' + esc(r.descartadas.join('; ')) : '') + '</div>';
          elLista.style.display = ''; elAcoes.style.display = 'none';
          return;
        }
        elLista.innerHTML = iaCorrespHtml(r.sugestoes, r.descartadas, camposDest, 'df-ia-' + lado);
        elLista.style.display = ''; elAcoes.style.display = 'flex';
        $('dfStatus').innerHTML = r.sugestoes.length + ' correspondência(s) sugerida(s) para os campos só em "' +
          (isA ? dfA.nome : dfB.nome) + '". Confira e clique em "Usar correspondências marcadas" para não criar de novo o que já existe com outro nome.' + iaCustoHtml();
      } catch (e) {
        $('dfStatus').textContent = 'Erro na sugestão: ' + e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = txtOriginal;
      }
    }

    // Campo que a IA (ou o usuário) confirma que já tem equivalente no outro
    // lado sai da lista de "só existe aqui" — ele não precisa ser criado.
    function dfIaAplicar(lado) {
      const isA = lado === 'a';
      const sugestoes = isA ? dfIaSugA : dfIaSugB;
      const mapa = iaMapaMarcado('dfIaLista' + lado.toUpperCase(), 'df-ia-' + lado, sugestoes);
      const nk = s => String(s || '').trim().toUpperCase();
      const nomesConfirmados = new Set(Object.keys(mapa));
      if (!nomesConfirmados.size) { $('dfStatus').textContent = 'Marque ao menos uma correspondência para usar.'; return; }
      if (isA) {
        dfSoA = dfSoA.filter(c => !nomesConfirmados.has(nk(c.nome)));
        dfMarcA.forEach(n => { if (nomesConfirmados.has(nk(n))) dfMarcA.delete(n); });
      } else {
        dfSoB = dfSoB.filter(c => !nomesConfirmados.has(nk(c.nome)));
        dfMarcB.forEach(n => { if (nomesConfirmados.has(nk(n))) dfMarcB.delete(n); });
      }
      dfIaEsconder(lado);
      dfRenderSo(lado);
      $('dfStatus').textContent = nomesConfirmados.size + ' campo(s) considerado(s) já existente(s) sob outro nome — removido(s) da lista de criação.';
    }

    // Transforma um campo de origem (definição completa, configMode) num campo
    // NOVO a ser incluído no formulário destino — mesma lógica de
    // montarPayloadInserir (novo id newCtrl…, propriedade/estilo em string,
    // falsy omitido exceto PRESERVAR_ZERO_CLONE, ver lição "clone-falsy-apaga-zero").
    function dfMontarCampoNovo(c, codFormularioDest) {
      const copy = { ...c };
      delete copy._children;
      delete copy.codFormularioCampoFilho;
      copy.codFormulario = codFormularioDest;
      copy.codFormularioCampo = 'newCtrl' + (c.codCampo || 0) + Date.now() + Math.floor(Math.random() * 1000);
      copy.codFormularioCampoPai = 0;   // criação simples: sem herdar hierarquia da origem
      let prop = copy.propriedade;
      if (prop && typeof prop === 'object') prop = JSON.stringify(prop);
      if (prop === '{}' || prop === '[]' || !prop) prop = null;
      copy.propriedade = prop;
      if (copy.estilo && typeof copy.estilo === 'object') copy.style = JSON.stringify(copy.estilo);
      if (copy.estiloConteudo && typeof copy.estiloConteudo === 'object') copy.estiloConteudo = JSON.stringify(copy.estiloConteudo);
      Object.keys(copy).forEach(k => { if (!copy[k] && !PRESERVAR_ZERO_CLONE.has(k)) delete copy[k]; });
      return copy;
    }

    // Copia os campos marcados.
    async function dfExecutar() {
      if (!dfA || !dfB) { $('dfStatus').textContent = 'Selecione os dois formulários.'; return; }
      const criarEmB = dfSoA.filter(c => dfMarcA.has(c.nome));   // marcados na lista "só em A" → criar em B
      const criarEmA = dfSoB.filter(c => dfMarcB.has(c.nome));   // marcados na lista "só em B" → criar em A
      if (!criarEmB.length && !criarEmA.length) { $('dfStatus').textContent = 'Marque ao menos um campo para criar.'; return; }

      $('dfBtnExec').disabled = true;
      const falhas = [];
      let criados = 0;
      showOv('Criando campos...');
      try {
        if (criarEmB.length) {
          try {
            const novos = criarEmB.map(c => dfMontarCampoNovo(c, dfB.codFormulario));
            const payload = {
              formulario: dfMetaB,
              campos: [...dfCamposB, ...novos].map(c => {
                const copy = { ...c };
                delete copy._children;
                let prop = copy.propriedade;
                if (prop && typeof prop === 'object') prop = JSON.stringify(prop);
                if (prop === '{}' || prop === '[]' || !prop) prop = null;
                copy.propriedade = prop;
                if (copy.estilo && typeof copy.estilo === 'object') copy.style = JSON.stringify(copy.estilo);
                if (copy.estiloConteudo && typeof copy.estiloConteudo === 'object') copy.estiloConteudo = JSON.stringify(copy.estiloConteudo);
                return copy;
              })
            };
            const r = await fetchRetry(ACTO + '/api/Formulario/Atualizar', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
            });
            const d = await r.json().catch(() => ({}));
            if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
            criados += novos.length;
          } catch (e) { falhas.push('Criar em "' + dfB.nome + '": ' + e.message); }
        }
        if (criarEmA.length) {
          try {
            const novos = criarEmA.map(c => dfMontarCampoNovo(c, dfA.codFormulario));
            const payload = {
              formulario: dfMetaA,
              campos: [...dfCamposA, ...novos].map(c => {
                const copy = { ...c };
                delete copy._children;
                let prop = copy.propriedade;
                if (prop && typeof prop === 'object') prop = JSON.stringify(prop);
                if (prop === '{}' || prop === '[]' || !prop) prop = null;
                copy.propriedade = prop;
                if (copy.estilo && typeof copy.estilo === 'object') copy.style = JSON.stringify(copy.estilo);
                if (copy.estiloConteudo && typeof copy.estiloConteudo === 'object') copy.estiloConteudo = JSON.stringify(copy.estiloConteudo);
                return copy;
              })
            };
            const r = await fetchRetry(ACTO + '/api/Formulario/Atualizar', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
            });
            const d = await r.json().catch(() => ({}));
            if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
            criados += novos.length;
          } catch (e) { falhas.push('Criar em "' + dfA.nome + '": ' + e.message); }
        }
        hideOv();
        $('dfStatus').textContent = criados + ' campo(s) criado(s).' + (falhas.length ? ' Houve falha(s) — veja abaixo.' : '');
        $('dfRelatorio').innerHTML = falhas.length
          ? `<div style="border:1px solid var(--bd);border-radius:var(--r);padding:8px 10px;font-size:11px;color:var(--danger)">${falhas.map(f => '<div>' + esc(f) + '</div>').join('')}</div>`
          : '<div style="font-size:11px;color:var(--ok,#1a7f37)">Concluído sem avisos.</div>';
        // recarrega a comparação (os campos criados saem das listas "só em")
        if (criados) await dfCarregar();
        if (formRaw && (dfA.codFormulario === formRaw.codFormulario || dfB.codFormulario === formRaw.codFormulario)) {
          showToast('applyToast', 'Formulário aberto foi alterado por fora — reabra-o para ver os campos novos.');
        }
      } finally {
        hideOv();
        $('dfBtnExec').disabled = false;
      }
    }

