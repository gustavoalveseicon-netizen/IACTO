// Implantação IA · relatorio-clone
// Relatório final do clone de fluxo entre clientes/ambientes: o que não foi clonado, por quê
// e como resolver, mais a comparação do JSON da origem com o do destino.

    // chaves que mudam naturalmente de um cliente/ambiente para outro (IDs, datas, usuários)
    const RC_IGNORAR = /^(id|guid|ok|seq|selected|checked|selecionadoDesc|campoNovoIA|_children|subformTipo|nomeFormulario|codIntegracao|seqEtapa|seqFluxo|data\w*(Cadastro|Criacao|Atualizacao|Alteracao|Inclusao)|usuario\w*|cod(FormularioCampo|Formulario|Etapa|Fluxo|Catalogo|ConfigAlerta|Grupo|Fonte|DomProcesso|EntidadeNegocio|EntNeg|Cliente|Sla|SLA|Mapeamento|Condicao|Anexo|Estrutura|Servico|Usuario)\w*)$/;

    const rcNk = s => String(s ?? '').trim().toUpperCase();
    const rcVazio = v => v === undefined || v === null || v === '' || (typeof v === 'object' && !Object.keys(v).length);
    const rcNovo = () => ({ resumo: [], falhas: [], diferencas: [], avisos: [], erro: '' });

    // Orientação de correção a partir do motivo.
    function rcOrientacao(motivo) {
      const m = String(motivo || '');
      if (/SLA/.test(m)) return 'Cadastre o SLA na etapa do fluxo novo e crie o item no ACTO.';
      if (/anexo/i.test(m)) return 'Inclua o arquivo manualmente no ACTO.';
      if (/ambíguo/i.test(m)) return 'Há mais de um item com o mesmo nome no destino: escolha o correto manualmente.';
      if (/ATENÇÃO/.test(m)) return 'Corrija no ACTO antes de usar o fluxo.';
      if (/não (foi )?encontrad|sem correspondente|não existe|não mapead/i.test(m)) return 'O item citado não existe no destino com o mesmo nome: crie ou renomeie no destino e copie manualmente.';
      if (/HTTP \d+|recusad|result|timeout|conex/i.test(m)) return 'O ACTO de destino recusou ou não respondeu: confira a mensagem e tente novamente ou configure manualmente.';
      return 'Confira no ACTO de destino e configure manualmente.';
    }

    // Registra um item não clonado.
    function rcFalha(rel, area, item, motivo, acao) {
      rel.falhas.push({ area, item: String(item || '?'), motivo: String(motivo || 'motivo não informado'), acao: acao || rcOrientacao(motivo) });
    }
    // Registra falhas no formato "item: motivo" ou "item (motivo)" usado pelos executores.
    function rcFalhas(rel, area, lista) {
      for (const texto of lista || []) {
        const t = String(texto);
        const dp = t.indexOf(': '), par = t.indexOf(' (');
        const m = par >= 0 && t.endsWith(')') && (dp < 0 || par < dp) ? [t.slice(0, par), t.slice(par + 2, -1)]
          : dp >= 0 ? [t.slice(0, dp), t.slice(dp + 2)] : [t, t];
        rcFalha(rel, area, m[0], m[1]);
      }
    }
    const rcJaRelatado = (rel, area, nome) => rel.falhas.some(f => f.area === area && rcNk(f.item + ' ' + f.motivo).includes(rcNk(nome)));

    // Normaliza valores para comparar: JSON em texto vira objeto e "ID123" vira "ID«NOME»".
    function rcNormalizar(v, nomes) {
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v !== 'string') return v;
      const t = v.trim();
      if (/^[[{]/.test(t)) {
        try { return JSON.parse(t); } catch (_) { /* texto com tags */ }
      }
      if (/^-?\d{1,15}(\.\d+)?$/.test(t)) return Number(t);
      return t.replace(/(ID|-)(\d+)/g, (m, prefixo, id) => (nomes?.[id] ? prefixo + '«' + nomes[id] + '»' : m));
    }

    // Diferenças entre dois registros JSON, ignorando IDs.
    function rcDiff(a, b, nomes, caminho = '', chave = '', saida = []) {
      a = rcNormalizar(a, nomes.origem);
      b = rcNormalizar(b, nomes.destino);
      if (rcVazio(a) && rcVazio(b)) return saida;
      // 0 e vazio são equivalentes, menos onde o 0 tem significado (habilitado etc.)
      if (!PRESERVAR_ZERO_CLONE.has(chave) && ((a === 0 && rcVazio(b)) || (b === 0 && rcVazio(a)))) return saida;
      const objeto = v => v && typeof v === 'object' && !Array.isArray(v);
      if (objeto(a) && objeto(b)) {
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
          if (RC_IGNORAR.test(k)) continue;
          const c = caminho ? caminho + '.' + k : k;
          if (k in a && k in b) { rcDiff(a[k], b[k], nomes, c, k, saida); continue; }
          const valor = rcNormalizar(k in a ? a[k] : b[k], k in a ? nomes.origem : nomes.destino);
          if (rcVazio(valor) || (valor === 0 && !PRESERVAR_ZERO_CLONE.has(k))) continue;
          saida.push(k in a ? { caminho: c, tipo: 'so-origem', origem: rcTextoValor(valor), destino: '' }
            : { caminho: c, tipo: 'so-destino', origem: '', destino: rcTextoValor(valor) });
        }
        return saida;
      }
      if (Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length) saida.push({ caminho, tipo: 'valor', origem: rcTextoLista(a), destino: rcTextoLista(b) });
        else a.forEach((x, i) => rcDiff(x, b[i], nomes, caminho + '[' + (i + 1) + ']', chave, saida));
        return saida;
      }
      const texto = v => (v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''));
      if (texto(a) !== texto(b)) saida.push({ caminho, tipo: 'valor', origem: rcTextoValor(a), destino: rcTextoValor(b) });
      return saida;
    }

    // Valor curto para o relatório.
    function rcTextoValor(v) {
      if (rcVazio(v)) return 'vazio';
      const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
      return t.length > 90 ? t.slice(0, 90) + '…' : t;
    }
    function rcTextoLista(lista) {
      const rotulos = lista.map(x => x?.descricao || x?.nome || (typeof x === 'object' ? '' : String(x))).filter(Boolean);
      return lista.length + ' item(ns)' + (rotulos.length ? ' [' + rcTextoValor(rotulos.join(', ')) + ']' : '');
    }

    function rcRegistrar(rel, onde, item, diffs) {
      diffs.forEach(d => rel.diferencas.push({ onde, item, ...d }));
    }

    // Etapas (com a configuração completa e os SLAs) e dados gerais do fluxo no ambiente ativo.
    async function rcLerEtapas(codFluxo, rel) {
      const { etapas: _etapas, servicos: _servicos, campoCopia: _copia, nome: _nome, ...fluxo } =
        (await cnJson('/api/Fluxo/Pesquisar?codFluxo=' + codFluxo)).data || {};
      const etapas = [];
      for (const e of (await etapasDoFluxo(codFluxo)).filter(x => x.codEtapa > 0)) {
        const det = await cnJson('/api/Etapa/Carregar?codEtapa=' + e.codEtapa + '&codFluxo=' + codFluxo + '&sequencia=' + (e.sequencia || 1));
        let slas = [];
        try { slas = (await cnSlas(e.codEtapa, codFluxo)).map(s => s.nome).filter(Boolean); }
        catch (err) { rcFalha(rel, 'Não conferido', 'SLA da etapa ' + e.nome, 'não foi possível ler: ' + err.message); }
        etapas.push({ nome: e.nome, codEtapa: e.codEtapa, det: det.data || det, slas });
      }
      return { fluxo, etapas };
    }

    // Executa uma leitura/conferência sem deixar o clone falhar por causa dela.
    async function rcTentar(rel, item, fn) {
      pgChecarCancelamento();
      try { await fn(); }
      catch (e) {
        if (e.pgParada) throw e;
        rcFalha(rel, 'Não conferido', item, e.message || 'falha na leitura', 'Confira este ponto manualmente no ACTO.');
      }
    }

    // Lê na ORIGEM o que a comparação precisa além do que o clone já coletou.
    async function rcLerOrigem(codFluxo, formularios, opts, rel) {
      const origem = { codFluxo, formularios, fluxo: {}, etapas: [], copias: [], outrasRegras: [] };
      await rcTentar(rel, 'etapas e configuração geral da origem', async () => Object.assign(origem, await rcLerEtapas(codFluxo, rel)));
      if (opts.copias) {
        await rcTentar(rel, 'cópias de campo da origem', async () => {
          origem.copias = await jsonArr(ACTO + '/api/Fluxo/ObterCopiaCampo?codFluxo=' + codFluxo);
        });
      }
      if (opts.invis) {
        for (const [cod, form] of formularios) {
          await rcTentar(rel, 'regras do formulário "' + form.nome + '"', async () => {
            const regras = await jsonArr(ACTO + '/api/Regra/ObterRegrasFormulario?codFormulario=' + cod);
            regras.filter(r => r.codRegra !== 1).forEach(regra => origem.outrasRegras.push({ form: form.nome, regra }));
          });
        }
      }
      return origem;
    }

    // Compara os campos de um formulário, casados por nome e tipo.
    function rcCompararCampos(rel, nomeForm, camposO, camposD, nomes, removidos = []) {
      const onde = 'Formulário "' + nomeForm + '"';
      const chave = c => rcNk(c.nome || c.legenda) + '|' + c.codCampo;
      const livres = new Map();
      camposD.forEach(c => livres.set(chave(c), [...(livres.get(chave(c)) || []), c]));
      for (const c of camposO) {
        const rotulo = c.nome || c.legenda || 'campo tipo ' + c.codCampo;
        const par = livres.get(chave(c))?.shift();
        if (!par) {
          const outro = camposD.find(d => rcNk(d.nome || d.legenda) === rcNk(c.nome || c.legenda));
          rcFalha(rel, onde, rotulo, removidos.some(r => rcNk(r) === rcNk(rotulo))
            ? 'campo de Entidade de Negócio removido pela opção escolhida na clonagem'
            : outro ? 'no destino o campo ficou com outro tipo (origem ' + tipoLabel(c.codCampo) + ', destino ' + tipoLabel(outro.codCampo) + ')'
              : 'o campo foi enviado, mas o ACTO de destino não o gravou');
          continue;
        }
        const a = { ...c, campoPai: nomes.origem[c.codFormularioCampoPai] || '' };
        const b = { ...par, campoPai: nomes.destino[par.codFormularioCampoPai] || '' };
        // domínio vira lista fixa no outro ambiente (já informado nos ajustes)
        if (Number(c.codDomProcesso) > 0) for (const k of ['opcoes', 'externo', 'origemFonte']) { delete a[k]; delete b[k]; }
        rcRegistrar(rel, onde, rotulo, rcDiff(a, b, nomes));
      }
    }

    // Invisibilidades e integrações do formulário.
    function rcCompararExtras(rel, nomeForm, extrasO, extrasD, nomes, opts) {
      const onde = 'Formulário "' + nomeForm + '"';
      if (opts.invis) {
        const chave = r => [r.origNome, r.destNome, r.descAcao || r.valorDeAcao].map(rcNk).join('|');
        const novas = new Set((extrasD?.regras || []).map(chave));
        for (const r of extrasO?.regras || []) {
          const nome = r.origNome + '→' + r.destNome;
          if (!novas.has(chave(r)) && !rcJaRelatado(rel, 'Invisibilidades e integrações', nome)) {
            rcFalha(rel, onde, 'invisibilidade ' + nome, 'a regra (' + (r.descAcao || r.valorDeAcao) + ') não está no formulário novo');
          }
        }
      }
      if (!opts.integ) return;
      const livres = [...(extrasD?.integracoes || [])];
      for (const integ of extrasO?.integracoes || []) {
        const i = livres.findIndex(x => rcNk(x.nome) === rcNk(integ.nome));
        if (i < 0) {
          if (!rcJaRelatado(rel, 'Invisibilidades e integrações', integ.nome)) rcFalha(rel, onde, 'integração ' + integ.nome, 'não está no formulário novo');
          continue;
        }
        const [par] = livres.splice(i, 1);
        const porParametro = lista => new Map(lista.map(p => [rcNk(p.parametroHttp) + '|' + (p.entrada ? 'E' : 'S'), p]));
        const novos = porParametro(par.parametros || []);
        for (const [k, p] of porParametro(integ.parametros || [])) {
          const nome = integ.nome + ' [' + (p.parametroHttp || '?') + ']';
          const n = novos.get(k);
          if (!n) {
            if (!rcJaRelatado(rel, 'Invisibilidades e integrações', integ.nome)) rcFalha(rel, onde, 'parâmetro ' + nome, 'não está na integração do destino');
            continue;
          }
          const limpar = x => { const { campoDestino: _d, codFormularioSubOrigem: _s, ...r } = x; return r; };
          rcRegistrar(rel, onde, 'integração ' + nome, rcDiff(limpar(p), limpar(n), nomes));
        }
      }
    }

    // Configuração das etapas, SLAs e dados gerais do fluxo.
    function rcCompararEtapas(rel, origem, destino, nomes) {
      const novas = new Map(destino.etapas.map(e => [rcNk(e.nome), e]));
      for (const e of origem.etapas) {
        const nova = novas.get(rcNk(e.nome));
        if (!nova) { rcFalha(rel, 'Etapas', e.nome, 'a etapa não existe no fluxo novo'); continue; }
        rcRegistrar(rel, 'Etapas', e.nome, rcDiff(e.det, nova.det, nomes));
        const faltam = e.slas.filter(s => !nova.slas.some(x => rcNk(x) === rcNk(s)));
        if (faltam.length) rcFalha(rel, 'SLA', e.nome, 'a clonagem não cria SLA: ' + faltam.join(', '), 'Cadastre o SLA na etapa do fluxo novo.');
      }
      rcRegistrar(rel, 'Fluxo', 'configuração geral', rcDiff(origem.fluxo, destino.fluxo, nomes));
    }

    // Ações das etapas, destinos e condições.
    function rcCompararAcoes(rel, acoesO, acoesD, nomes) {
      const chave = a => rcNk(a.etapaNome) + '|' + a.acao.codAcao + '|' + rcNk(a.acao.nome);
      const livres = new Map();
      acoesD.forEach(a => livres.set(chave(a), [...(livres.get(chave(a)) || []), a]));
      const condicao = r => [r.campoNome, r.valor, r.condicao, r.etapaOrigemNome].map(rcNk).join('|');
      for (const a of acoesO) {
        const rotulo = a.etapaNome + ' › ' + a.acao.nome;
        const par = livres.get(chave(a))?.shift();
        if (!par) {
          if (!rcJaRelatado(rel, 'Ações', a.acao.nome)) rcFalha(rel, 'Ações', rotulo, 'a ação não está no fluxo novo');
          continue;
        }
        const semDestino = a.destinos.filter(d => !par.destinos.some(x => rcNk(x) === rcNk(d)));
        if (semDestino.length) rcFalha(rel, 'Ações', rotulo, 'destino(s) não gravado(s): ' + semDestino.join(', '));
        const novas = new Set(par.regras.map(condicao));
        for (const r of a.regras) {
          if (!novas.has(condicao(r))) rcFalha(rel, 'Ações', rotulo, 'condição no campo ' + (r.campoNome || '?') + ' = ' + r.valor + ' não foi recriada');
        }
        const semRegras = x => { const { regras: _r, nomeEtapaSeguinte: _n, ...d } = x; return d; };
        rcRegistrar(rel, 'Ações', rotulo, rcDiff(semRegras(a.acao), semRegras(par.acao), nomes));
      }
    }

    // o anexo em PDF guarda códigos de etapa: compara pelos nomes
    const rcPrepararAlerta = (d, etapas) => (d.anexo?.etapas
      ? { ...d, anexo: { ...d.anexo, etapas: d.anexo.etapas.map(c => etapas[c] || c) } } : d);

    // Alertas e eventos recriados, casados por nome e etapa.
    async function rcCompararAlertas(rel, coleta, codFluxo, nomes) {
      if (!coleta.alertas.length && !coleta.eventos.length) return;
      const etapasO = Object.fromEntries(coleta.etapas.map(e => [e.codEtapa, e.nome]));
      const etapasD = Object.fromEntries((await etapasDoFluxo(codFluxo)).map(e => [e.codEtapa, e.nome]));
      const lista = await cnListar(codFluxo);
      const condicoes = {};
      for (const [grupo, rotulo, eh] of [['alertas', 'Alertas', cnEhAlerta], ['eventos', 'Eventos', cnTipoEvento]]) {
        const livres = lista.filter(eh);
        for (const item of coleta[grupo]) {
          const etapa = rcNk(etapasO[item.codEtapa]);
          const i = livres.findIndex(a => rcNk(a.nome) === rcNk(item.nome) && (item.doFluxo ? cnDoFluxo(a)
            : !cnDoFluxo(a) && (!a.codEtapa || rcNk(etapasD[a.codEtapa]) === etapa)));
          if (i < 0) {
            if (!rcJaRelatado(rel, rotulo, item.nome)) rcFalha(rel, rotulo, item.nome, 'não está no fluxo novo');
            continue;
          }
          const [novo] = livres.splice(i, 1);
          pgAvancar();
          const dados = (await cnJson('/api/ConfiguracaoAlerta/Pesquisar?codConfigAlerta=' + novo.codConfigAlerta)).data || {};
          rcRegistrar(rel, rotulo, item.nome, rcDiff(rcPrepararAlerta(item.dados, etapasO), rcPrepararAlerta(dados, etapasD), nomes));
          if (!item.condicoes.length) continue;
          const codEtapa = novo.codEtapa || Object.keys(etapasD).find(c => rcNk(etapasD[c]) === etapa);
          condicoes[codEtapa] = condicoes[codEtapa] || await jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterCondicoesAlerta?codEtapa=' + codEtapa);
          const gravadas = condicoes[codEtapa].filter(c => c.codConfigAlerta === novo.codConfigAlerta).length;
          if (gravadas < item.condicoes.length) {
            rcFalha(rel, rotulo, item.nome, 'ATENÇÃO: o destino tem ' + gravadas + ' de ' + item.condicoes.length + ' condição(ões); o item pode disparar sem condição');
          }
        }
      }
    }

    // Cópias de campo, internas e com outros fluxos.
    async function rcCompararCopias(rel, origem, codFluxo) {
      const interna = c => String(c.codFluxoFonte) === String(origem.codFluxo) && String(c.codFluxoDestino) === String(origem.codFluxo);
      const rotulo = c => (c.nomeFonte || '?') + ' → ' + (c.nomeDestino || '?');
      for (const c of origem.copias.filter(c => !interna(c))) {
        rcFalha(rel, 'Cópias de campo', rotulo(c), 'cópia de/para outro fluxo não é clonada', 'Configure a cópia entre os fluxos no destino.');
      }
      const internas = origem.copias.filter(interna);
      if (!internas.length) return;
      const chave = c => [c.etapaFonte, c.nomeFonte, c.etapaDestino, c.nomeDestino].map(rcNk).join('|');
      const novas = new Set((await jsonArr(ACTO + '/api/Fluxo/ObterCopiaCampo?codFluxo=' + codFluxo)).map(chave));
      for (const c of internas) {
        if (!novas.has(chave(c)) && !rcJaRelatado(rel, 'Cópias de campo', c.nomeFonte)) rcFalha(rel, 'Cópias de campo', rotulo(c), 'não está no fluxo novo');
      }
    }

    // Relê o fluxo criado (no DESTINO) e compara tudo com a origem.
    async function rcCompararDestino(rel, origem, destino) {
      const { codFluxo, mapaForms, opts } = destino;
      for (const { form, regra } of origem.outrasRegras) {
        rcFalha(rel, 'Formulário "' + form + '"', (regra.formularioCampoRegraOrig || '?') + '→' + (regra.formularioCampoRegraDest || '?'),
          'regra do tipo ' + regra.codRegra + ' não é invisibilidade; a clonagem não copia esse tipo');
      }
      const lidos = [];
      for (const [cod, form] of origem.formularios) {
        const novo = mapaForms[cod];
        if (!novo) {
          if (!rcJaRelatado(rel, 'Formulários', form.nome)) rcFalha(rel, 'Formulários', form.nome, 'o formulário não foi criado no destino');
          continue;
        }
        await rcTentar(rel, 'formulário "' + form.nome + '" no destino', async () => {
          const lido = await lerFormularioOrigem(novo, form.nome, { extras: { invis: opts.invis, integ: opts.integ, estrito: true } });
          // opções que não carregaram não entram na comparação (seriam falso "diferente")
          const semOpcoes = new Set((lido.dominiosCamposFalhos || []).map(rcNk));
          if (semOpcoes.size) rcFalha(rel, 'Não conferido', 'opções de ' + form.nome, 'o destino não devolveu as opções de: ' + lido.dominiosCamposFalhos.join(', '));
          lidos.push({ form, novo: lido, semOpcoes });
        });
        pgAvancar(2);
      }
      const mapaNomes = campos => campos.reduce((m, c) => { m[c.codFormularioCampo] = c.nome || c.legenda || ''; return m; }, {});
      const nomes = {
        origem: mapaNomes([...origem.formularios.values()].flatMap(f => f.campos)),
        destino: mapaNomes(lidos.flatMap(l => l.novo.campos))
      };
      for (const { form, novo, semOpcoes } of lidos) {
        const removidos = (destino.removidos || []).filter(r => String(r.formulario || '').includes(form.nome)).map(r => r.campo);
        const semOp = c => (semOpcoes.has(rcNk(c.nome || c.legenda)) ? { ...c, opcoes: undefined } : c);
        rcCompararCampos(rel, form.nome, form.campos.map(semOp), novo.campos.map(semOp), nomes, removidos);
        rcCompararExtras(rel, form.nome, form.extras, novo.extras, nomes, opts);
      }
      await rcTentar(rel, 'etapas do fluxo novo', async () => rcCompararEtapas(rel, origem, await rcLerEtapas(codFluxo, rel), nomes));
      pgAvancar();
      if (destino.acoes) {
        await rcTentar(rel, 'ações do fluxo novo', async () => rcCompararAcoes(rel, destino.acoes.acoes, (await coletarAcoesOrigem(codFluxo)).acoes, nomes));
      }
      pgAvancar();
      await rcTentar(rel, 'alertas e eventos do fluxo novo', () => rcCompararAlertas(rel, destino.alertas, codFluxo, nomes));
      if (opts.copias) await rcTentar(rel, 'cópias de campo do fluxo novo', () => rcCompararCopias(rel, origem, codFluxo));
    }

    // Por que um valor pode sair diferente.
    function rcPorque(d) {
      if (d.tipo === 'so-origem') return 'o JSON do destino não tem essa propriedade (versão diferente do ACTO/ambiente ou o destino não a grava na criação).';
      if (d.tipo === 'so-destino') return 'o JSON do destino traz uma propriedade que a origem não tem (padrão do ambiente ou versão diferente).';
      if (d.onde === 'Etapas') return 'a clonagem cria a etapa só com nome, ordem e formulário; grupos, prazos e opções são configurados no ACTO.';
      if (d.onde === 'Fluxo') return 'a clonagem cria o fluxo com as configurações básicas.';
      return 'o destino gravou um valor diferente do enviado; ajuste no ACTO se necessário.';
    }

    // Texto do relatório final.
    function rcTexto(rel, titulo) {
      const linhas = [titulo];
      if (rel.erro) linhas.push('', 'A CLONAGEM PAROU: ' + rel.erro);
      if (rel.resumo.length) linhas.push('', 'O QUE FOI CLONADO', ...rel.resumo.map(l => '· ' + l));

      linhas.push('', 'NÃO CLONADO (' + rel.falhas.length + ')');
      if (rel.erro) linhas.push('· O que aparece como "não executado" nos passos abaixo ficou de fora.');
      else if (!rel.falhas.length) linhas.push('· Nada ficou de fora.');
      for (const area of new Set(rel.falhas.map(f => f.area))) {
        linhas.push('', '[' + area + ']');
        for (const f of rel.falhas.filter(x => x.area === area)) {
          linhas.push('· ' + f.item + ': ' + f.motivo, '   Como resolver: ' + f.acao);
        }
      }

      // agrupa a mesma diferença repetida em vários itens
      const grupos = new Map();
      for (const d of rel.diferencas) {
        const k = [d.onde, d.caminho, d.tipo, d.origem, d.destino].join('\u0000');
        if (!grupos.has(k)) grupos.set(k, { ...d, itens: [] });
        grupos.get(k).itens.push(d.item);
      }
      linhas.push('', 'DIFERENÇAS NO JSON ENTRE ORIGEM E DESTINO (' + grupos.size + ')');
      if (!grupos.size) linhas.push(rel.erro ? '· Não conferido: a clonagem parou antes.' : '· Nenhuma diferença encontrada nos pontos conferidos.');
      for (const onde of new Set([...grupos.values()].map(g => g.onde))) {
        linhas.push('', '[' + onde + ']');
        for (const g of [...grupos.values()].filter(x => x.onde === onde)) {
          const valores = g.tipo === 'so-origem' ? 'só existe na origem (' + g.origem + ')'
            : g.tipo === 'so-destino' ? 'só existe no destino (' + g.destino + ')'
              : 'origem ' + g.origem + ' → destino ' + g.destino;
          linhas.push('· ' + g.caminho + ': ' + valores,
            '   Em: ' + [...new Set(g.itens)].join(', '),
            '   Por quê: ' + rcPorque(g));
        }
      }
      if (rel.avisos.length) linhas.push('', 'AJUSTES FEITOS PARA O DESTINO', ...rel.avisos.map(a => '· ' + a));
      return linhas.join('\n');
    }

    let rcAoFechar = null, rcArquivo = 'relatorio-clonagem.txt';

    // Mostra o relatório ao final da clonagem.
    function rcMostrar(rel, titulo, aoFechar) {
      const diferentes = new Set(rel.diferencas.map(d => d.onde + '|' + d.caminho + '|' + d.tipo)).size;
      $('relCloneResumo').textContent = rel.erro ? '✕ A clonagem parou antes do fim.'
        : (rel.falhas.length || diferentes ? '! Concluída com pendências. ' : '✓ Concluída. ')
          + rel.falhas.length + ' item(ns) não clonado(s) · ' + diferentes + ' diferença(s) no JSON.';
      $('relCloneTexto').textContent = rcTexto(rel, titulo);
      rcArquivo = 'relatorio-clonagem-' + titulo.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60) + '.txt';
      rcAoFechar = aoFechar || null;
      $('relCloneModal').classList.add('on');
    }
    function rcFechar() {
      $('relCloneModal').classList.remove('on');
      const fn = rcAoFechar;
      rcAoFechar = null;
      if (fn) fn();
    }
    function rcCopiar() {
      escreverClipboardSistema($('relCloneTexto').textContent);
      showToast('applyToast', 'Relatório copiado.');
    }
    function rcBaixar() {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([$('relCloneTexto').textContent], { type: 'text/plain;charset=utf-8' }));
      a.download = rcArquivo;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
