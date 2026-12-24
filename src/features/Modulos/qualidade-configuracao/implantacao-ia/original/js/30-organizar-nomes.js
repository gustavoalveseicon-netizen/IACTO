// Implantação IA · organizar-nomes
// Botão "Nomes dos formulários": renomeia os formulários do fluxo aberto para
// FOR_<ETAPA>_<fluxo sem "FLX_">, com prévia editável.

    let nfItens = [], nfUsados = new Set();

    // Um item por formulário, com as etapas que o usam e o nome pela regra (livre no cliente).
    function nfMontarItens(nomeFluxo, existentes) {
      const porCod = new Map();
      for (const e of etapas.filter(e => e.codFormulario > 0)) {
        const cod = Number(e.codFormulario);
        if (porCod.has(cod)) continue;
        const nomes = (fluxoEtapasTodas || []).filter(x => Number(x.codFormulario) === cod).map(x => x.nome);
        porCod.set(cod, { cod, atual: e.nome || '', etapas: nomes.length ? nomes : [e.nomeEtapa].filter(Boolean) });
      }
      const itens = [...porCod.values()];
      const chave = n => String(n).trim().toUpperCase();
      // os nomes atuais destes formulários vão ficar livres para a regra
      const usados = new Set(existentes);
      itens.forEach(i => usados.delete(chave(i.atual)));
      for (const i of itens) i.regra = i.etapas.length ? copNomeFormularioEtapa(nomeFluxo, i.etapas[0]) : '';
      // quem já está certo reserva o próprio nome primeiro
      for (const i of itens.filter(x => !x.regra || chave(x.regra) === chave(x.atual))) {
        usados.add(chave(i.atual));
        i.novo = i.atual;
      }
      for (const i of itens.filter(x => x.novo === undefined)) i.novo = iaNomeLivre(i.regra, usados);
      return itens;
    }

    async function abrirNomesFormModal() {
      if (!selFluxo || !etapas.length) { alert('Abra um fluxo com formulários primeiro.'); return; }
      nfItens = [];
      $('nfLista').innerHTML = '';
      $('btnRenomearForms').disabled = true;
      $('nfStatus').textContent = 'Lendo os formulários do cliente...';
      $('nomesFormModal').classList.add('on');
      try {
        nfUsados = await nomesFormulariosExistentes();
        nfItens = nfMontarItens(selFluxo.nome || '', nfUsados);
        nfDesenhar();
      } catch (e) {
        $('nfStatus').textContent = 'Erro ao ler os formulários: ' + e.message;
      }
    }
    function fecharNomesFormModal() { $('nomesFormModal').classList.remove('on'); }

    function nfDesenhar() {
      $('nfLista').innerHTML = nfItens.map((i, n) => {
        const muda = i.novo !== i.atual;
        const onde = i.etapas.length ? i.etapas.join(', ') : 'sem etapa';
        return `<div class="nf-item">
          <input type="checkbox" id="nfSel${n}" ${muda ? 'checked' : ''} onchange="nfContar()" aria-label="Renomear ${esc(i.atual)}">
          <div>
            <div class="nf-det">${esc(onde)} · hoje: ${esc(i.atual)}${muda ? '' : ' · já está no padrão'}</div>
            <input class="prop-input" type="text" id="nfNome${n}" maxlength="200" value="${esc(i.novo)}"
              oninput="document.getElementById('nfSel${n}').checked=true; nfContar()" aria-label="Novo nome de ${esc(i.atual)}">
            <div class="nf-res" id="nfRes${n}"></div>
          </div>
        </div>`;
      }).join('');
      nfContar();
    }

    // Itens marcados cujo nome realmente muda.
    function nfEscolhidos() {
      return nfItens.map((i, n) => ({ i, n, nome: $('nfNome' + n).value.trim() }))
        .filter(x => $('nfSel' + x.n).checked && x.nome && x.nome !== x.i.atual);
    }

    function nfContar() {
      const total = nfEscolhidos().length;
      $('btnRenomearForms').disabled = !total;
      $('btnRenomearForms').textContent = total ? 'Renomear ' + total + ' formulário(s)' : 'Renomear';
      $('nfStatus').textContent = total ? '' : 'Nenhum nome para mudar.';
    }

    // Nomes repetidos entre os escolhidos ou já usados por outro formulário do cliente.
    function nfRepetidos(escolhidos) {
      const chave = n => String(n).trim().toUpperCase();
      const liberados = new Set(escolhidos.map(x => chave(x.i.atual)));
      const vistos = new Set();
      return escolhidos.filter(x => {
        const nome = chave(x.nome);
        const repetido = vistos.has(nome) || (nfUsados.has(nome) && !liberados.has(nome));
        vistos.add(nome);
        return repetido;
      }).map(x => x.nome);
    }

    // Mesmo caminho do "Salvar Formulário", mudando só o nome; depois confere no ACTO.
    async function nfRenomear(codFormulario, nome) {
      const ler = async () => (await cnJson('/api/Formulario/PesquisarFormularioCodigo?codFormulario=' + codFormulario)).data;
      const formulario = await ler();
      if (!formulario?.codFormulario) throw new Error('o ACTO não devolveu o formulário');
      const lista = await lerCamposEditor(codFormulario);
      await cnPost('/api/Formulario/Atualizar', montarPayloadFormulario({ ...formulario, nome }, lista));
      const gravado = await ler();
      if (gravado?.nome !== nome) throw new Error('o ACTO respondeu, mas o nome continua "' + (gravado?.nome || '?') + '"');
    }

    async function nfExecutar() {
      const escolhidos = nfEscolhidos();
      if (!escolhidos.length) return;
      const repetidos = nfRepetidos(escolhidos);
      if (repetidos.length) { $('nfStatus').textContent = 'Nome já usado: ' + repetidos.join(', ') + '. Ajuste antes de renomear.'; return; }
      $('btnRenomearForms').disabled = true;
      let ok = 0;
      for (const [k, { i, n, nome }] of escolhidos.entries()) {
        showOv('Renomeando ' + (k + 1) + '/' + escolhidos.length + ': ' + nome);
        try {
          await nfRenomear(i.cod, nome);
          ok++;
          nfUsados.delete(i.atual.trim().toUpperCase());
          nfUsados.add(nome.toUpperCase());
          etapas.filter(e => Number(e.codFormulario) === i.cod).forEach(e => { e.nome = nome; });
          (fluxoEtapasTodas || []).filter(e => Number(e.codFormulario) === i.cod).forEach(e => { e.nomeFormulario = nome; });
          if (Number(formRaw?.codFormulario) === i.cod) formRaw.nome = nome;
          i.atual = i.novo = nome;
          $('nfRes' + n).innerHTML = '<span class="nf-ok">✓ renomeado</span>';
          $('nfSel' + n).checked = false;
        } catch (e) {
          $('nfRes' + n).innerHTML = '<span class="nf-erro">✕ ' + esc(e.message) + '</span>';
        }
      }
      hideOv();
      renderEtapas();
      nfContar();
      $('nfStatus').textContent = ok + '/' + escolhidos.length + ' formulário(s) renomeado(s).';
    }
