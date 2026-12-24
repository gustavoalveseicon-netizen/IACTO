// Implantação IA · clonar-so-alertas
// Botão "Só alertas": leva os alertas (e, se marcado, os eventos) do fluxo aberto para um fluxo
// que já existe, casando etapas e campos pelo nome. Item igual no destino (nome, etapa e função)
// não é recriado: só ligamos as condições ("Gerenciar condições") e os IDs que ficaram da origem.

    let saColeta = null, saPlano = null, saPlanoDe = '', saFluxos = [], saGeracao = 0;
    let saDesmarcadas = new Set(), saSubstituir = new Set();
    const SA_FLUXO = 'Alertas do fluxo';
    const SA_SITUACAO = { criar: 'Criar', conectar: 'Já existe', ligado: 'Já existe', texto: 'Texto diferente', 'sem-etapa': 'Etapa não existe', erro: 'Não dá para conectar' };
    const SA_RESUMO = { criar: 'a criar', conectar: 'já existe(m): só conectar', ligado: 'já existe(m) e conectado(s)', texto: 'com texto diferente', 'sem-etapa': 'sem etapa', erro: 'com problema' };
    const SA_FEITO = { criar: 'criado', conectar: 'já existia, apenas conectei os IDs', ligado: 'já existia com os IDs certos' };

    // "Função" do item: quando e por onde ele dispara.
    const saFuncao = d => [...new Set((d.detalhesEnvio || []).map(x => [x.tipoEnvio, x.tipo, x.tipoEvento, x.codAcao,
      Number(x.percentual) || 0, Number(x.tempoPendente) || 0, x.instantaneo ? 1 : 0].join('/')))].sort().join(';');

    // IDs da origem que o item existente ainda cita (e que não são do fluxo de destino).
    function saSoltos(dados, mapa) {
      const etapasDestino = new Set(Object.values(mapa.info).map(c => String(c.codEtapa)));
      const texto = cnTexto(dados);
      const citado = id => !mapa.info[id] && cnCita(texto, id);
      const campos = Object.keys(mapa.campo).filter(citado);
      const semPar = Object.keys(mapa.semPar).filter(citado).map(id => mapa.semPar[id]);
      const etapasPdf = (dados.anexo?.etapas || []).filter(e => mapa.etapa[e] && !etapasDestino.has(String(e)));
      return { campos, semPar, etapasPdf };
    }

    // O que falta ligar num item que já existe: condições ausentes, erradas, IDs soltos e tags sem ID.
    async function saLigacao(item, alvo, atuais, mapa, ctx) {
      const desejadas = [];
      for (const c of item.condicoes) desejadas.push(await cnCondicao(c, mapa, ctx));
      const chave = c => c.codFormularioCampo + '|' + c.valor;
      const tem = new Set(atuais.map(chave));
      const faltam = desejadas.filter(c => !tem.has(chave(c)));
      const querem = new Set(desejadas.map(chave));
      // errada: ainda aponta para o campo da origem, ou para o código de opção antigo
      const quebradas = atuais.filter(a => (mapa.campo[a.codFormularioCampo] !== undefined && !mapa.info[a.codFormularioCampo])
        || (!querem.has(chave(a)) && [5, 7].includes(mapa.info[a.codFormularioCampo]?.tipo) && a.valorDescricao
          && desejadas.some(d => d.codFormularioCampo === a.codFormularioCampo && cnNk(d.valorDescricao) === cnNk(a.valorDescricao))));
      const extras = atuais.filter(a => !quebradas.includes(a) && !querem.has(chave(a))).length;
      const textos = saTextos(item.dados, alvo.dados, mapa, ctx.tags, ctx.dicionario);
      const estado = saEstado(alvo.dados, mapa, ctx.tags, faltam.length || quebradas.length, textos);
      return { faltam, quebradas, extras, ...estado };
    }

    const saTagsDoAlerta = (dados, tags) => (dados.detalhesEnvio || [])
      .flatMap(ch => cnTagsSoltas(ch, tags).map(t => ({ ...t, canal: ch.tipoEnvio })));
    const saMotivoTags = soltas => 'estas tags não têm campo no fluxo de destino: '
      + soltas.filter(t => !t.alvo).map(t => cnLimpaTag(t.texto)).join(', ');

    // ── Campos que sumiram do texto (o ACTO pode apagar as {tags} e deixar só o escrito) ──
    const saConverter = (canal, mapa, tags) => cnLigarTags(cnRemapear(canal, mapa), tags).canal;
    // Texto sem campos, HTML e espaços: diz se dois textos só diferem nos campos.
    const saSoTexto = t => cnNk(cnLimpaTag(String(t || '').replace(/\{[^{}]+\}/g, '')).replace(/\s+/g, ''));

    // Linhas "Rótulo: {tag}" do texto; tag vazia quando não há nada depois do rótulo.
    function saRotulos(html) {
      return String(html || '').replace(/<\/(p|div|li|tr|h\d)>|<br[^>]*>/gi, '\n').split('\n').flatMap(linha => {
        const m = cnLimpaTag(linha).match(/^\s*([^:{}]{2,60}):\s*(\{[^{}]+\})?\s*$/);
        return m ? [{ rotulo: m[1].trim(), tag: m[2] || '' }] : [];
      });
    }

    // Coloca a tag logo depois de um "Rótulo:" vazio, sem mexer no resto do HTML.
    function saPreencherRotulo(html, rotulo, tag) {
      const meio = '(?:<[^>]*>|&nbsp;|\\s)*';
      const letras = [...rotulo.replace(/\s+/g, '')].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(meio);
      const re = new RegExp('(' + letras + meio + ':)(?:&nbsp;|\\s)*(?=' + meio + '(?:</(?:p|div|li|tr|h\\d)>|<br|$))', 'i');
      return html.replace(re, (_, antes) => antes + ' ' + tag);
    }

    const saChaveRotulo = rotulo => cnNk(rotulo).replace(/\s+/g, '');
    // Rótulo → tag do destino, aprendido dos alertas que têm o campo (origem convertida e destino).
    function saDicionario(textos, tags) {
      const dicionario = new Map();
      for (const texto of textos) {
        for (const r of saRotulos(texto)) {
          const alvo = r.tag && cnAcharTag(r.tag, tags);
          if (alvo) dicionario.set(saChaveRotulo(r.rotulo), alvo.descricao);
        }
      }
      return dicionario;
    }

    // O que fazer no texto de cada canal do alerta existente.
    function saTextos(origem, destino, mapa, tags, dicionario) {
      const esperados = new Map((origem?.detalhesEnvio || []).map(c => [c.tipoEnvio, saConverter(c, mapa, tags)]));
      return (destino.detalhesEnvio || []).flatMap(canal => {
        const esperado = esperados.get(canal.tipoEnvio);
        const mudanca = { tipoEnvio: canal.tipoEnvio, campos: {}, inserir: [], opcional: null };
        for (const onde of ['assunto', 'corpo']) {
          const atual = canal[onde] || '';
          const tem = new Set(cnTags(atual).map(cnChaveTag));
          const faltam = cnTags(esperado?.[onde]).filter(t => !tem.has(cnChaveTag(t)));
          // mesmo texto, só sem os campos: usa o da origem já com os IDs do destino
          if (faltam.length && saSoTexto(atual) === saSoTexto(esperado[onde])) {
            mudanca.campos[onde] = esperado[onde];
            mudanca.inserir.push(...faltam.map(tag => ({ onde, tag })));
            continue;
          }
          // rótulo sem nada depois: põe o campo no lugar, mantendo o texto do destino
          let novo = atual;
          for (const r of saRotulos(atual).filter(r => !r.tag && dicionario.has(saChaveRotulo(r.rotulo)))) {
            const tag = dicionario.get(saChaveRotulo(r.rotulo));
            if (tem.has(cnChaveTag(tag))) continue;
            const depois = saPreencherRotulo(novo, r.rotulo, tag);
            if (depois === novo) continue;
            novo = depois;
            tem.add(cnChaveTag(tag));
            mudanca.inserir.push({ onde, tag });
          }
          if (novo !== atual) mudanca.campos[onde] = novo;
          // o que ainda falta só entra trocando o texto pelo da origem: o usuário decide
          const resto = faltam.filter(t => !tem.has(cnChaveTag(t)));
          if (resto.length) {
            mudanca.opcional ||= { campos: {}, tags: [] };
            mudanca.opcional.campos[onde] = esperado[onde];
            mudanca.opcional.tags.push(...resto.map(tag => ({ onde, tag })));
          }
        }
        return mudanca.inserir.length || mudanca.opcional ? [mudanca] : [];
      });
    }

    const saNomesCampos = dados => [...new Set((dados?.detalhesEnvio || [])
      .flatMap(c => [...cnTags(c.assunto), ...cnTags(c.corpo)]).map(t => cnChaveTag(t).split('/').pop()))];

    // Situação do alerta que já está no destino: o que conectar e o que não dá.
    function saEstado(dados, mapa, tags, temCondicao, textos = []) {
      const soltos = saSoltos(dados, mapa);
      const tagsSoltas = saTagsDoAlerta(dados, tags);
      const pendente = temCondicao || soltos.campos.length || soltos.etapasPdf.length || tagsSoltas.some(t => t.alvo)
        || textos.some(m => m.inserir.length);
      const situacao = pendente ? 'conectar' : textos.some(m => m.opcional) ? 'texto' : tagsSoltas.length ? 'erro' : 'ligado';
      return { soltos, tagsSoltas, textos, situacao, motivo: situacao === 'erro' ? saMotivoTags(tagsSoltas) : undefined };
    }

    const SA_CANAL = { 1: 'E-mail', 2: 'App', 3: 'Aplicação', 5: 'Evento' };
    const saCanais = dados => [...new Set((dados.detalhesEnvio || []).map(d => SA_CANAL[d.tipoEnvio] || 'Envio'))].join(' + ');

    // Partes do alerta onde um ID pode estar, com o nome que aparece na tela.
    function saPartes(dados, camposAnexo) {
      const partes = [];
      for (const ch of cnDetalhes({ dados }, { camposAnexo })) {
        const canal = SA_CANAL[ch.tipoEnvio] || 'Envio';
        const { assunto, corpo, valorTagForm, tagsFormCampo, alertasTag, anexosEtapa, ...resto } = ch;
        partes.push([canal + ' · Assunto', { assunto }],
          [canal + ' · Corpo', { corpo, valorTagForm, tagsFormCampo, alertasTag }],
          [canal + ' · Anexos do formulário', { anexosEtapa }],
          [canal + ' · Outras configurações', resto]);
      }
      partes.push(['Destinatários', { camposFormulario: dados.camposFormulario }],
        ['Critério de data', { alertaCriterio: dados.alertaCriterio }]);
      return partes;
    }

    // Onde os IDs entram no item: [{ onde, linhas: [{ nome, de, para, valor }] }].
    // Item que já existe: só o que muda (IDs antigos no destino e condições a incluir).
    function saLocais(it, coleta, mapa) {
      if (!['criar', 'conectar'].includes(it.situacao)) return [];
      const existente = it.situacao === 'conectar';
      const antigos = existente ? it.soltos.campos : null;
      const porId = id => mapa.origem.find(c => c.id === Number(id));
      const locais = [];
      const juntar = (onde, linhas) => {
        const local = locais.find(l => l.onde === onde);
        const novas = linhas.filter(x => !local?.linhas.some(y => y.nome === x.nome));
        if (!novas.length) return;
        if (local) local.linhas.push(...novas);
        else locais.push({ onde, linhas: novas });
      };
      // tags sem ID (ou com ID errado) no texto que já está no destino
      for (const t of existente ? it.tagsSoltas.filter(t => t.alvo) : []) {
        const id = Number(t.alvo.codFormularioCampo) || 0;
        juntar((SA_CANAL[t.canal] || 'Envio') + (t.onde === 'assunto' ? ' · Assunto' : ' · Corpo'),
          [{ nome: mapa.info[id]?.nome || cnChaveTag(t.texto).split('/').pop(), de: cnIdTag(t.texto) || 'sem ID', para: id || 'ligada' }]);
      }
      // campos que sumiram do texto (o "de" é "não tem")
      for (const m of existente ? it.textos || [] : []) {
        for (const x of [...m.inserir, ...(it.substituir ? m.opcional?.tags || [] : [])]) {
          const id = Number(cnIdTag(x.tag)) || 0;
          juntar((SA_CANAL[m.tipoEnvio] || 'Envio') + (x.onde === 'assunto' ? ' · Assunto' : ' · Corpo'),
            [{ nome: mapa.info[id]?.nome || cnChaveTag(x.tag).split('/').pop(), de: 'não tem', para: id || 'ligada' }]);
        }
      }
      const partes = saPartes(existente ? it.alvo.dados : it.item.dados, existente ? [] : coleta.camposAnexo);
      if (!existente && it.item.valores?.length) partes.push(['Valores preenchidos', { valores: it.item.valores }]);
      for (const [onde, parte] of partes) {
        const texto = cnTexto(parte);
        juntar(onde, mapa.origem.filter(c => (mapa.campo[c.id] || mapa.semPar[c.id])
          && (!antigos || antigos.includes(String(c.id))) && cnCita(texto, c.id))
          .map(c => ({ nome: c.nome, de: c.id, para: mapa.campo[c.id] })));
      }
      const condicoes = existente
        ? it.faltam.map(f => ({ de: mapa.origem.find(c => mapa.campo[c.id] === f.codFormularioCampo)?.id,
          para: f.codFormularioCampo, valor: f.valorDescricao || f.valor }))
        : it.item.condicoes.map(c => ({ de: c.codFormularioCampo, para: mapa.campo[c.codFormularioCampo],
          valor: c.valorDescricao || c.valor }));
      juntar('Gerenciar condições', condicoes.map(c => ({ ...c, nome: porId(c.de)?.nome || 'campo ' + c.de })));
      return locais;
    }

    const saTextoId = l => l.nome + ' ' + l.de + ' → ' + l.para + (l.valor !== undefined ? ' = ' + l.valor : '');

    // O que vai impedir a criação (campo, opção ou SLA que falta no destino), para avisar antes.
    async function saProblema(item, codEtapa, mapa, codFluxo, ctx) {
      try {
        if (item.semCondicoes) throw new Error('as condições não puderam ser lidas na origem');
        const faltam = cnCitadosSemPar(item.dados, mapa);
        if (faltam.length) throw new Error('campo(s) sem correspondente no destino: ' + faltam.join(', '));
        for (const c of item.condicoes) await cnCondicao(c, mapa, ctx);
        for (const d of item.dados.detalhesEnvio || []) {
          const sla = Number(d.codSla) > 0 && item.slas[d.codSla];
          if (sla && !(await cnSlas(codEtapa, codFluxo)).some(s => cnNk(s.nome) === cnNk(sla))) {
            throw new Error('o SLA "' + sla + '" não existe na etapa do destino: cadastre antes');
          }
        }
        return '';
      } catch (e) { return e.message; }
    }

    // Compara a origem com o fluxo de destino (chamado já no cliente de destino).
    async function saPlanejar(coleta, codFluxo, ctxBase) {
      const destino = await cnCampos(codFluxo);
      const servicos = (await cnJson('/api/Fluxo/Pesquisar?codFluxo=' + codFluxo)).data?.servicos || [];
      // as tags oficiais do fluxo de destino dizem o que está ligado de verdade
      const tags = await cnTagsDoFluxo(codFluxo);
      const ctx = { ...ctxBase, tags };
      const mapa = cnMapas(coleta, destino, codFluxo, { ...ctx, servicos });
      const existentes = [];
      for (const a of await cnListar(codFluxo)) {
        const dados = (await cnJson('/api/ConfiguracaoAlerta/Pesquisar?codConfigAlerta=' + a.codConfigAlerta)).data || {};
        const doFluxo = cnDoFluxo(a);
        existentes.push({ codConfigAlerta: a.codConfigAlerta, evento: cnTipoEvento(a), doFluxo,
          codEtapa: doFluxo ? 0 : Number(a.codEtapa || dados.codEtapa) || 0, nome: dados.nome || a.nome || '', dados });
      }
      // rótulos já certos ensinam onde cada campo entra
      ctx.dicionario = saDicionario([
        ...[...coleta.alertas, ...coleta.eventos]
          .flatMap(i => (i.dados.detalhesEnvio || []).map(c => saConverter(c, mapa, tags).corpo)),
        ...existentes.flatMap(x => (x.dados.detalhesEnvio || []).map(c => c.corpo))], tags);
      const condicoes = {};
      const itens = [];
      for (const [grupo, tipo] of [['alertas', 'alerta'], ['eventos', 'evento']]) {
        for (const item of coleta[grupo]) {
          const doFluxo = !!item.doFluxo;
          const etapa = doFluxo ? SA_FLUXO : coleta.etapas.find(e => e.codEtapa === item.codEtapa)?.nome || '';
          const codEtapa = doFluxo ? 0 : mapa.etapa[item.codEtapa];
          const base = { tipo, item, etapa, codEtapa };
          if (!codEtapa && !doFluxo) { itens.push({ ...base, situacao: 'sem-etapa', motivo: 'a etapa "' + etapa + '" não existe no fluxo de destino' }); continue; }
          // alerta do fluxo só casa com alerta do fluxo, e de etapa só com etapa
          const mesmoNome = existentes.filter(x => !x.usado && x.evento === (tipo === 'evento') && x.doFluxo === doFluxo
            && cnNk(x.nome) === cnNk(item.nome) && (doFluxo || !x.codEtapa || x.codEtapa === codEtapa));
          const alvo = mesmoNome.find(x => saFuncao(x.dados) === saFuncao(item.dados));
          if (!alvo) { itens.push({ ...base, situacao: 'criar', homonimo: mesmoNome.length > 0 }); continue; }
          alvo.usado = true;
          try {
            if (item.semCondicoes) throw new Error('as condições não puderam ser lidas na origem');
            const etapaAlvo = doFluxo ? 0 : alvo.codEtapa || codEtapa;
            if (etapaAlvo) {
              condicoes[etapaAlvo] = condicoes[etapaAlvo]
                || await jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterCondicoesAlerta?codEtapa=' + etapaAlvo);
            }
            const atuais = (condicoes[etapaAlvo] || []).filter(c => c.codConfigAlerta === alvo.codConfigAlerta);
            itens.push({ ...base, alvo, ...await saLigacao(item, alvo, atuais, mapa, ctx) });
          } catch (e) { itens.push({ ...base, alvo, situacao: 'erro', motivo: e.message }); }
        }
      }
      // alertas do destino sem par na origem também são conferidos
      for (const x of existentes.filter(x => !x.usado && (!x.evento || ctx.eventos))) {
        const origem = x.doFluxo ? { codEtapa: 0, nome: SA_FLUXO }
          : coleta.etapas.find(e => mapa.etapa[e.codEtapa] === x.codEtapa);
        if (!origem || ctx.fora?.has(String(origem.codEtapa))) continue;
        itens.push({ tipo: x.evento ? 'evento' : 'alerta', soDestino: true, etapa: origem.nome, codEtapa: x.codEtapa, alvo: x,
          item: { nome: x.nome, codEtapa: origem.codEtapa, condicoes: [], dados: x.dados },
          faltam: [], quebradas: [], extras: 0,
          ...saEstado(x.dados, mapa, tags, false, saTextos(null, x.dados, mapa, tags, ctx.dicionario)) });
      }
      const numero = {};
      for (const it of itens) {
        const k = it.item.codEtapa + '|' + it.tipo;
        numero[k] = (numero[k] || 0) + 1;
        it.numero = (it.tipo === 'evento' ? 'Evento ' : 'Alerta ') + numero[k];
        it.rotulo = (it.etapa || 'Sem etapa') + ' · ' + it.numero;
        it.substituir = !!it.textos?.some(m => m.opcional) && !!ctx.substituir?.has(it.alvo.codConfigAlerta);
        if (it.substituir && it.situacao === 'texto') it.situacao = 'conectar';
        it.locais = saLocais(it, coleta, mapa);
        if (it.situacao === 'criar') it.problema = await saProblema(it.item, it.codEtapa, mapa, codFluxo, ctx);
      }
      const noDestino = {};
      existentes.filter(x => !x.evento || ctx.eventos).forEach(x => { noDestino[x.codEtapa] = (noDestino[x.codEtapa] || 0) + 1; });
      return { mapa, itens, servicos, tags, noDestino, dicionario: ctx.dicionario, campos: destino.campos, etapas: destino.etapas };
    }

    // Regrava o item existente trocando os IDs que ficaram da origem e ligando as tags.
    async function saAtualizarIds(it, plano, codFluxo) {
      const { mapa } = plano;
      const d = it.alvo.dados;
      const fora = (tabela, validos) => Object.fromEntries(Object.entries(tabela).filter(([id]) => !validos.has(String(id))));
      const info = Object.values(mapa.info);
      const troca = {
        ...mapa,
        campo: fora(mapa.campo, new Set(info.map(c => String(c.id)))),
        etapa: fora(mapa.etapa, new Set(info.map(c => String(c.codEtapa)))),
        form: fora(mapa.form, new Set(info.map(c => String(c.codFormulario))))
      };
      if (it.tipo === 'evento' && (d.detalhesEnvio || []).some(x => Number(x.preencherValores) > 0)) {
        throw new Error('o evento preenche valores; ajuste os campos dele no ACTO');
      }
      const camposAnexo = await jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterCamposAnexoAlerta?codFluxo=' + codFluxo);
      const detalhes = cnDetalhes({ dados: d }, { camposAnexo });
      // alerta do fluxo é gravado sem etapa
      const codEtapa = it.alvo.doFluxo ? 0 : it.alvo.codEtapa || it.codEtapa;
      const comum = { codConfigAlerta: it.alvo.codConfigAlerta, ...(codEtapa ? { codEtapa: String(codEtapa) } : {}),
        codFluxo: String(codFluxo), nome: d.nome || it.alvo.nome, detalhesForm: [], ativo: d.ativo ?? 1 };
      const partes = it.tipo === 'evento'
        ? { detalhesEnvio: detalhes.slice(0, 1), alertaCriterio: d.alertaCriterio || [] }
        : { detalhesEnvio: detalhes, emailDestinatarios: d.emailDestinatarios || [],
          camposFormulario: d.camposFormulario || [], alertaCriterio: d.alertaCriterio || [] };
      const corpo = { ...comum, ...cnRemapear(partes, troca, '', true), ...(it.tipo === 'evento' ? {} : { anexo: cnAnexo(d, troca) }) };
      // campos que sumiram do texto (e, se escolhido, o texto da origem)
      const mudancas = new Map((it.textos || [])
        .map(m => [m.tipoEnvio, { ...m.campos, ...(it.substituir ? m.opcional?.campos : {}) }]));
      corpo.detalhesEnvio = corpo.detalhesEnvio.map(ch => {
        const novos = mudancas.get(ch.tipoEnvio) || {};
        // o texto novo parte do destino: troca também os IDs antigos que estavam nele
        const texto = cnRemapear(novos, troca, '', true);
        const alterado = { ...ch, ...texto, ...(texto.corpo !== undefined ? { valorTagForm: texto.corpo } : {}) };
        return cnLigarTags(alterado, plano.tags).canal;
      });
      await cnJson('/api/ConfiguracaoAlerta/' + (it.tipo === 'evento' ? 'AtualizarEvento' : 'AtualizarAlerta'),
        { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    }

    // Liga um item existente. Na repetição, relê as condições para não gravar em dobro.
    async function saConectar(it, plano, codFluxo, ctx, tentativa) {
      let ligacao = it;
      if (tentativa && !it.soDestino) {
        const codEtapa = it.alvo.doFluxo ? 0 : it.alvo.codEtapa || it.codEtapa;
        const atuais = codEtapa ? (await jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterCondicoesAlerta?codEtapa=' + codEtapa))
          .filter(c => c.codConfigAlerta === it.alvo.codConfigAlerta) : [];
        ligacao = { ...it, ...await saLigacao(it.item, it.alvo, atuais, plano.mapa,
          { ...ctx, tags: plano.tags, dicionario: plano.dicionario }) };
      }
      if (ligacao.soltos.campos.length || ligacao.soltos.etapasPdf.length || ligacao.tagsSoltas.some(t => t.alvo)
        || ligacao.textos.some(m => m.inserir.length || (ligacao.substituir && m.opcional))) {
        await saAtualizarIds(ligacao, plano, codFluxo);
      }
      // inclui antes de excluir: o item nunca fica sem condição
      for (const c of ligacao.faltam) {
        await cnPost('/api/ConfiguracaoAlerta/IncluirCondicaoAlerta', { codConfigAlerta: it.alvo.codConfigAlerta, ...c });
      }
      for (const c of ligacao.quebradas) {
        await cnJson('/api/ConfiguracaoAlerta/ExcluirCondicaoAlerta?codCondicao=' + c.codCondicao,
          { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
      }
    }

    // Executa o plano no destino: cria o que falta, liga o que existe e confere o resultado.
    async function saExecutarPlano(coleta, codFluxo, ctx, rel) {
      const plano = await pgItem('Ler o fluxo de destino', () => saPlanejar(coleta, codFluxo, ctx), { peso: 2, obrigatorio: true });
      ckPasso('plano', 'ok');
      const area = tipo => (tipo === 'alerta' ? 'Alertas' : 'Eventos');
      for (const it of plano.itens) {
        if (it.situacao === 'sem-etapa' || it.situacao === 'erro') rcFalha(rel, area(it.tipo), it.item.nome, it.motivo);
        if (it.situacao === 'texto') {
          rcFalha(rel, area(it.tipo), it.item.nome, 'faltam os campos ' + it.textos.flatMap(m => m.opcional?.tags || [])
            .map(t => cnChaveTag(t.tag).split('/').pop()).join(', ') + ' e o texto é diferente da origem; não foi substituído',
            'Marque "Usar o texto da origem" neste alerta, ou inclua os campos no ACTO.');
        }
        if (it.soltos?.semPar.length) {
          rcFalha(rel, area(it.tipo), it.item.nome, 'cita campo(s) sem correspondente no destino: ' + it.soltos.semPar.join(', '));
        }
        if (it.extras) rel.avisos.push('"' + it.item.nome + '" tem ' + it.extras + ' condição(ões) a mais no destino; foram mantidas.');
        if (it.homonimo) rel.avisos.push('Já havia "' + it.item.nome + '" com outra função na etapa ' + it.etapa + '; um novo foi criado.');
      }

      const criar = plano.itens.filter(i => i.situacao === 'criar');
      const nova = { ...coleta, falhas: [], alertas: criar.filter(i => i.tipo === 'alerta').map(i => i.item),
        eventos: criar.filter(i => i.tipo === 'evento').map(i => i.item) };
      const res = await clonarAlertasEventos(nova, codFluxo, { ...ctx, servicos: plano.servicos });
      for (const g of ['alertas', 'eventos']) {
        if (!res[g].total) { ckPasso(g, 'ok', 'nada a criar'); continue; }
        ckResultado(g, res[g].falhas, res[g].ok + '/' + res[g].total);
        rcFalhas(rel, g === 'alertas' ? 'Alertas' : 'Eventos', res[g].falhas);
      }

      const conectar = plano.itens.filter(i => i.situacao === 'conectar');
      const ligados = [];
      if (!conectar.length) ckPasso('conectar', 'ok', 'nada a ligar');
      else {
        ckPasso('conectar', 'atual');
        const falhas = [];
        for (const [i, it] of conectar.entries()) {
          try {
            await pgItem('Conectar IDs ' + (i + 1) + '/' + conectar.length + ' — ' + it.item.nome + ' (já existe)',
              tentativa => saConectar(it, plano, codFluxo, ctx, tentativa), { peso: 2 });
            ligados.push(it);
          } catch (e) {
            if (e.pgParada) throw e;
            falhas.push(it.item.nome + ': ' + e.message);
            rcFalha(rel, area(it.tipo), it.item.nome, e.message);
          }
          await pausa(150);
        }
        ckResultado('conectar', falhas, ligados.length + '/' + conectar.length);
      }

      for (const [tipo, rotulo, g] of [['alerta', 'Alertas', 'alertas'], ['evento', 'Eventos', 'eventos']]) {
        const conta = s => plano.itens.filter(i => i.tipo === tipo && i.situacao === s).length;
        if (!plano.itens.some(i => i.tipo === tipo)) continue;
        rel.resumo.push(rotulo + ': ' + res[g].ok + ' criado(s), ' + ligados.filter(i => i.tipo === tipo).length
          + ' já existia(m) e só conectei os IDs, ' + conta('ligado') + ' já existia(m) com os IDs certos');
      }

      // confere só o que foi processado; o que falhou já está no relatório
      const feitos = plano.itens.filter(i => SA_FEITO[i.situacao] && !rcJaRelatado(rel, area(i.tipo), i.item.nome));
      for (const i of feitos) {
        const detalhe = i.locais.map(l => [l.onde, l.linhas.filter(x => x.para).map(saTextoId).join(', ')])
          .filter(([, ids]) => ids).map(([onde, ids]) => '\n     ' + onde + ': ' + ids).join('');
        rel.resumo.push(i.rotulo + ' — ' + i.item.nome + ': ' + SA_FEITO[i.situacao] + detalhe);
      }
      const processado = tipo => feitos.filter(i => i.tipo === tipo && !i.soDestino).map(i => i.item);
      for (const i of plano.itens.filter(i => i.situacao === 'conectar' && i.tagsSoltas.some(t => !t.alvo))) {
        rcFalha(rel, area(i.tipo), i.item.nome, saMotivoTags(i.tagsSoltas));
      }
      const nomes = lista => Object.fromEntries(lista.map(c => [c.id, c.nome]));
      ckPasso('conferir', 'atual');
      await rcTentar(rel, 'alertas do fluxo de destino', () => rcCompararAlertas(rel,
        { ...coleta, alertas: processado('alerta'), eventos: processado('evento') }, codFluxo,
        { origem: nomes(coleta.campos), destino: nomes(plano.campos) }));
      ckPasso('conferir', 'ok');
    }

    // ── Janela ────────────────────────────────────────────────────────────
    const saDestino = () => {
      const valor = $('saCliente').value;
      return valor ? copDestinoDaLista(valor) : null;
    };
    const saNoDestino = (destino, fn) => (destino ? copNoDestino(destino, fn) : fn());
    const saColetaEscolhida = () => ({ ...saColeta, eventos: $('saEventos').checked ? saColeta.eventos : [] });

    function saStatus(texto, erro) {
      $('saStatus').textContent = texto || '';
      $('saStatus').style.color = erro ? 'var(--danger)' : 'var(--t2)';
    }

    function saOcupar(ocupado) {
      ['saCliente', 'saBusca', 'saFluxo', 'saEventos'].forEach(id => { $(id).disabled = ocupado; });
      $('btnSoAlertas').disabled = true;
    }

    function saLimparPrevia() {
      saPlano = null;
      saPlanoDe = '';
      saSubstituir = new Set();
      $('saPrevia').innerHTML = '';
      $('btnSoAlertasDiag').hidden = true;
      $('btnSoAlertas').disabled = true;
      $('btnSoAlertas').textContent = 'Clonar alertas';
    }

    function saOpcoesCliente(preferido = '') {
      const atual = paramClientes[activeClientIdx] || {};
      $('saCliente').innerHTML = `<option value="">Este cliente (${esc(atual.chave || '—')})</option>` + copGruposDestino();
      $('saCliente').value = preferido;
    }

    async function abrirSoAlertasModal() {
      const origem = selFluxo?.codFluxo || selFluxo?.codigo;
      if (!origem) { alert('Abra um fluxo primeiro.'); return; }
      const gen = ++saGeracao;
      saColeta = null;
      saFluxos = [];
      saDesmarcadas = new Set();
      saLimparPrevia();
      $('saOrigem').textContent = selFluxo.nome || 'Fluxo ' + origem;
      $('saEventos').checked = false;
      $('saBusca').value = '';
      $('saFluxo').innerHTML = '';
      saOpcoesCliente();
      $('soAlertasModal').classList.add('on');
      saOcupar(true);
      saStatus('Lendo os alertas deste fluxo...');
      showOv('Lendo os alertas deste fluxo...');
      try {
        const coleta = await coletarAlertasEventos(origem, { alertas: true, eventos: true });
        if (gen !== saGeracao) return;
        saColeta = coleta;
        hideOv();
        await saCarregarFluxos();
        if (gen !== saGeracao) return;
        saStatus(coleta.alertas.length + ' alerta(s) e ' + coleta.eventos.length + ' evento(s) neste fluxo.'
          + (coleta.falhas.length ? ' Não lidos: ' + coleta.falhas.join('; ') : ''), coleta.falhas.length > 0);
      } catch (e) {
        hideOv();
        saStatus('Erro ao ler os alertas: ' + e.message, true);
      } finally {
        if (gen === saGeracao) saOcupar(false);
      }
    }

    function fecharSoAlertasModal() {
      saGeracao++;
      $('soAlertasModal').classList.remove('on');
    }

    // Troca o cliente de destino (pede a senha do outro ambiente quando preciso).
    async function saClienteEscolhido() {
      saLimparPrevia();
      saFluxos = [];
      $('saFluxo').innerHTML = '';
      const valor = $('saCliente').value;
      if (valor.includes(':')) {
        const entrar = valor.startsWith('entrar:');
        const ek = entrar ? valor.slice('entrar:'.length) : valor.split(':')[0];
        if (entrar || !(await validarEnvSession(ek))) {
          const auth = await askEnvAuth(ek);
          const ok = auth && await autenticarEnvParaCache(ek, auth.pass);
          saOpcoesCliente(ok ? ek + ':0' : '');
        }
      }
      saOcupar(true);
      try { await saCarregarFluxos(); }
      finally { saOcupar(false); }
    }

    async function saCarregarFluxos() {
      const destino = saDestino();
      $('saFluxo').innerHTML = '<option value="" disabled>Carregando fluxos...</option>';
      try {
        const lista = await saNoDestino(destino, async () => {
          const r = await fetchRetry(getFluxosUrl());
          const d = await r.json();
          if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
          return extrairArray(d);
        });
        const origem = String(selFluxo?.codFluxo || selFluxo?.codigo);
        saFluxos = lista.filter(f => destino || String(f.codFluxo || f.codigo) !== origem)
          .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
        saFiltrarFluxos();
      } catch (e) {
        $('saFluxo').innerHTML = '<option value="" disabled>Erro ao carregar os fluxos: ' + esc(e.message) + '</option>';
      }
    }

    function saFiltrarFluxos() {
      const q = norm($('saBusca').value.trim());
      const lista = q ? saFluxos.filter(f => norm(f.nome || '').includes(q) || norm(fluxoServico(f)).includes(q)
        || String(f.codFluxo || f.codigo).includes(q)) : saFluxos;
      $('saFluxo').innerHTML = lista.slice(0, 300).map(f => {
        const cod = f.codFluxo || f.codigo;
        const servico = fluxoServico(f);
        return `<option value="${esc(String(cod))}">${esc(f.nome || 'Fluxo ' + cod)}${servico ? ' — ' + esc(servico) : ''} (cod ${esc(String(cod))})</option>`;
      }).join('') || '<option value="" disabled>Nenhum fluxo encontrado</option>';
    }

    // Prévia: etapas casadas e o que acontece com cada alerta.
    async function saAnalisar() {
      saLimparPrevia();
      const codFluxo = Number($('saFluxo').value);
      if (!codFluxo || !saColeta) return;
      const coleta = saColetaEscolhida();
      if (!coleta.alertas.length && !coleta.eventos.length) { saStatus('Este fluxo não tem alertas para clonar.', true); return; }
      const destino = saDestino();
      const chave = $('saCliente').value + '|' + codFluxo + '|' + $('saEventos').checked;
      saOcupar(true);
      showOv('Comparando com o fluxo de destino...');
      try {
        const plano = await saNoDestino(destino, () => saPlanejar(coleta, codFluxo,
          { outroCliente: !!destino, eventos: $('saEventos').checked }));
        saPlano = plano;
        saPlanoDe = chave;
        saDesenharPrevia(coleta, plano);
        saStatus('');
      } catch (e) {
        saStatus('Não foi possível comparar: ' + e.message, true);
      } finally {
        hideOv();
        saOcupar(false);
        if (saPlano) saContar();
      }
    }

    // Caixas das etapas que têm algo a fazer.
    const saCaixas = () => [...document.querySelectorAll('#saPrevia .sa-etapa-chk:not(:disabled)')];
    const saExcluidas = () => new Set(saCaixas().filter(c => !c.checked).map(c => c.dataset.etapa));

    function saMarcarEtapa(caixa) {
      if (caixa.checked) saDesmarcadas.delete(caixa.dataset.etapa);
      else saDesmarcadas.add(caixa.dataset.etapa);
      saContar();
    }
    function saMarcarTodas(marcar) {
      saCaixas().forEach(c => { c.checked = marcar; saMarcarEtapa(c); });
    }
    function saMarcarTexto(caixa) {
      saSubstituir[caixa.checked ? 'add' : 'delete'](Number(caixa.dataset.alerta));
      saContar();
    }
    const saVaiFazer = i => i.situacao === 'criar' || i.situacao === 'conectar'
      || (i.situacao === 'texto' && saSubstituir.has(i.alvo.codConfigAlerta));

    // Arquivo com os textos de origem e destino, para conferir quando a prévia não bate com o ACTO.
    function saBaixarDiagnostico() {
      if (!saPlano) return;
      const dados = {
        gerado: new Date().toISOString(),
        fluxoOrigem: selFluxo?.nome,
        fluxoDestino: Number($('saFluxo').value),
        tags: saPlano.tags.map(t => t.descricao),
        itens: saPlano.itens.map(i => ({ etapa: i.etapa, numero: i.numero, nome: i.item.nome, situacao: i.situacao,
          motivo: i.motivo, textos: i.textos, origem: i.soDestino ? null : i.item.dados, destino: i.alvo?.dados || null }))
      };
      // e-mails e arquivos embutidos não vão no diagnóstico
      const json = JSON.stringify(dados, (_, v) => (typeof v !== 'string' ? v : v
        .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
        .replace(/[A-Za-z0-9+/=]{200,}/g, '[arquivo]')), 2);
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'diagnostico-alertas-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // Botão com o total que será feito nas etapas marcadas.
    function saContar() {
      const caixas = saCaixas(), marcadas = caixas.filter(c => c.checked).length;
      const todas = $('saTodas');
      if (todas) { todas.checked = marcadas === caixas.length; todas.indeterminate = marcadas > 0 && marcadas < caixas.length; }
      const fora = saExcluidas();
      const itens = saPlano.itens.filter(i => saVaiFazer(i) && !fora.has(String(i.item.codEtapa)));
      const criar = itens.filter(i => i.situacao === 'criar').length, ligar = itens.length - criar;
      const partes = [criar ? 'Criar ' + criar : '',
        ligar ? (criar ? 'conectar ' : 'Conectar IDs de ') + ligar : ''].filter(Boolean);
      $('btnSoAlertas').disabled = !itens.length;
      $('btnSoAlertas').textContent = itens.length
        ? partes.join(' e ') + (itens.some(i => i.tipo === 'evento') ? ' item(ns)' : ' alerta(s)')
        : 'Clonar alertas';
    }

    // O que será feito com um item, em frase.
    function saAcao(i) {
      const nome = i.tipo === 'evento' ? 'evento' : 'alerta';
      if (i.situacao === 'sem-etapa') return i.motivo;
      const existe = !i.alvo ? '' : i.soDestino
        ? 'Este ' + nome + ' está só no destino (#' + i.alvo.codConfigAlerta + '), sem igual na origem'
        : 'Este ' + nome + ' já existe no destino (#' + i.alvo.codConfigAlerta + ')';
      if (i.situacao === 'erro') return existe ? existe + ', mas não consigo conectar: ' + i.motivo : i.motivo;
      if (i.situacao === 'ligado') {
        return saNomesCampos(i.alvo.dados).length ? existe + ' com os IDs certos. Não vou criar nem mudar nada.'
          : existe + ' e não há campo no texto para ligar. Não vou criar nem mudar nada.';
      }
      const opcionais = (i.textos || []).flatMap(m => m.opcional?.tags || []);
      const nomesOpcionais = [...new Set(opcionais.map(x => cnChaveTag(x.tag).split('/').pop()))].join(', ');
      if (i.situacao === 'texto') {
        return existe + ', mas o texto dele é diferente da origem e faltam os campos ' + nomesOpcionais
          + '. Só troco o texto se você marcar a opção abaixo.';
      }
      if (i.situacao === 'conectar') {
        const tags = i.tagsSoltas.filter(t => t.alvo).length;
        const inserir = (i.textos || []).reduce((n, m) => n + m.inserir.length
          + (i.substituir ? m.opcional?.tags.length || 0 : 0), 0);
        const passos = [
          tags ? 'ligar ' + tags + ' campo(s) que estão só escritos, sem ID' : '',
          inserir ? 'colocar ' + inserir + ' campo(s) que sumiram do texto' : '',
          i.faltam.length ? 'ligar ' + i.faltam.length + ' condição(ões)' : '',
          i.quebradas.length ? 'trocar ' + i.quebradas.length + ' condição(ões) errada(s)' : '',
          i.soltos.campos.length ? 'trocar os IDs antigos' : '',
          i.soltos.etapasPdf.length ? 'trocar a etapa do PDF' : ''
        ].filter(Boolean).join(', ');
        return existe + '. Não vou criar outro: vou apenas conectar os IDs (' + passos + ').'
          + (i.tagsSoltas.some(t => !t.alvo) ? ' ' + saMotivoTags(i.tagsSoltas) + '.' : '')
          + (opcionais.length && !i.substituir ? ' Os campos ' + nomesOpcionais + ' só entram se você marcar a opção abaixo.' : '');
      }
      if (i.problema) return 'Vai tentar criar, mas deve falhar: ' + i.problema;
      return 'Cria um ' + nome + ' novo no destino.'
        + (i.homonimo ? ' Já há outro com este nome e função diferente.' : '');
    }

    // Um alerta: subtítulo com o nome e a tabela "onde entra cada ID".
    function saLinhaItem(i) {
      const linha = l => `<div>${esc(l.nome)} <code>${esc(String(l.de ?? '?'))}</code> → ${l.para
        ? `<code>${l.para}</code>` : '<span class="nf-erro">não existe no destino</span>'}${
        l.valor !== undefined ? ' = ' + esc(String(l.valor)) : ''}</div>`;
      const locais = i.locais.map(l => `<tr><th scope="row">${esc(l.onde)}</th><td>${l.linhas.map(linha).join('')}</td></tr>`).join('');
      const situacao = i.problema ? 'erro' : i.situacao;
      // o que existe hoje no texto, para comparar com o que se vê no ACTO
      const lista = nomes => esc(nomes.join(', ') || 'nenhum');
      const campos = !i.alvo ? '' : `<div class="sa-det">Campos no texto — ${i.soDestino ? ''
        : 'origem: ' + lista(saNomesCampos(i.item.dados)) + '; '}destino: ${lista(saNomesCampos(i.alvo.dados))}</div>`;
      const opcionais = [...new Set((i.textos || []).flatMap(m => m.opcional?.tags || [])
        .map(x => cnChaveTag(x.tag).split('/').pop()))];
      const cod = i.alvo?.codConfigAlerta;
      const substituir = opcionais.length ? `<label class="prop-check sa-subst">
        <input type="checkbox" data-alerta="${cod}" onchange="saMarcarTexto(this)" ${saSubstituir.has(cod) ? 'checked' : ''}>
        Usar o texto da origem neste alerta (entra ${esc(opcionais.join(', '))}; o texto atual do destino é substituído)</label>` : '';
      return `<div class="sa-item">
        <div class="sa-topico"><span class="sa-num">${esc(i.numero)} · ${esc(saCanais(i.item.dados))}</span>${esc(i.item.nome)}</div>
        <div class="${i.alvo ? 'sa-existe sa-existe-' + situacao : 'sa-det'}"><span class="sa-tag sa-${situacao}">${SA_SITUACAO[i.situacao]}</span> ${esc(saAcao(i))}</div>
        ${campos}${substituir}
        ${locais ? `<div class="sa-onde">Onde os IDs serão ${i.situacao === 'conectar' ? 'conectados' : 'adicionados'}</div>
          <table class="sa-locais">${locais}</table>` : ''}
      </div>`;
    }

    // Um bloco por etapa (inclusive as sem alerta) e um para os alertas do fluxo.
    function saDesenharPrevia(coleta, plano) {
      const etapasDestino = new Map(plano.etapas.map(e => [e.codEtapa, e.nome]));
      const grupos = coleta.etapas.map(e => ({ etapa: e, itens: plano.itens.filter(i => i.item.codEtapa === e.codEtapa) }));
      const doFluxo = plano.itens.filter(i => i.item.codEtapa === 0);
      if (doFluxo.length) grupos.unshift({ etapa: { codEtapa: 0, nome: SA_FLUXO }, itens: doFluxo });
      const soltos = plano.itens.filter(i => i.item.codEtapa !== 0 && !coleta.etapas.some(e => e.codEtapa === i.item.codEtapa));
      if (soltos.length) grupos.push({ etapa: { nome: 'Sem etapa' }, itens: soltos });
      const html = grupos.map(({ etapa, itens }) => {
        const fluxo = etapa.codEtapa === 0;
        const codNovo = fluxo ? 0 : plano.mapa.etapa[etapa.codEtapa];
        const nova = etapasDestino.get(codNovo);
        const resumo = Object.keys(SA_RESUMO).map(s => [s, itens.filter(i => i.situacao === s).length])
          .filter(([, n]) => n).map(([s, n]) => n + ' ' + SA_RESUMO[s]).join(', ');
        const naOrigem = itens.filter(i => !i.soDestino).length;
        const chave = String(etapa.codEtapa);
        const temTrabalho = itens.some(i => ['criar', 'conectar', 'texto'].includes(i.situacao));
        const marcada = temTrabalho ? !saDesmarcadas.has(chave) : !!nova && itens.length > 0;
        const titulo = fluxo ? SA_FLUXO + ' (não são de nenhuma etapa)'
          : 'Etapa ' + esc(etapa.nome) + ' → ' + (nova ? esc(nova) + ` <code>${etapa.codEtapa} → ${codNovo}</code>` : 'não existe no destino');
        return `<section class="sa-etapa">
          <label class="sa-etapa-hd">
            <input type="checkbox" class="sa-etapa-chk" data-etapa="${esc(chave)}" onchange="saMarcarEtapa(this)"
              ${marcada ? 'checked' : ''} ${temTrabalho ? '' : 'disabled'}>
            <span><span class="${fluxo ? '' : nova ? 'sa-ok' : 'sa-falta'}">${titulo}</span>
              <span class="sa-det">${itens.length
                ? `Na origem: ${naOrigem} · no destino: ${plano.noDestino[codNovo] || 0} — ${resumo}` : 'Sem alertas'}</span></span>
          </label>
          ${itens.map(saLinhaItem).join('')}
        </section>`;
      }).join('');
      const todas = plano.itens.some(i => ['criar', 'conectar', 'texto'].includes(i.situacao))
        ? `<label class="prop-check sa-todas"><input type="checkbox" id="saTodas" onchange="saMarcarTodas(this.checked)"> Marcar todas as etapas</label>` : '';
      $('saPrevia').innerHTML = todas + html;
      $('btnSoAlertasDiag').hidden = false;
    }

    async function saExecutar() {
      const codFluxo = Number($('saFluxo').value);
      if (!saPlano || saPlanoDe !== $('saCliente').value + '|' + codFluxo + '|' + $('saEventos').checked) return;
      const destino = saDestino();
      const escolhida = saColetaEscolhida();
      const fora = saExcluidas();
      const dentro = i => !fora.has(String(i.codEtapa));
      const coleta = { ...escolhida, alertas: escolhida.alertas.filter(dentro), eventos: escolhida.eventos.filter(dentro) };
      const desmarcadas = [...fora].map(cod => (cod === '0' ? SA_FLUXO
        : escolhida.etapas.find(e => String(e.codEtapa) === cod)?.nome || cod));
      const ctx = { outroCliente: !!destino, eventos: $('saEventos').checked, fora, substituir: new Set(saSubstituir) };
      const nomeDestino = saFluxos.find(f => Number(f.codFluxo || f.codigo) === codFluxo)?.nome || 'fluxo ' + codFluxo;
      const titulo = 'Clonagem de alertas: ' + (selFluxo?.nome || '') + ' → ' + nomeDestino
        + (destino ? ' (' + destino.cliente.chave + ')' : '');
      const envDestino = destino?.envKey || activeEnvKey;
      const rel = rcNovo();
      fecharSoAlertasModal();
      showOv('Preparando...');
      ckInicio([{ id: 'plano', rotulo: 'Ler o fluxo de destino' }, { id: 'alertas', rotulo: 'Criar alertas que faltam' },
        { id: 'eventos', rotulo: 'Criar eventos que faltam' }, { id: 'conectar', rotulo: 'Conectar os IDs dos que já existem' },
        { id: 'conferir', rotulo: 'Conferir o resultado' }], 'Clonagem de alertas');
      const total = coleta.alertas.length + coleta.eventos.length;
      pgIniciar({ plano: 2, alertas: 3 * coleta.alertas.length, eventos: 3 * coleta.eventos.length, conectar: total, conferir: total },
        destino ? pgRetomarCliente(destino.cliente, envDestino) : null);
      ckPasso('plano', 'atual');
      try {
        await saNoDestino(destino, () => saExecutarPlano(coleta, codFluxo, ctx, rel));
      } catch (e) {
        rel.erro = e.message;
      } finally {
        if (desmarcadas.length) rel.resumo.push('Etapas desmarcadas por você (não clonadas): ' + desmarcadas.join(', '));
        rcFalhas(rel, 'Alertas e eventos não lidos na origem', coleta.falhas);
        pgFim();
        ckFim();
        hideOv();
        rcMostrar(rel, titulo);
      }
    }
