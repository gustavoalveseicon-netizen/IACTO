// Implantação IA · clonar-alertas-eventos
// Clona os alertas e eventos de um fluxo trocando todo ID (campo, etapa, formulário,
// serviço, SLA) pelo do fluxo novo, casado pelo NOME. Endpoints do app do ACTO:
// ConfiguracaoAlerta/{Pesquisar,InserirAlerta,InserirEvento,IncluirCondicaoAlerta}.

    // ids do registro de origem que não podem seguir para o novo
    const CN_DESCARTAR = new Set(['codConfigAlerta', 'codCondicao']);
    // arquivos e imagens não passam pela troca de IDs
    const CN_BINARIOS = /^(base64|imagem|imagemEmail|valoresAnexo)$/i;

    const cnNk = s => String(s ?? '').trim().toUpperCase();
    const cnTroca = (v, mapa) => (mapa[v] === undefined ? v : typeof v === 'string' ? String(mapa[v]) : mapa[v]);
    const cnEhEvento = a => Number(a.qtdEventoEtapa) > 0 || Number(a.qtdEventoFluxo) > 0;
    const cnEhAlerta = a => Number(a.qtdAlertaEtapa) > 0 || Number(a.qtdAlertaFluxo) > 0;
    // o que aparece na lista de alertas do ACTO é alerta, mesmo numa etapa que também tem eventos
    const cnTipoEvento = a => cnEhEvento(a) && !cnEhAlerta(a);
    // alerta do fluxo (não de etapa): a tela da etapa não o mostra e o ACTO o grava sem codEtapa
    const cnDoFluxo = a => Number(a.qtdAlertaFluxo) > 0 && !(Number(a.qtdAlertaEtapa) > 0);
    // nomes iguais sem diferenciar acento e espaço
    const cnIgual = s => cnNk(s).normalize('NFD').replace(/[\u0300-\u036f\s]/g, '');

    // Lê um JSON do ACTO.
    async function cnJson(caminho, opcoes) {
      const r = await fetchRetry(ACTO + caminho, opcoes);
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
      return d;
    }
    const cnPost = (caminho, corpo) => cnJson(caminho, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo)
    });
    const cnListar = codFluxo => jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo?ativo=1&codFluxo=' + codFluxo);
    const cnSlas = (codEtapa, codFluxo) => jsonArr(ACTO + '/api/SLA/PesquisarPorEtapa?codEtapa=' + codEtapa + '&codFluxo=' + codFluxo);
    const cnServicosComFluxo = () => jsonArr(ACTO + '/api/Fluxo/PesquisarServicosFluxoPrimeiros');

    // Etapas e campos do fluxo, incluindo os de dentro de subformulários ("PAI/FILHO").
    async function cnCampos(codFluxo) {
      const etapas = (await etapasDoFluxo(codFluxo)).filter(e => e.codEtapa > 0);
      const campos = [], lidos = {}, vistos = new Set();
      const ler = async cod => lidos[cod] || (lidos[cod] = await jsonArr(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + cod));
      for (const e of etapas) {
        if (!(e.codFormulario > 0) || vistos.has(e.codFormulario)) continue;
        vistos.add(e.codFormulario);
        const onde = { etapa: e.nome, codEtapa: e.codEtapa };
        for (const c of await ler(e.codFormulario)) {
          if (!c.codFormularioCampo) continue;
          campos.push({ ...onde, codFormulario: e.codFormulario, nome: c.nome || '', id: c.codFormularioCampo, tipo: Number(c.codCampo) || 0 });
          if (!(c.codFormularioSub > 0)) continue;
          for (const s of await ler(c.codFormularioSub)) {
            if (s.codFormularioCampo) {
              campos.push({ ...onde, codFormulario: c.codFormularioSub, nome: (c.nome || '') + '/' + (s.nome || ''),
                id: s.codFormularioCampo, tipo: Number(s.codCampo) || 0 });
            }
          }
        }
      }
      return { etapas, campos };
    }

    // Formulário de um evento (valores preenchidos quando codConfigAlertaDetalhe > 0).
    async function cnFormEvento(codFluxo, codEtapa, codDetalhe) {
      const d = (await cnJson('/api/Atividade/ObterEtapaEvento?codFluxo=' + codFluxo + '&codEtapa=' + codEtapa
        + '&codConfigAlertaDetalhe=' + (codDetalhe || 0))).data || {};
      return { form: d.fluxoEtapaAtual?.[0] || null, codCatalogo: d.codCatalogo };
    }

    // Lê na ORIGEM tudo o que é preciso para recriar (antes de trocar de cliente).
    async function coletarAlertasEventos(codFluxo, opcoes = {}) {
      const coleta = { codFluxo, alertas: [], eventos: [], falhas: [], etapas: [], campos: [], servicos: [], camposAnexo: [], nomesServicos: {} };
      let lista;
      try {
        lista = (await cnListar(codFluxo)).filter(a => (opcoes.alertas && cnEhAlerta(a)) || (opcoes.eventos && cnTipoEvento(a)));
        if (!lista.length) return coleta;
        Object.assign(coleta, await cnCampos(codFluxo));
        coleta.servicos = (await cnJson('/api/Fluxo/Pesquisar?codFluxo=' + codFluxo)).data?.servicos || [];
      } catch (e) { coleta.falhas.push('alertas/eventos do fluxo (' + e.message + ')'); return coleta; }
      try { coleta.camposAnexo = await jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterCamposAnexoAlerta?codFluxo=' + codFluxo); }
      catch (e) { coleta.falhas.push('campos anexados aos alertas (' + e.message + ')'); }
      try { coleta.tags = await cnTagsDoFluxo(codFluxo); } catch (_) { /* sem a lista: valem os formulários */ }

      for (const a of lista) {
        const evento = cnTipoEvento(a);
        try {
          const dados = (await cnJson('/api/ConfiguracaoAlerta/Pesquisar?codConfigAlerta=' + a.codConfigAlerta)).data || {};
          const doFluxo = !evento && cnDoFluxo(a);
          const item = { nome: dados.nome || a.nome || '?', codConfigAlerta: a.codConfigAlerta, dados, condicoes: [], valores: [], slas: {},
            doFluxo, codEtapa: doFluxo ? 0 : Number(a.codEtapa || dados.codEtapa) || coleta.etapas[0]?.codEtapa };
          for (const d of dados.detalhesEnvio || []) {
            if (Number(d.codSla) > 0 && item.codEtapa) {
              item.slas[d.codSla] = (await cnSlas(item.codEtapa, codFluxo)).find(s => String(s.codSLA) === String(d.codSla))?.nome || '';
            }
            if (evento && Number(d.preencherValores) > 0) {
              const { form } = await cnFormEvento(codFluxo, item.codEtapa, d.codConfigAlertaDetalhe);
              item.valores = (form?.formularioCampos || []).filter(c => c.valor !== undefined && c.valor !== null && c.valor !== ''
                && !(Array.isArray(c.valor) && !c.valor.length));
            }
          }
          coleta[evento ? 'eventos' : 'alertas'].push(item);
          await pausa(120);
        } catch (e) { coleta.falhas.push((a.nome || a.codConfigAlerta) + ' (' + e.message + ')'); }
      }

      const itens = [...coleta.alertas, ...coleta.eventos];
      for (const codEtapa of new Set(itens.map(i => i.codEtapa).filter(Boolean))) {
        try {
          const condicoes = await jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterCondicoesAlerta?codEtapa=' + codEtapa);
          for (const i of itens.filter(x => x.codEtapa === codEtapa)) {
            i.condicoes = condicoes.filter(c => c.codConfigAlerta === i.codConfigAlerta);
          }
        } catch (_) { itens.filter(x => x.codEtapa === codEtapa).forEach(i => { i.semCondicoes = true; }); }
      }
      // condição de lista sem descrição: guarda a da origem para achar a opção no destino
      const tipoDe = Object.fromEntries(coleta.campos.map(c => [c.id, c.tipo]));
      for (const c of itens.flatMap(i => i.condicoes)) {
        if (c.valorDescricao || ![5, 7].includes(tipoDe[c.codFormularioCampo])) continue;
        try {
          const opcao = (await cnOpcoes(c.codFormularioCampo)).find(o => String(o.valor ?? o.id) === String(c.valor));
          if (opcao) c.valorDescricao = opcao.descricao ?? opcao.nome;
        } catch (_) { /* sem opções: o destino usa o valor gravado */ }
      }
      // evento em outro serviço: guarda o nome para achá-lo no outro cliente
      if (coleta.eventos.some(i => (i.dados.detalhesEnvio || []).some(d => d.codCatalogoDestino))) {
        try { (await cnServicosComFluxo()).forEach(s => { coleta.nomesServicos[s.codCatalogo] = s.nome || s.descricao || ''; }); }
        catch (_) { /* sem nomes: só o mesmo cliente funciona */ }
      }
      return coleta;
    }

    // Campos pela lista de tags do fluxo (a mesma da pesquisa de campos do ACTO): traz os que
    // a leitura dos formulários não alcança.
    function cnCamposDasTags(tags, etapas) {
      return (tags || []).flatMap(t => {
        const id = Number(cnIdTag(t.descricao)) || 0;
        if (!id || !t.campo) return [];
        const e = etapas.find(x => cnIgual(x.nome) === cnIgual(t.origem));
        return [{ etapa: e?.nome || t.origem || '', codEtapa: e?.codEtapa || 0, codFormulario: e?.codFormulario || 0,
          nome: t.campo, id, tipo: /\((COMBOBOX|RADIO\w*)\)/.test(t.descricao) ? 5 : 0 }];
      });
    }

    // Mapas origem → destino, por nome de etapa e de campo.
    function cnMapas(coleta, destino, novoCodFluxo, ctx) {
      const etapa = {}, form = {}, campo = {}, semPar = {};
      const etapaNova = new Map(destino.etapas.map(e => [cnIgual(e.nome), e]));
      for (const e of coleta.etapas) {
        const nova = etapaNova.get(cnIgual(e.nome));
        if (!nova) continue;
        etapa[e.codEtapa] = nova.codEtapa;
        if (e.codFormulario > 0 && nova.codFormulario > 0) form[e.codFormulario] = nova.codFormulario;
      }
      const chave = c => cnIgual(c.etapa) + '|' + cnIgual(c.nome);
      const porTag = cnCamposDasTags(ctx.tags, destino.etapas);
      const lidos = new Set(destino.campos.map(c => c.id));
      const doDestino = [...destino.campos, ...porTag.filter(c => !lidos.has(c.id))];
      // os formulários entram por último e têm prioridade sobre a lista de tags
      const porChave = new Map([...porTag, ...destino.campos].map(c => [chave(c), c.id]));
      const porNome = new Map();
      for (const c of doDestino) porNome.set(cnIgual(c.nome), (porNome.get(cnIgual(c.nome)) || new Set()).add(c.id));

      const tagsOrigem = cnCamposDasTags(coleta.tags, coleta.etapas);
      const tagDe = new Map(tagsOrigem.map(c => [c.id, c]));
      const naOrigem = new Set(coleta.campos.map(c => c.id));
      const origem = [...coleta.campos, ...tagsOrigem.filter(c => !naOrigem.has(c.id))];
      for (const c of origem) {
        const t = tagDe.get(c.id);
        const mesmoNome = [...(porNome.get(cnIgual(c.nome)) || [])];
        const novo = porChave.get(chave(c)) || (t && porChave.get(chave(t)))
          || (mesmoNome.length === 1 ? mesmoNome[0] : undefined);
        if (novo) campo[c.id] = novo;
        // campo só da lista de tags e sem par: a ligação pelo texto ainda tenta resolver
        else if (naOrigem.has(c.id)) semPar[c.id] = c.etapa + '.' + c.nome;
      }
      const escolhidos = ctx.servicos || [];
      const catalogo = {};
      for (const s of coleta.servicos) {
        const novo = escolhidos.find(x => cnNk(x.nome) === cnNk(s.nome)) || escolhidos[0];
        if (novo?.codCatalogo) catalogo[s.codCatalogo] = novo.codCatalogo;
      }
      return { etapa, form, campo, semPar, origem, catalogo, fluxo: { [coleta.codFluxo]: Number(novoCodFluxo) },
        info: Object.fromEntries(doDestino.map(c => [c.id, c])) };
    }

    // Troca os IDs em qualquer nível do registro (chaves de código, tags "ID123" e JSON em texto).
    // manter: atualização de item existente, que conserva os próprios códigos.
    function cnRemapear(valor, mapa, chave = '', manter = false) {
      if (CN_BINARIOS.test(chave)) return valor;
      if (Array.isArray(valor)) return valor.map(v => cnRemapear(v, mapa, chave, manter));
      if (valor && typeof valor === 'object') {
        const saida = {};
        for (const [k, v] of Object.entries(valor)) if (manter || !CN_DESCARTAR.has(k)) saida[k] = cnRemapear(v, mapa, k, manter);
        return saida;
      }
      if (valor === null || valor === undefined || valor === '') return valor;
      if (chave === 'codConfigAlertaDetalhe') return manter ? valor : 0;
      if (/^codFormularioCampo/i.test(chave)) return cnTroca(valor, mapa.campo);
      if (chave === 'codEtapa') return cnTroca(valor, mapa.etapa);
      if (chave === 'codFormulario' || chave === 'codFormularioSub') return cnTroca(valor, mapa.form);
      if (chave === 'codFluxo') return cnTroca(valor, mapa.fluxo);
      if (chave === 'codCatalogo') return cnTroca(valor, mapa.catalogo);
      if (typeof valor !== 'string') return valor;
      if (/^\s*[[{]/.test(valor)) {
        try { return JSON.stringify(cnRemapear(JSON.parse(valor), mapa, chave, manter)); } catch (_) { /* texto comum */ }
      }
      return iaRemapIdsTexto(valor, mapa.campo);
    }

    const cnTexto = registro => JSON.stringify(registro, (k, v) => (CN_BINARIOS.test(k) ? undefined : v));
    const cnCita = (texto, id) => new RegExp('(ID|-|codFormularioCampo\\w*\\\\?":\\\\?"?)' + id + '(?![0-9])').test(texto);

    // Campos da origem citados no registro e sem correspondente no destino.
    function cnCitadosSemPar(registro, mapa) {
      const texto = cnTexto(registro);
      return Object.entries(mapa.semPar).filter(([id]) => cnCita(texto, id)).map(([, nome]) => nome);
    }

    // Detalhes de envio no formato que as telas do ACTO gravam.
    function cnDetalhes(item, coleta) {
      return (item.dados.detalhesEnvio || []).map(original => {
        const ch = { ...original };
        if (ch.propriedade && typeof ch.propriedade !== 'string') ch.propriedade = JSON.stringify(ch.propriedade);
        if (ch.horaEncerramento && String(ch.horaEncerramento).length > 5) ch.horaEncerramento = String(ch.horaEncerramento).substring(11, 16);
        if (ch.imagem) {
          try {
            const im = JSON.parse(ch.imagem);
            if (im?.base64) { ch.imagemEmail = { base64: im.base64, nome: im.nome || 'imagem' }; ch.imagem = ''; }
          } catch (_) { /* mantém como veio */ }
        }
        const anexados = coleta.camposAnexo.filter(c => (c.alertasVinculados || [])
          .some(v => v.codConfigAlertaDetalhe === original.codConfigAlertaDetalhe));
        if (original.codConfigAlertaDetalhe && anexados.length) {
          ch.anexosEtapa = anexados.flatMap(c => (c.camposVinculados?.length ? c.camposVinculados : [c])
            .map(v => ({ codEtapa: v.codEtapa, codFormularioCampo: v.codFormularioCampo, codFormularioCampoPai: v.codFormularioCampoPai })));
        }
        return ch;
      });
    }

    // Anexos do alerta: arquivos enviados e PDF das etapas.
    function cnAnexo(dados, mapa) {
      const anexo = {};
      if (dados.alertaAnexo && dados.anexo?.valor) {
        anexo.valoresAnexo = JSON.parse(dados.anexo.valor).map(v => {
          const extensao = String(v.tipo || '').replace(/^\./, '').toLowerCase();
          return { extensao, base64: v.base64, nome: v.nome, imagem: /^(gif|jpe?g|tiff|png|bmp)$/.test(extensao) };
        });
      }
      if (dados.alertaPdf && dados.anexo?.etapas?.length) {
        anexo.etapas = dados.anexo.etapas.map(cod => cnTroca(cod, mapa.etapa));
        if (dados.anexo.todasEtapas) anexo.todasEtapas = true;
      }
      return anexo;
    }

    // Valores que o evento preenche, com os IDs do formulário novo.
    async function cnValoresEvento(item, codFluxo, codEtapa, codAcao, mapa) {
      const { form, codCatalogo } = await cnFormEvento(codFluxo, codEtapa, 0);
      if (!form) throw new Error('a etapa do fluxo novo não permite preencher valores (campo único da entidade)');
      const porNome = new Map((form.formularioCampos || []).map(c => [cnNk(c.nome), c]));
      const valores = item.valores.map(v => {
        const alvo = porNome.get(cnNk(v.nome));
        if (!alvo) throw new Error('o campo preenchido "' + v.nome + '" não existe no fluxo novo');
        if (Number(v.codCampo) === 11) throw new Error('o evento preenche um anexo ("' + v.nome + '"); inclua o arquivo no ACTO');
        let valor = v.valor;
        if (Number(v.codCampo) === 24) {
          const linhas = typeof valor === 'string' ? JSON.parse(valor) : valor;
          valor = JSON.stringify(linhas.map(linha => linha.map(f => ({
            chave: cnTroca(f.chave ?? f.codFormularioCampo, mapa.campo), valor: f.valor ?? ''
          }))));
        } else if (typeof valor === 'string') valor = iaRemapIdsTexto(valor, mapa.campo);
        return { valor, mask: alvo.mask, chave: alvo.codFormularioCampo, nomeCampo: alvo.nome, codCampo: alvo.codCampo,
          pesqMult: alvo.pesqMult, datatype: alvo.datatype };
      });
      return { Anexos: [], CodAcao: codAcao, Origem: 0, CodCatalogo: codCatalogo,
        CodFormulario: form.codFormulario || form.formularioCampos?.[0]?.codFormulario,
        SeqEtapa: form.seqEtapa || 0, SeqFluxo: 0, ValoresFormulario: valores };
    }

    // Monta o registro novo (InserirAlerta / InserirEvento) já com os IDs do destino.
    async function cnMontar(item, tipo, coleta, mapa, novoCodFluxo, ctx) {
      const codEtapa = item.doFluxo ? 0 : mapa.etapa[item.codEtapa];
      if (!codEtapa && !item.doFluxo) throw new Error('a etapa de origem não existe no fluxo novo');
      const d = item.dados;
      const original = tipo === 'alerta'
        ? { detalhesEnvio: cnDetalhes(item, coleta), emailDestinatarios: d.emailDestinatarios || [],
          camposFormulario: d.camposFormulario || [], alertaCriterio: d.alertaCriterio || [] }
        : { detalhesEnvio: cnDetalhes(item, coleta).slice(0, 1), alertaCriterio: d.alertaCriterio || [] };
      const faltam = cnCitadosSemPar(original, mapa);
      if (faltam.length) throw new Error('campo(s) sem correspondente no fluxo novo: ' + [...new Set(faltam)].join(', '));
      const corpo = cnRemapear(original, mapa);
      // garante que as tags do texto fiquem ligadas aos campos do fluxo novo
      item.tagsSemCampo = [];
      if (ctx.tags?.length) {
        corpo.detalhesEnvio = corpo.detalhesEnvio.map(ch => {
          const ligado = cnLigarTags(ch, ctx.tags);
          item.tagsSemCampo.push(...ligado.semCampo);
          return ligado.canal;
        });
      }

      // SLA é cadastro da etapa: casa pelo nome
      for (const ch of corpo.detalhesEnvio) {
        if (!(Number(ch.codSla) > 0)) continue;
        const nome = item.slas[ch.codSla];
        const sla = nome && (await cnSlas(codEtapa, novoCodFluxo)).find(s => cnNk(s.nome) === cnNk(nome));
        if (!sla) throw new Error('o SLA "' + (nome || ch.codSla) + '" não existe na etapa do fluxo novo; cadastre-o e crie o ' + tipo);
        ch.codSla = sla.codSLA;
      }

      if (tipo === 'alerta') {
        if (!corpo.alertaCriterio.length) delete corpo.alertaCriterio;
        return { ...(codEtapa ? { codEtapa: String(codEtapa) } : {}), codFluxo: String(novoCodFluxo), nome: item.nome,
          detalhesForm: [], ...corpo, anexo: cnAnexo(d, mapa) };
      }

      const detalhe = corpo.detalhesEnvio[0] || {};
      if (detalhe.codCatalogoDestino && ctx.outroCliente) {
        const nome = coleta.nomesServicos[detalhe.codCatalogoDestino];
        const alvo = nome && (await cnServicosComFluxo()).find(s => cnNk(s.nome || s.descricao) === cnNk(nome));
        if (!alvo) throw new Error('o serviço de destino "' + (nome || detalhe.codCatalogoDestino) + '" não existe no cliente do fluxo novo');
        detalhe.codCatalogoDestino = alvo.codCatalogo;
      }
      let detalhesForm = [];
      if (Number(detalhe.preencherValores) > 0) {
        if (item.valores.length) detalhesForm = await cnValoresEvento(item, novoCodFluxo, codEtapa, detalhe.codAcao, mapa);
        else detalhe.preencherValores = 0;
      }
      return { codEtapa: String(codEtapa), codFluxo: String(novoCodFluxo), nome: item.nome,
        detalhesEnvio: corpo.detalhesEnvio, detalhesForm, alertaCriterio: corpo.alertaCriterio, ativo: 1 };
    }

    // Opções de um campo de lista (a condição grava o "valor" da opção).
    async function cnOpcoes(codFormularioCampo) {
      const d = (await cnJson('/api/Formulario/ObterValorComponete?codFormularioCampo=' + codFormularioCampo)).data || {};
      return Array.isArray(d.dominios) ? d.dominios : [];
    }

    // ── Tags {ETAPA/CAMPO:(TIPO)(IDn)} do texto. O ACTO só liga o campo quando a tag do fluxo
    //    aparece no texto E está em tagsFormCampo; sem isso fica só a escrita, sem o ID. ──
    const CN_SEQ_TAG = { 1: 'alertaEmail', 2: 'alertaApp', 3: 'alertaAplicacao' };
    const cnLimpaTag = t => String(t || '').replace(/<[^>]*>|&nbsp;|&gt;/g, '').replace(/\u00a0/g, ' ');
    const cnNormTag = t => cnNk(cnLimpaTag(t).replace(/\s+/g, ''));
    const cnTags = texto => [...new Set(String(texto || '').match(/\{[^{}]+\}/g) || [])]
      .filter(t => /\/.*\}$/.test(cnLimpaTag(t)) && !cnLimpaTag(t).includes(';'));
    // "ETAPA/CAMPO", sem tipo e ID.
    const cnChaveTag = t => cnNormTag(t).replace(/[{}:]/g, '').replace(/\((ID)?[\d-]+\)|\([A-Z_]+\)/g, '')
      .split('/').filter(Boolean).join('/');
    const cnIdTag = t => (cnLimpaTag(t).match(/\((?:ID)?(\d+)/i) || [])[1];
    const cnTagsDoFluxo = async codFluxo => (await jsonArr(ACTO + '/api/Formulario/listarFormularioTag?codFluxo=' + codFluxo))
      .filter(t => t && t.descricao);

    // Tag do fluxo de destino para o texto: igual, mesma etapa/campo ou campo de nome único.
    function cnAcharTag(texto, tags) {
      const exata = tags.find(t => cnNormTag(t.descricao) === cnNormTag(texto));
      if (exata) return exata;
      const chave = cnChaveTag(texto);
      let achadas = tags.filter(t => cnChaveTag(t.descricao) === chave);
      if (!achadas.length) {
        const campo = chave.split('/').pop();
        achadas = tags.filter(t => cnChaveTag(t.descricao).split('/').pop() === campo);
      }
      return achadas.length === 1 ? achadas[0] : null;
    }

    // Tags do canal que não estão ligadas: sem ID, com ID errado ou fora de tagsFormCampo.
    // No assunto o ACTO não preenche tagsFormCampo; vale o texto com o ID certo.
    function cnTagsSoltas(canal, tags) {
      const ligadas = canal.tagsFormCampo || [];
      return ['assunto', 'corpo'].flatMap(onde => cnTags(canal[onde]).map(texto => {
        const alvo = cnAcharTag(texto, tags);
        const certa = alvo && cnNormTag(alvo.descricao) === cnNormTag(texto) && (onde === 'assunto' || ligadas.some(l =>
          cnNormTag(l.descricao) === cnNormTag(alvo.descricao) && Number(l.codFormularioCampo || 0) === Number(alvo.codFormularioCampo || 0)));
        return certa ? null : { onde, texto, alvo };
      }).filter(Boolean));
    }

    // Liga o canal ao fluxo de destino: troca o texto pela tag certa e refaz tagsFormCampo.
    function cnLigarTags(canal, tags) {
      const saida = { ...canal };
      const semCampo = [];
      if (!tags.length) return { canal: saida, semCampo };
      for (const { texto, alvo } of cnTagsSoltas(canal, tags)) {
        if (!alvo) { semCampo.push(cnLimpaTag(texto)); continue; }
        for (const k of ['assunto', 'corpo', 'valorTagForm']) {
          if (typeof saida[k] === 'string') saida[k] = saida[k].split(texto).join(alvo.descricao);
        }
      }
      const usadas = [...new Set([...cnTags(saida.corpo), ...cnTags(saida.assunto)])];
      if (usadas.length) {
        saida.tagsFormCampo = usadas.map(t => tags.find(x => cnNormTag(x.descricao) === cnNormTag(t))).filter(Boolean)
          .map(t => ({ ...t, seq: CN_SEQ_TAG[canal.tipoEnvio] || t.seq, selected: 0, checked: true }));
      }
      return { canal: saida, semCampo };
    }

    // Condição ("Gerenciar condições") ligada ao campo, à etapa, ao formulário e à opção do fluxo novo.
    async function cnCondicao(c, mapa, ctx = {}) {
      if (mapa.semPar[c.codFormularioCampo]) throw new Error('a condição usa o campo "' + mapa.semPar[c.codFormularioCampo] + '", que não existe no fluxo novo');
      const campo = mapa.campo[c.codFormularioCampo];
      if (!campo) throw new Error('a condição usa o campo "' + (c.nomeCampo || c.codFormularioCampo) + '", que não está nos formulários do fluxo novo');
      const info = mapa.info[campo];
      let valor = c.valor;
      if ([5, 7].includes(info.tipo) && String(valor) !== '-1' && c.valorDescricao) {
        const opcoes = await cnOpcoes(campo);
        const opcao = opcoes.find(o => cnNk(o.descricao ?? o.nome) === cnNk(c.valorDescricao));
        if (opcao) valor = String(opcao.valor ?? opcao.id);
        else if (opcoes.length || ctx.outroCliente) {
          throw new Error('a condição usa a opção "' + c.valorDescricao + '", que não existe no campo "' + info.nome + '" do fluxo novo');
        }
      }
      return { codEtapa: mapa.etapa[c.codEtapa] ?? info.codEtapa, codFormulario: mapa.form[c.codFormulario] ?? info.codFormulario,
        codFormularioCampo: campo, valor, nomeCampo: c.nomeCampo, condicao: c.condicao, valorDescricao: c.valorDescricao };
    }

    // Código do registro recém-criado (a resposta do ACTO nem sempre traz).
    async function cnNovoCodigo(codFluxo, conhecidos, resposta, nome) {
      let novo = Number(resposta?.data?.codConfigAlerta) || 0;
      if (!novo) {
        novo = (await cnListar(codFluxo)).filter(a => !conhecidos.has(a.codConfigAlerta) && cnNk(a.nome) === cnNk(nome))
          .reduce((max, a) => Math.max(max, a.codConfigAlerta), 0);
      }
      if (novo) conhecidos.add(novo);
      return novo;
    }

    // Na repetição, remove o que uma tentativa sem resposta pode ter gravado (recria completo).
    async function cnRemoverSobras(codFluxo, conhecidos, nome) {
      for (const a of (await cnListar(codFluxo)).filter(a => !conhecidos.has(a.codConfigAlerta) && cnNk(a.nome) === cnNk(nome))) {
        await cnExcluir(a.codConfigAlerta);
      }
    }
    const cnExcluir = cod => cnJson('/api/ConfiguracaoAlerta/Excluir?codConfigAlerta=' + cod + '&comentario=',
      { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });

    // Recria alertas e eventos no fluxo novo. Nenhum fica sem condição ou com ID da origem.
    async function clonarAlertasEventos(coleta, novoCodFluxo, ctx = {}) {
      const res = {
        alertas: { ok: 0, total: coleta.alertas.length, falhas: [] },
        eventos: { ok: 0, total: coleta.eventos.length, falhas: [] }
      };
      if (!res.alertas.total && !res.eventos.total) return res;
      const lerMapa = async () => cnMapas(coleta, await cnCampos(novoCodFluxo), novoCodFluxo, ctx);
      let tags = [];
      try { tags = await cnTagsDoFluxo(novoCodFluxo); } catch (_) { /* sem a lista: vale a troca de IDs */ }
      ctx = { ...ctx, tags };
      let mapa = await pgItem('Alertas e eventos — ler o fluxo novo', lerMapa, { peso: 0 });
      const conhecidos = await pgItem('Alertas e eventos — ler os existentes',
        async () => new Set((await cnListar(novoCodFluxo)).map(a => a.codConfigAlerta)), { peso: 0 });
      for (const [grupo, tipo] of [['alertas', 'alerta'], ['eventos', 'evento']]) {
        if (!coleta[grupo].length) continue;
        ckPasso(grupo, 'atual');
        for (const [i, item] of coleta[grupo].entries()) {
          const rotulo = (tipo === 'alerta' ? 'Alerta ' : 'Evento ') + (i + 1) + '/' + coleta[grupo].length + ' — ' + item.nome;
          try {
            await pgItem(rotulo, async tentativa => {
              if (tentativa) {
                mapa = await lerMapa();
                await cnRemoverSobras(novoCodFluxo, conhecidos, item.nome);
              }
              if (item.semCondicoes) throw new Error('as condições não puderam ser lidas na origem; sem elas o ' + tipo + ' dispararia sempre');
              const condicoes = [];
              for (const c of item.condicoes) condicoes.push(await cnCondicao(c, mapa, ctx));
              const registro = await cnMontar(item, tipo, coleta, mapa, novoCodFluxo, ctx);
              const resposta = await cnPost('/api/ConfiguracaoAlerta/' + (tipo === 'alerta' ? 'InserirAlerta' : 'InserirEvento'), registro);
              const novo = await cnNovoCodigo(novoCodFluxo, conhecidos, resposta, item.nome);
              if (!condicoes.length) return;
              if (!novo) throw new Error('ATENÇÃO: criado sem as condições (código não localizado); inative-o no ACTO');
              try {
                for (const c of condicoes) await cnPost('/api/ConfiguracaoAlerta/IncluirCondicaoAlerta', { codConfigAlerta: novo, ...c });
              } catch (e) {
                try { await cnExcluir(novo); }
                catch (_) {
                  conhecidos.delete(novo);   // a repetição remove antes de recriar
                  throw new Error('ATENÇÃO: condição recusada (' + e.message + ') e não foi possível inativar; inative-o no ACTO');
                }
                throw new Error('condição recusada (' + e.message + '); inativado para não disparar sem condição');
              }
            }, { peso: 3 });
            res[grupo].ok++;
            if (item.tagsSemCampo?.length) {
              res[grupo].falhas.push(item.nome + ': criado, mas estas tags não têm campo no fluxo novo: ' + item.tagsSemCampo.join(', '));
            }
          } catch (e) {
            if (e.pgParada) throw e;
            res[grupo].falhas.push(item.nome + ': ' + e.message);
          }
          await pausa(200);
        }
      }
      return res;
    }

    // Passo da checklist usado pelos dois caminhos de clonagem; devolve o trecho do relatório.
    async function cnClonarComPassos(coleta, novoCodFluxo, ctx) {
      const grupos = [['alertas', 'Alertas'], ['eventos', 'Eventos']].filter(([g]) => coleta[g].length);
      let msg = '';
      if (novoCodFluxo && grupos.length) {
        try {
          showOv('Recriando alertas e eventos...');
          const res = await clonarAlertasEventos(coleta, novoCodFluxo, ctx);
          for (const [g, rotulo] of grupos) {
            const r = res[g];
            ckResultado(g, r.falhas, r.ok + '/' + r.total);
            msg += '\n\n' + rotulo + ': ' + r.ok + '/' + r.total + ' recriados' +
              (r.falhas.length ? '\nFalhas:\n· ' + r.falhas.join('\n· ') : ' ✓');
            if (ctx.relatorio) {
              ctx.relatorio.resumo.push(rotulo + ': ' + r.ok + '/' + r.total);
              rcFalhas(ctx.relatorio, rotulo, r.falhas);
            }
          }
        } catch (e) {
          if (e.pgParada) throw e;
          grupos.forEach(([g]) => ckPasso(g, 'falha', e.message));
          msg = '\n\nAtenção: alertas/eventos não recriados (' + e.message + ').';
          if (ctx.relatorio) grupos.forEach(([, rotulo]) => rcFalha(ctx.relatorio, rotulo, 'todos', e.message));
        }
      }
      if (coleta.falhas.length) msg += '\n\nNão lidos na origem:\n· ' + coleta.falhas.join('\n· ');
      if (ctx.relatorio) rcFalhas(ctx.relatorio, 'Alertas e eventos não lidos na origem', coleta.falhas);
      return msg;
    }
