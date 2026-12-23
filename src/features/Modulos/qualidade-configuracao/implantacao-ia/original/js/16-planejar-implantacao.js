// Implantação IA · planejar-implantacao
// Planejamento de implantação: levantamento, leis, carta, plano e documento Word.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ===== Planejar implantação =====
    // A Ísis devolve o plano em JSON (contrato abaixo) e o hub monta o .docx no
    // molde PLANO_PG/PLANO_SRV — o layout fica no servidor, a IA só decide o
    // conteúdo. O método vem da skill "planejamento-de-implantacao" (editável
    // na loja da Ísis); o texto embutido é só o piso se a loja estiver fora.
    // `plano` + `meta` são o planejamento ABERTO: ficam no localStorage para o
    // trabalho de ajustar e implantar atravessar dias e recargas da página.
    const copPlano = { docs: [], gerando: false, baixando: false, plano: null, meta: null, carregado: false, implantando: null,
      cartas: [], carta: null, lei: null };
    const COP_PLANO_METODO_PISO = [
      'Divida por responsabilidade: um serviço = um processo com início, dono e fim; executor, público ou ciclo de vida diferentes pedem serviço separado.',
      'Tipos: externo (portal/cidadão), interno (agente público), agrupado (OS filha aberta a partir de outro serviço, copia campos da OS pai e avança a ABERTURA sozinho), bd (cadastro/domínio gravado por entidade de negócio no ENCERRAMENTO), painel (indicadores).',
      'Pessoa física/jurídica vem do Cadastro Único (API PRUC), em somente leitura. Domínio usado por mais de um serviço vira serviço BD.',
      'Etapas: ABERTURA → ANÁLISE/EXECUÇÃO → ENCERRAMENTO; por etapa: executores, cópias, somente leitura, encaminhamentos, SIGILOSA, PDF, alerta por e-mail. ENCERRAMENTO repete o formulário bloqueado, grava na entidade e finaliza sozinho.',
      'Formulário por abas: IDENTIFICAÇÃO DO INTERESSADO, dados do assunto, ANEXOS, QUALIFICAÇÃO, REGISTRO.',
      'EAP: cadastros/BD e integrações → serviço principal → agrupados → carta/portal → painéis → homologação → operação assistida.',
      'Não invente: o que faltar vira pendência (pergunta aos gestores).',
    ].join('\n- ');
    const COP_PLANO_CONTRATO = `{
  "programa": {"nome": "", "sigla": "", "objetivo": "", "contextualizacao": ["parágrafo"], "publicoAlvo": ""},
  "arquitetura": {
    "visao": ["parágrafo sobre como os serviços se ligam"],
    "dominios": [{"nome": "", "descricao": "", "chave": "", "alimentadoPor": ""}],
    "integracoes": [{"nome": "", "sentido": "consulta|envio", "uso": "", "servicos": ""}],
    "agrupamentos": [{"origem": "", "destino": "", "etapa": "", "regra": ""}]
  },
  "eap": [{"id": "1", "nome": "iniciativa", "acoes": [{"id": "1.1", "nome": "", "responsavel": "", "status": "A iniciar", "prazo": "", "comentario": ""}]}],
  "servicos": [{
    "nome": "", "tipo": "externo|interno|agrupado|bd|painel|integracao", "publico": "",
    "contextualizacao": "", "macrofluxo": "ABERTURA → ... → ENCERRAMENTO",
    "especificacao": ["regra geral do serviço"],
    "etapas": [{"nome": "ABERTURA", "executores": "estrutura que executa (vira raia do BPMN)", "regras": [""], "encaminhamentos": ["Se <condição>, segue para <NOME DA ETAPA> | encerra"], "sigilosa": false}],
    "formulario": [{"aba": "IDENTIFICAÇÃO DO INTERESSADO", "campos": ["Nome do campo* (texto|número|data|lista|sim/não|anexo|texto longo|cpf|cnpj) — * = obrigatório"]}],
    "dominiosIntegracoes": [""]
  }],
  "apontamentos": [{"servico": "", "descricao": "", "responsavel": ""}],
  "pendencias": ["pergunta a fazer aos gestores"],
  "riscos": [{"risco": "", "mitigacao": ""}]
}`;

    const COP_PLANO_KEY = 'siga.isis.planejamento';
    const COP_PLANO_TIPOS = { externo: 'Externo', interno: 'Interno', agrupado: 'Agrupado', bd: 'BD', painel: 'Painel', integracao: 'Integração' };
    // Painel e integração não viram fluxo no ACTO: não há rascunho a abrir.
    const COP_PLANO_SEM_FLUXO = new Set(['painel', 'integracao']);
    const copPlanoHoje = () => new Date().toLocaleDateString('pt-BR');
    const copPlanoAgora = () => new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

    // Diz se o objeto é um plano de implantação.
    function copPlanoValido(p) {
      return !!(p && typeof p === 'object' && !Array.isArray(p) && Array.isArray(p.servicos));
    }
    // Sanitiza os dados do cabeçalho do plano.
    function copPlanoMetaLimpa(m) {
      m = (m && typeof m === 'object') ? m : {};
      const s = (v, n) => String(v == null ? '' : v).slice(0, n);
      return {
        cliente: s(m.cliente, 300), contrato: s(m.contrato, 600), contratada: s(m.contratada, 300),
        carta: s(m.carta, 300), lei: s(m.lei, 2000), leiTitulo: s(m.leiTitulo, 200),
        demanda: s(m.demanda, 20000), fontes: (Array.isArray(m.fontes) ? m.fontes : []).slice(0, 20).map(x => s(x, 200)),
        criadoEm: s(m.criadoEm, 20), criadoPor: s(m.criadoPor, 120),
        revisoes: (Array.isArray(m.revisoes) ? m.revisoes : []).slice(-40).map(r => ({
          data: s(r && r.data, 20), descricao: s(r && r.descricao, 400), responsavel: s(r && r.responsavel, 120), manual: !!(r && r.manual),
        })),
      };
    }
    const copPlanoVersao = () => 'V.' + (100 + ((copPlano.meta && copPlano.meta.revisoes) || []).length);

    // Salva o plano neste navegador.
    function copPlanoSalvar() {
      try {
        if (!copPlano.plano) { localStorage.removeItem(COP_PLANO_KEY); return true; }
        const bruto = JSON.stringify({ plano: copPlano.plano, meta: copPlano.meta });
        if (bruto.length > 1500000) return false;
        localStorage.setItem(COP_PLANO_KEY, bruto);
        return true;
      } catch (_) { return false; }
    }
    // Carrega o plano salvo.
    function copPlanoCarregar() {
      if (copPlano.carregado) return;
      copPlano.carregado = true;
      try {
        const d = JSON.parse(localStorage.getItem(COP_PLANO_KEY) || 'null');
        if (d && copPlanoValido(d.plano)) { copPlano.plano = d.plano; copPlano.meta = copPlanoMetaLimpa(d.meta); }
      } catch (_) { /* salvo corrompido: começa sem plano */ }
    }

    // A situação da implantação (rascunho pedido, fluxo criado) é nossa, não do
    // plano: não vai para a IA nem para o documento, e volta pelo nome depois
    // de um ajuste.
    function copPlanoSemEstado(p) {
      const c = JSON.parse(JSON.stringify(p || {}));
      (Array.isArray(c.servicos) ? c.servicos : []).forEach(s => { if (s && typeof s === 'object') delete s.implantacao; });
      return c;
    }
    // Mantém o andamento ao atualizar o plano.
    function copPlanoReaplicarEstado(novo, antigo) {
      const mapa = new Map();
      ((antigo && antigo.servicos) || []).forEach(s => { if (s && s.implantacao) mapa.set(norm(s.nome), s.implantacao); });
      (novo.servicos || []).forEach(s => {
        if (s && typeof s === 'object') { const st = mapa.get(norm(s.nome)); if (st) s.implantacao = st; else delete s.implantacao; }
      });
    }

    // Edição manual gera revisão no histórico do documento; várias edições no
    // mesmo dia pela mesma pessoa viram UMA linha, não uma por tecla.
    function copPlanoRevisao(texto, manual) {
      const m = copPlano.meta || (copPlano.meta = copPlanoMetaLimpa({}));
      const hoje = copPlanoHoje(), quem = cop.login || '';
      const ult = m.revisoes[m.revisoes.length - 1];
      const desc = String(texto || '').replace(/\s+/g, ' ').trim();
      if (manual && ult && ult.manual && ult.data === hoje && ult.responsavel === quem) {
        if (!ult.descricao.includes(desc)) ult.descricao = (ult.descricao + '; ' + desc).slice(0, 400);
        return;
      }
      m.revisoes.push({ data: hoje, descricao: ((manual ? 'Ajuste manual: ' : 'Ajuste pela Ísis: ') + desc).slice(0, 400), responsavel: quem, manual: !!manual });
      if (m.revisoes.length > 40) m.revisoes.splice(0, m.revisoes.length - 40);
    }
    // Registra uma alteração no plano.
    function copPlanoAlterado(texto) {
      copPlanoRevisao(texto, true);
      const ok = copPlanoSalvar();
      copPlanoPintarCabecalho();
      if (!ok) $('cpStatus').textContent = 'O plano ficou grande demais para guardar neste navegador — use "Salvar .json".';
    }

    // Desenha o cabeçalho do plano.
    function copPlanoPintarCabecalho() {
      const p = copPlano.plano, m = copPlano.meta || {};
      const prog = (p && p.programa && typeof p.programa === 'object') ? p.programa : {};
      const servs = (p && p.servicos) || [];
      const criados = servs.filter(s => s && s.implantacao && s.implantacao.situacao === 'criado').length;
      $('cpPlanoResumo').textContent = `Plano atual: ${String(prog.nome || 'sem nome').slice(0, 120)} — ${servs.length} serviço(s)`
        + (criados ? `, ${criados} com fluxo criado no ACTO` : '');
      $('cpPlanoVersao').textContent = copPlanoVersao() + (m.cliente ? ' · ' + m.cliente : '')
        + (m.criadoEm ? ' · elaborado em ' + m.criadoEm : '');
    }

    // Desenha o plano aberto.
    function copPlanoPintar() {
      const tem = copPlanoValido(copPlano.plano);
      $('cpPlanoAtual').style.display = tem ? '' : 'none';
      if (!tem) return;
      copPlanoPintarCabecalho();
      const box = $('cpServicos');
      box.textContent = '';
      const servs = copPlano.plano.servicos;
      servs.forEach((s, i) => {
        if (!s || typeof s !== 'object') return;
        const linha = document.createElement('div');
        linha.style.cssText = 'padding:8px 10px;border-bottom:1px solid var(--bd)';
        const topo = document.createElement('div');
        topo.style.cssText = 'display:flex;gap:6px;align-items:center';
        const nome = document.createElement('input');
        nome.type = 'text'; nome.className = 'prop-input'; nome.maxLength = 300; nome.style.flex = '1';
        nome.value = String(s.nome || '');
        nome.setAttribute('aria-label', 'Nome do serviço ' + (i + 1));
        // Sem repintar a lista: `change` dispara no blur, e repintar ali
        // engoliria o clique em "Implantar" da mesma linha.
        nome.onchange = () => {
          const novo = nome.value.trim();
          if (!novo) { nome.value = String(s.nome || ''); return; }
          const velho = String(s.nome || '');
          s.nome = novo;
          copPlanoAlterado(`serviço "${velho}" renomeado para "${novo}"`);
        };
        const tipo = document.createElement('select');
        tipo.className = 'prop-select'; tipo.style.cssText = 'width:auto;flex:0 0 auto';
        tipo.setAttribute('aria-label', 'Tipo do serviço ' + (i + 1));
        Object.entries(COP_PLANO_TIPOS).forEach(([v, r]) => {
          const o = document.createElement('option'); o.value = v; o.textContent = r; tipo.appendChild(o);
        });
        tipo.value = COP_PLANO_TIPOS[s.tipo] ? s.tipo : 'interno';
        tipo.onchange = () => {
          s.tipo = tipo.value;
          copPlanoAlterado(`"${s.nome}" passou a ${COP_PLANO_TIPOS[s.tipo]}`);
          impl.disabled = COP_PLANO_SEM_FLUXO.has(s.tipo);
        };
        const impl = document.createElement('button');
        impl.type = 'button'; impl.className = 'btn-s';
        const criado = s.implantacao && s.implantacao.situacao === 'criado';
        impl.textContent = criado ? 'Implantar de novo' : 'Implantar';
        impl.disabled = COP_PLANO_SEM_FLUXO.has(s.tipo);
        impl.title = impl.disabled ? 'Painel e integração não viram fluxo — configure fora do rascunho.'
          : 'Pedir à Ísis o fluxo deste serviço e abrir o rascunho de criação';
        impl.onclick = () => copPlanoImplantarClique(i);
        const rem = document.createElement('button');
        rem.type = 'button'; rem.className = 'btn-s'; rem.textContent = '✕';
        rem.setAttribute('aria-label', 'Remover o serviço ' + String(s.nome || i + 1));
        rem.title = 'Remover do plano';
        rem.onclick = async () => {
          if (!await confirmarAsync(`Remover "${s.nome}" do plano? Para desfazer, peça à Ísis ou edite o JSON.`, 'Remover serviço')) return;
          const at = copPlano.plano.servicos.indexOf(s);
          if (at < 0) return;
          copPlano.plano.servicos.splice(at, 1);
          copPlanoAlterado(`serviço "${s.nome}" removido`);
          copPlanoPintar();
        };
        topo.append(nome, tipo, impl, rem);
        const det = document.createElement('div');
        det.style.cssText = 'font-size:11px;color:var(--t3);margin-top:4px';
        const partes = [];
        if (s.publico) partes.push('Público: ' + String(s.publico).slice(0, 80));
        partes.push((Array.isArray(s.etapas) ? s.etapas.length : 0) + ' etapa(s)');
        if (s.macrofluxo) partes.push(String(s.macrofluxo).slice(0, 160));
        const st = s.implantacao;
        const quando = st && st.em ? ' em ' + String(st.em).slice(0, 20) : '';
        if (st && st.situacao === 'criado') partes.push(`✓ fluxo criado no ACTO (cód. ${String(st.codFluxo || '?').slice(0, 12)})${quando}`);
        else if (st) partes.push(`rascunho pedido${quando}`);
        det.textContent = partes.join(' · ');
        linha.append(topo, det);
        box.appendChild(linha);
      });
      if (!servs.length) {
        const v = document.createElement('div');
        v.style.cssText = 'padding:10px;font-size:12px;color:var(--t2)';
        v.textContent = 'Nenhum serviço no plano — peça um ajuste à Ísis.';
        box.appendChild(v);
      }
      if ($('cpJsonDet').open) copPlanoPintarJson();
    }
    // Mostra o JSON do plano.
    function copPlanoPintarJson() {
      $('cpJson').value = copPlano.plano ? JSON.stringify(copPlanoSemEstado(copPlano.plano), null, 2) : '';
    }

    // Abre o planejamento de implantação.
    function abrirPlanoModal(pre) {
      pre = pre || {};
      copPlanoCarregar();
      const cliente = paramClientes[activeClientIdx] || {};
      if (pre.nome) $('cpNome').value = String(pre.nome).slice(0, 120);
      const demanda = String(pre.demanda || '').trim() || ($('copTexto') ? $('copTexto').value.trim() : '');
      if (demanda && !$('cpDemanda').value.trim()) $('cpDemanda').value = demanda.slice(0, 20000);
      const leiPre = String(pre.lei || '').trim();
      if (/^https?:\/\/\S+$/i.test(leiPre) && leiPre.length <= 2000) { $('cpLei').value = leiPre; copPlano.lei = null; $('cpLeiSel').textContent = ''; }
      if (pre.carta && !$('cpCartaBusca').value.trim()) { $('cpCartaBusca').value = String(pre.carta).slice(0, 120); copPlanoCartaBuscar(); }
      const tem = copPlanoValido(copPlano.plano);
      $('cpNovo').open = !tem || !!pre.demanda;
      $('cpStatus').textContent = tem ? '' : (cliente.chave ? 'Contratante: ' + cliente.chave + '.' : '');
      copPlanoOcupado(copPlano.gerando);
      copPlanoPintar();
      $('copPlanoModal').classList.add('on');
      (tem && !pre.demanda ? $('cpAjuste') : pre.nome ? $('cpDemanda') : $('cpNome')).focus();
    }
    // Fecha o planejamento.
    function fecharPlanoModal() { $('copPlanoModal').classList.remove('on'); }
    // Trava a tela durante a geração.
    function copPlanoOcupado(sim) {
      copPlano.gerando = !!sim;
      $('cpGerar').disabled = !!sim;
      $('cpAjustar').disabled = !!sim;
    }

    // Lista os anexos de levantamento.
    function copPlanoPintarArquivos() {
      const lista = $('cpArqLista');
      lista.textContent = '';
      copPlano.docs.forEach((d, i) => {
        const linha = document.createElement('div');
        linha.style.cssText = 'display:flex;gap:8px;align-items:center;padding:2px 0';
        const nome = document.createElement('span');
        nome.textContent = `✓ ${d.nome} — ${d.texto.length.toLocaleString('pt-BR')} caracteres`;
        const rem = document.createElement('button');
        rem.type = 'button'; rem.className = 'btn-s'; rem.textContent = 'Remover';
        rem.style.cssText = 'padding:1px 8px;font-size:11px';
        rem.setAttribute('aria-label', 'Remover ' + d.nome);
        rem.onclick = () => { copPlano.docs.splice(i, 1); copPlanoPintarArquivos(); };
        linha.append(nome, rem);
        lista.appendChild(linha);
      });
    }

    // Lê o texto de um anexo.
    function copPlanoLerUm(file) {
      return new Promise((resolve, reject) => {
        if (file.size > 8 * 1024 * 1024) return reject(new Error(`"${file.name}" passa de 8 MB.`));
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        const reader = new FileReader();
        reader.onerror = () => reject(new Error(`não consegui ler "${file.name}".`));
        if (['pdf', 'docx'].includes(ext)) {
          reader.onload = async () => {
            try {
              const bytes = new Uint8Array(reader.result);
              let bin = '';
              for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
              const tok = localStorage.getItem(SIGA_TOKEN_KEY);
              const r = await fetch(SIGA_API + '/api/extrair-doc', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
                body: JSON.stringify({ nome: file.name, base64: btoa(bin) }),
              });
              const d = await r.json().catch(() => ({}));
              if (!r.ok) throw new Error(`"${file.name}": ` + (d.error || 'HTTP ' + r.status));
              resolve({ nome: file.name, texto: String(d.texto || '') });
            } catch (e) { reject(e); }
          };
          reader.readAsArrayBuffer(file);
          return;
        }
        reader.onload = () => {
          const t = String(reader.result || '');
          if (/\uFFFD/.test(t.slice(0, 2000))) return reject(new Error(`"${file.name}" não é texto legível.`));
          resolve({ nome: file.name, texto: t.slice(0, 12000) });
        };
        reader.readAsText(file);
      });
    }

    // Lê os anexos escolhidos.
    async function copPlanoLerArquivos(input) {
      const arquivos = Array.from(input.files || []);
      input.value = '';
      if (!arquivos.length) return;
      const vagas = 6 - copPlano.docs.length;
      if (vagas <= 0) { $('cpStatus').textContent = 'Limite de 6 documentos. Remova um para anexar outro.'; return; }
      const avisos = [];
      if (arquivos.length > vagas) avisos.push(`Só couberam ${vagas} de ${arquivos.length} arquivos (máx. 6).`);
      $('cpStatus').textContent = 'Lendo os documentos…';
      for (const f of arquivos.slice(0, vagas)) {
        try {
          const d = await copPlanoLerUm(f);
          if (d.texto.trim()) copPlano.docs.push(d); else avisos.push(`"${f.name}" não tem texto extraível.`);
        } catch (e) { avisos.push(e.message); }
      }
      copPlanoPintarArquivos();
      $('cpStatus').textContent = avisos.length ? avisos.join(' ') : 'Documentos prontos.';
    }

    // Extrai o JSON da resposta da IA.
    function copPlanoExtrairJson(txt) {
      let t = String(txt || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      const ini = t.indexOf('{'), fim = t.lastIndexOf('}');
      if (ini < 0 || fim <= ini) return null;
      try { return JSON.parse(t.slice(ini, fim + 1)); } catch (_) { return null; }
    }

    // Baixa um arquivo gerado.
    function copPlanoBaixar(blob, nome) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = nome;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    // Método de planejamento (skill).
    async function copPlanoMetodo() {
      let metodo = '';
      try { const doc = await copBaixarDoc('skills', 'planejamento-de-implantacao'); metodo = String((doc && doc.corpo) || ''); } catch (_) { metodo = ''; }
      return (metodo.trim() ? metodo : '- ' + COP_PLANO_METODO_PISO).slice(0, 9000);
    }
    // Instruções da IA para o planejamento.
    function copPlanoSistema(metodo) {
      return 'Você é a Ísis, especialista em implantação de serviços no ACTO (plataforma de governo digital). Monte o PLANEJAMENTO DE IMPLANTAÇÃO '
        + 'da demanda: arquitetura (divisão em serviços, serviços BD/domínios, integrações, agrupamentos), EAP com cronograma, e o plano de '
        + 'configuração de cada serviço (etapas com executores, regras e encaminhamentos; abas e campos do formulário). '
        + 'Escreva em português formal de documento técnico, frases objetivas. Use só o que a demanda, os documentos e a conversa sustentam; '
        + 'o que faltar vai em "pendencias" como pergunta aos gestores — não invente prazos, nomes de pessoas ou números. '
        + 'Se vier a LEI MUNICIPAL do programa, ela é a base legal: público, requisitos, documentos, prazos e competências que ela define prevalecem '
        + 'sobre suposições — cite os artigos na contextualização e nas regras. Se vier uma CARTA DE SERVIÇO de referência, aproveite requisitos, '
        + 'documentos, prazos, etapas e canais dela; divergência entre carta e lei vira pendência. '
        + 'Responda SOMENTE com um JSON válido no contrato abaixo, sem cercas de código e sem texto antes ou depois.\n\n'
        + 'MÉTODO:\n' + metodo + '\n\nCONTRATO JSON:\n' + COP_PLANO_CONTRATO;
    }

    // Documento sempre a partir do plano ABERTO (com os ajustes): o .docx é
    // uma foto dele, não um arquivo guardado. `formato: 'pacote'` traz o .zip
    // com o documento, o BPMN editável e o protótipo de cada serviço.
    async function copPlanoBaixarDoc(formato) {
      const pacote = formato === 'pacote';
      const st = $('cpStatus');
      if (!copPlanoValido(copPlano.plano)) { st.textContent = 'Não há plano aberto.'; return false; }
      if (copPlano.baixando) return false;
      copPlano.baixando = true;
      $('cpBaixar').disabled = true;
      $('cpBaixarPacote').disabled = true;
      st.textContent = pacote ? 'Montando o pacote com documento, BPMN e protótipos…' : 'Montando o documento Word com BPMN e protótipos…';
      try {
        const m = copPlano.meta || copPlanoMetaLimpa({});
        const resp = await fetch(SIGA_API + '/api/siga/isis/planejamento', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (localStorage.getItem(SIGA_TOKEN_KEY) || '') },
          body: JSON.stringify({ plano: copPlanoSemEstado(copPlano.plano), meta: m, formato: pacote ? 'pacote' : 'docx' }),
        });
        if (!resp.ok) {
          const d = await resp.json().catch(() => ({}));
          throw new Error(d.error || ('HTTP ' + resp.status));
        }
        const blob = await resp.blob();
        const cd = resp.headers.get('content-disposition') || '';
        let arquivo = pacote ? 'PLANO_PG.zip' : 'PLANO_PG.docx';
        const mm = cd.match(/filename\*=UTF-8''([^;]+)/i);
        if (mm) { try { arquivo = decodeURIComponent(mm[1]); } catch (_) { /* mantém o padrão */ } }
        copPlanoBaixar(blob, arquivo);
        st.textContent = `Pronto: "${arquivo}" (${copPlanoVersao()}) baixado.`;
        return arquivo;
      } catch (e) {
        st.textContent = (pacote ? 'Não consegui montar o pacote: ' : 'Não consegui montar o documento: ') + e.message;
        return false;
      } finally {
        copPlano.baixando = false;
        $('cpBaixar').disabled = false;
        $('cpBaixarPacote').disabled = false;
      }
    }

    // Carta de serviço de referência: mesma busca do rascunho de fluxo
    // (PesquisarServicoFilho traz serviço com e sem fluxo) e mesmo extrator.
    let copPlanoCartaTimer = null;
    let copPlanoCartaSeq = 0;
    // Busca cartas de serviço (com espera).
    function copPlanoCartaBuscar() {
      clearTimeout(copPlanoCartaTimer);
      copPlano.carta = null;
      $('cpCartaSel').textContent = '';
      copPlanoCartaTimer = setTimeout(copPlanoCartaBuscarAgora, 300);
    }
    // Consulta serviços para a carta.
    async function copPlanoCartaBuscarAgora() {
      const q = $('cpCartaBusca').value.trim();
      const cx = $('cpCartaLista');
      const seq = ++copPlanoCartaSeq;
      if (q.length < 2) { cx.style.display = 'none'; return; }
      cx.style.display = '';
      cx.innerHTML = '<div style="padding:8px;font-size:12px;color:var(--t3)">Buscando…</div>';
      try {
        const r = await fetchRetry(ACTO + '/api/Catalogo/PesquisarServicoFilho?nome=' + encodeURIComponent(q));
        const lista = (r.ok ? extrairArray(await r.json()) : []).slice(0, 60);
        if (seq !== copPlanoCartaSeq) return;
        copPlano.cartas = lista;
        cx.innerHTML = lista.length
          ? lista.map((s, i) => `<button type="button" onclick="copPlanoCartaEscolher(${i})"
              style="display:block;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--bd);padding:7px 10px;font-size:12px;cursor:pointer;color:inherit"
              onmouseover="this.style.background='var(--bg)'" onmouseout="this.style.background=''" onfocus="this.style.background='var(--bg)'" onblur="this.style.background=''">
              ${esc(s.nome || s.descricao || '?')}<span style="color:var(--t3);font-family:monospace"> ${esc(String(s.codCatalogo || ''))}</span></button>`).join('')
          : '<div style="padding:8px;font-size:12px;color:var(--t3)">Nenhum serviço encontrado.</div>';
      } catch (e) {
        if (seq !== copPlanoCartaSeq) return;
        cx.innerHTML = '<div style="padding:8px;font-size:12px;color:var(--danger)">Não consegui pesquisar: ' + esc(e.message) + '</div>';
      }
    }
    // Escolhe a carta de referência.
    async function copPlanoCartaEscolher(i) {
      const s = copPlano.cartas[i];
      if (!s) return;
      const seq = ++copPlanoCartaSeq;
      $('cpCartaLista').style.display = 'none';
      $('cpCartaBusca').value = s.nome || '';
      const sel = $('cpCartaSel');
      sel.textContent = 'Carregando a carta…';
      copPlano.carta = { nome: String(s.nome || ''), codCatalogo: s.codCatalogo, texto: '', carregando: true };
      try {
        const cliente = paramClientes[activeClientIdx];
        const codCliente = (cliente && (cliente.valor || cliente.id)) || '';
        const r = await fetchRetry(ACTO + '/api/CartaServico/ObterCartaServico?codCatalogo='
          + encodeURIComponent(s.codCatalogo) + '&codCliente=' + encodeURIComponent(codCliente));
        const d = r.ok ? await r.json().catch(() => ({})) : {};
        if (seq !== copPlanoCartaSeq) return;
        const texto = iaExtrairTextoCarta(d && d.data !== undefined ? d.data : d);
        copPlano.carta = { nome: String(s.nome || ''), codCatalogo: s.codCatalogo, texto };
        sel.textContent = texto
          ? `✓ Carta carregada (${texto.length.toLocaleString('pt-BR')} caracteres) — entra como referência.`
          : 'Serviço selecionado, mas a carta está vazia no ACTO — só o nome entra como referência.';
      } catch (e) {
        if (seq !== copPlanoCartaSeq) return;
        copPlano.carta = { nome: String(s.nome || ''), codCatalogo: s.codCatalogo, texto: '' };
        sel.textContent = 'Não consegui ler a carta (' + e.message + ') — só o nome entra como referência.';
      }
    }

    // Lê a lei pelo hub (o navegador não acessa site de terceiro). Guarda o
    // resultado por URL para não reler a cada geração.
    async function copPlanoLerLei(url) {
      if (copPlano.lei && copPlano.lei.url === url) return copPlano.lei;
      const sel = $('cpLeiSel');
      sel.textContent = 'Lendo a lei…';
      try {
        const r = await fetch(SIGA_API + '/api/siga/isis/lei', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (localStorage.getItem(SIGA_TOKEN_KEY) || '') },
          body: JSON.stringify({ url }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        copPlano.lei = { url, titulo: String(d.titulo || ''), texto: String(d.texto || ''), truncado: !!d.truncado };
        sel.textContent = `✓ Lei lida (${copPlano.lei.texto.length.toLocaleString('pt-BR')} caracteres${d.truncado ? ', início do texto' : ''}).`;
      } catch (e) {
        copPlano.lei = { url, titulo: '', texto: '', erro: e.message };
        sel.textContent = e.message + ' O link entra só como referência.';
      }
      return copPlano.lei;
    }

    // Gera o plano de implantação com a IA.
    async function copPlanoGerar() {
      if (copPlano.gerando) return;
      const st = $('cpStatus');
      if (!cop.conectado) { st.textContent = copMsgConecteAntes('gerar o planejamento'); return; }
      const nome = $('cpNome').value.trim();
      const demanda = $('cpDemanda').value.trim();
      if (!demanda && !copPlano.docs.length && !$('cpLei').value.trim() && !(copPlano.carta && copPlano.carta.nome)) { st.textContent = 'Descreva a demanda, anexe um documento de levantamento ou informe a carta/lei de referência.'; $('cpDemanda').focus(); return; }
      if (copPlanoValido(copPlano.plano) && !await confirmarAsync('Gerar um planejamento novo substitui o plano aberto ('
        + String((copPlano.plano.programa && copPlano.plano.programa.nome) || 'sem nome').slice(0, 80)
        + '). Use "Salvar .json" antes se quiser guardá-lo.', 'Substituir o plano')) return;
      const cliente = paramClientes[activeClientIdx] || {};
      const leiUrl = $('cpLei').value.trim();
      if (leiUrl && !/^https?:\/\/\S+$/i.test(leiUrl)) { st.textContent = 'O link da lei precisa começar com http:// ou https://.'; $('cpLei').focus(); return; }
      if (copPlano.carta && copPlano.carta.carregando) { st.textContent = 'Espere a carta de serviço terminar de carregar.'; return; }
      const carta = copPlano.carta && copPlano.carta.nome === $('cpCartaBusca').value.trim() ? copPlano.carta : null;
      const meta = copPlanoMetaLimpa({
        cliente: cliente.chave || '',
        carta: carta ? carta.nome : '',
        lei: leiUrl,
        demanda,
        fontes: copPlano.docs.map(d => d.nome),
        criadoEm: copPlanoHoje(),
        criadoPor: cop.login || '',
      });
      copPlanoOcupado(true);
      st.textContent = 'Carregando o método de planejamento…';
      try {
        const metodo = await copPlanoMetodo();
        if (leiUrl) st.textContent = 'Lendo a lei municipal…';
        const lei = leiUrl ? await copPlanoLerLei(leiUrl) : null;
        if (lei && lei.titulo) meta.leiTitulo = lei.titulo.slice(0, 200);
        // Orçamento de entrada: documentos repartidos em ~60 mil caracteres.
        const porDoc = copPlano.docs.length ? Math.floor(60000 / copPlano.docs.length) : 0;
        const docs = copPlano.docs.map(d => `### DOCUMENTO: ${d.nome}\n${d.texto.slice(0, porDoc)}`).join('\n\n');
        const conversa = $('cpUsarConversa').checked
          ? (cop.turnos || []).slice(-12).map(t => `${t.role === 'user' ? 'USUÁRIO' : 'ÍSIS'}: ${String(t.content || '').slice(0, 2000)}`).join('\n')
          : '';
        const usuario = [
          `CONTRATANTE: ${meta.cliente || 'não informado'}`,
          nome ? `NOME DO PROGRAMA: ${nome}` : 'NOME DO PROGRAMA: proponha um nome curto',
          lei ? (lei.texto
            ? `LEI MUNICIPAL DO PROGRAMA (${lei.url})${lei.titulo ? ' — ' + lei.titulo : ''}${lei.truncado ? ' [trecho inicial]' : ''}:\n${lei.texto.slice(0, 25000)}`
            : `LEI MUNICIPAL DO PROGRAMA: ${lei.url} (o texto não pôde ser lido; cite-a como base legal e registre em "pendencias" a conferência dos artigos aplicáveis)`) : '',
          carta ? (carta.texto
            ? `CARTA DE SERVIÇO DE REFERÊNCIA — ${carta.nome}:\n${carta.texto.slice(0, 15000)}`
            : `CARTA DE SERVIÇO DE REFERÊNCIA: ${carta.nome} (carta vazia no ACTO)`) : '',
          `DEMANDA:\n${demanda || '(ver documentos)'}`,
          docs ? `DOCUMENTOS DE LEVANTAMENTO:\n${docs}` : '',
          conversa ? `CONVERSA RECENTE NO CHAT:\n${conversa}` : '',
        ].filter(Boolean).join('\n\n');
        st.textContent = 'A Ísis está planejando a implantação… (pode levar alguns minutos)';
        const r = await copChamarModelo({
          model: cop.modelo,
          messages: [{ role: 'system', content: copPlanoSistema(metodo) }, { role: 'user', content: usuario }],
        }, txt => { st.textContent = `A Ísis está planejando a implantação… ${Math.round(txt.length / 1024)} KB recebidos.`; });
        if (!r.ok) {
          if (r.status === 401) { cop.conectado = false; copPintarConexao(false); }
          throw new Error((r.d && r.d.error) || ('HTTP ' + r.status));
        }
        const plano = copPlanoExtrairJson(r.d.text);
        if (!copPlanoValido(plano)) {
          throw new Error(r.d.cortado
            ? 'a resposta foi cortada antes do fim (plano grande demais para o modelo). Reduza a demanda, anexe menos documentos ou escolha um modelo com mais saída.'
            : 'a resposta não veio no formato do plano. Tente gerar de novo.');
        }
        plano.programa = (plano.programa && typeof plano.programa === 'object') ? plano.programa : {};
        if (nome) plano.programa.nome = nome;
        copPlano.plano = plano;
        copPlano.meta = meta;
        const salvo = copPlanoSalvar();
        copPlanoPintar();
        $('cpNovo').open = false;
        const arquivo = await copPlanoBaixarDoc();
        const servicos = plano.servicos;
        const pend = Array.isArray(plano.pendencias) ? plano.pendencias.length : 0;
        if (!salvo) st.textContent += ' O plano é grande demais para guardar neste navegador — use "Salvar .json".';
        copBolha('Ísis', `Planejamento gerado${arquivo ? ' e baixado: ' + arquivo : ''}.\n`
          + (servicos.length ? `Serviços propostos (${servicos.length}):\n` + servicos.slice(0, 30).map(s => `• ${String((s && s.nome) || '').slice(0, 120)}${s && s.tipo ? ' — ' + String(s.tipo).slice(0, 20) : ''}`).join('\n') : 'Nenhum serviço foi proposto — revise a demanda.')
          + (pend ? `\n${pend} pendência(s) para confirmar com os gestores estão no anexo do documento.` : '')
          + '\nNa janela "Planejar" você ajusta o plano e pede a implantação de cada serviço. Nada foi criado no ACTO.', 'cop-msg-nota');
      } catch (e) {
        st.textContent = 'Não consegui gerar o planejamento: ' + e.message;
      } finally {
        copPlanoOcupado(false);
      }
    }

    // Ajuste em linguagem natural: a Ísis devolve o plano INTEIRO já ajustado
    // (mesmo contrato), e cada ajuste vira uma revisão V.10x no documento.
    async function copPlanoAjustar(instrucaoExterna) {
      const st = $('cpStatus');
      if (copPlano.gerando) { st.textContent = 'Espere a Ísis terminar o que está fazendo no plano.'; return false; }
      if (!copPlanoValido(copPlano.plano)) { st.textContent = 'Gere ou abra um plano antes de pedir ajuste.'; return false; }
      if (!cop.conectado) { st.textContent = copMsgConecteAntes('pedir ajuste'); return false; }
      const instrucao = String(instrucaoExterna || $('cpAjuste').value || '').trim().slice(0, 4000);
      if (!instrucao) { st.textContent = 'Descreva o ajuste que você quer no plano.'; $('cpAjuste').focus(); return false; }
      const atual = copPlanoSemEstado(copPlano.plano);
      const json = JSON.stringify(atual);
      if (json.length > 150000) {
        st.textContent = 'O plano está grande demais para ajuste pela Ísis. Edite pelo JSON ou divida o programa em planos menores.';
        return false;
      }
      copPlanoOcupado(true);
      st.textContent = 'A Ísis está ajustando o plano…';
      try {
        const metodo = await copPlanoMetodo();
        const r = await copChamarModelo({
          model: cop.modelo,
          messages: [
            { role: 'system', content: copPlanoSistema(metodo)
              + '\n\nAJUSTE: você recebe o PLANO ATUAL e um pedido de ajuste. Devolva o plano COMPLETO já ajustado, no mesmo contrato, '
              + 'mudando só o que o pedido exige e mantendo todo o resto igual (nomes, textos, ordem). Se o ajuste afetar outras partes '
              + '(EAP, arquitetura, agrupamentos), atualize-as também. Se o pedido não couber no plano, devolva-o sem mudanças e registre a dúvida em "pendencias".' },
            { role: 'user', content: 'PLANO ATUAL:\n' + json + '\n\nAJUSTE PEDIDO:\n' + instrucao },
          ],
        }, txt => { st.textContent = `A Ísis está ajustando o plano… ${Math.round(txt.length / 1024)} KB recebidos.`; });
        if (!r.ok) {
          if (r.status === 401) { cop.conectado = false; copPintarConexao(false); }
          throw new Error((r.d && r.d.error) || ('HTTP ' + r.status));
        }
        const novo = copPlanoExtrairJson(r.d.text);
        if (!copPlanoValido(novo)) {
          throw new Error(r.d.cortado ? 'a resposta foi cortada antes do fim (plano grande demais para o modelo).'
            : 'a resposta não veio no formato do plano.');
        }
        const antes = atual.servicos.map(s => String((s && s.nome) || ''));
        const depois = novo.servicos.map(s => String((s && s.nome) || ''));
        copPlanoReaplicarEstado(novo, copPlano.plano);
        copPlano.plano = novo;
        copPlanoRevisao(instrucao, false);
        const salvo = copPlanoSalvar();
        $('cpAjuste').value = '';
        copPlanoPintar();
        const entrou = depois.filter(n => !antes.includes(n)), saiu = antes.filter(n => !depois.includes(n));
        const resumo = `Plano ajustado (${copPlanoVersao()}).`
          + (entrou.length ? ` Entrou: ${entrou.join(', ').slice(0, 300)}.` : '')
          + (saiu.length ? ` Saiu: ${saiu.join(', ').slice(0, 300)}.` : '')
          + ' Clique em "Baixar documento" para a nova versão.'
          + (salvo ? '' : ' O plano ficou grande demais para guardar neste navegador — use "Salvar .json".');
        st.textContent = resumo;
        copBolha('Ísis', resumo, 'cop-msg-nota');
        return true;
      } catch (e) {
        const msg = 'Não consegui ajustar: ' + e.message + ' O plano anterior foi mantido.';
        st.textContent = msg;
        if (!$('copPlanoModal').classList.contains('on')) copErro(msg);
        return false;
      } finally {
        copPlanoOcupado(false);
      }
    }

    // Aplica o JSON editado.
    function copPlanoAplicarJson() {
      const st = $('cpStatus');
      const bruto = $('cpJson').value;
      if (bruto.length > 400000) { st.textContent = 'JSON grande demais (máx. 400 mil caracteres).'; return; }
      let novo;
      try { novo = JSON.parse(bruto); } catch (e) { st.textContent = 'JSON inválido: ' + e.message; return; }
      if (!copPlanoValido(novo)) { st.textContent = 'O JSON precisa ser um objeto com a lista "servicos".'; return; }
      copPlanoReaplicarEstado(novo, copPlano.plano);
      copPlano.plano = novo;
      copPlanoAlterado('edição direta do plano');
      copPlanoPintar();
      st.textContent = 'JSON aplicado ao plano.';
    }

    // Descarta o plano aberto.
    async function copPlanoDescartar() {
      if (!copPlano.plano) return;
      if (!await confirmarAsync('Descartar o plano aberto? Ele sai deste navegador; use "Salvar .json" antes se quiser guardá-lo.', 'Descartar plano')) return;
      copPlano.plano = null; copPlano.meta = null; copPlano.implantando = null;
      copPlanoSalvar();
      copPlanoPintar();
      $('cpNovo').open = true;
      $('cpStatus').textContent = 'Plano descartado.';
    }

    // Baixa o plano em JSON.
    function copPlanoExportar() {
      if (!copPlano.plano) return;
      const nome = String((copPlano.plano.programa && copPlano.plano.programa.nome) || 'planejamento')
        .replace(/[\\/:*?"<>|\u0000-\u001F]/g, '_').slice(0, 100);
      const blob = new Blob([JSON.stringify({ formato: 'siga-planejamento', versao: 1, plano: copPlano.plano, meta: copPlano.meta }, null, 2)],
        { type: 'application/json' });
      copPlanoBaixar(blob, `PLANO_PG ${nome} ${copPlanoVersao()}.json`);
      $('cpStatus').textContent = 'Plano salvo em .json — use "Abrir plano salvo" para continuar depois ou em outro computador.';
    }

    // Carrega um plano exportado.
    function copPlanoImportar(input) {
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      const st = $('cpStatus');
      if (file.size > 2 * 1024 * 1024) { st.textContent = 'Arquivo grande demais (máx. 2 MB).'; return; }
      const reader = new FileReader();
      reader.onerror = () => { st.textContent = 'Não consegui ler o arquivo.'; };
      reader.onload = async () => {
        let d;
        try { d = JSON.parse(String(reader.result || '')); } catch (e) { st.textContent = 'Não é um JSON válido: ' + e.message; return; }
        const plano = d && copPlanoValido(d.plano) ? d.plano : (copPlanoValido(d) ? d : null);
        if (!plano) { st.textContent = 'Esse arquivo não é um planejamento do SIGA (falta a lista "servicos").'; return; }
        if (copPlanoValido(copPlano.plano) && !await confirmarAsync('Abrir este arquivo substitui o plano aberto. Continuar?', 'Abrir plano salvo')) return;
        copPlano.plano = plano;
        copPlano.meta = copPlanoMetaLimpa(d && d.plano ? d.meta : {});
        copPlano.implantando = null;
        const salvo = copPlanoSalvar();
        copPlanoPintar();
        $('cpNovo').open = false;
        st.textContent = `Plano "${String((plano.programa && plano.programa.nome) || file.name).slice(0, 100)}" aberto (${copPlanoVersao()}).`
          + (salvo ? '' : ' Grande demais para guardar neste navegador — salve o .json de novo ao terminar.');
      };
      reader.readAsText(file);
    }

    // Acha um serviço do plano pelo nome.
    function copPlanoAcharServico(nome) {
      const servs = (copPlano.plano && copPlano.plano.servicos) || [];
      const alvo = norm(String(nome || '').trim());
      if (!alvo) throw new Error('Diga qual serviço do planejamento (campo "servico").');
      let i = servs.findIndex(s => s && norm(s.nome) === alvo);
      if (i < 0) {
        const parecidos = servs.map((s, k) => (s && norm(s.nome).includes(alvo) ? k : -1)).filter(k => k >= 0);
        if (parecidos.length === 1) i = parecidos[0];
        else throw new Error(`Não achei um único serviço "${nome}" no planejamento. Serviços: `
          + servs.map(s => `"${String((s && s.nome) || '').slice(0, 80)}"`).join(', '));
      }
      return i;
    }

    // Implantar = pedir à Ísis o PLANO DO FLUXO do serviço (skill
    // plano-de-fluxo) e abrir o rascunho de criação. É o mesmo caminho do
    // "Criar fluxo com IA": o usuário revisa, escolhe o serviço do catálogo e
    // cria — nada vai ao ACTO sem o clique dele.
    function copPlanoPrepararImplantacao(idx) {
      const p = copPlano.plano;
      const s = copPlanoValido(p) ? p.servicos[idx] : null;
      if (!s || typeof s !== 'object') throw new Error('Esse serviço não está no plano aberto.');
      if (COP_PLANO_SEM_FLUXO.has(s.tipo)) throw new Error(`"${s.nome}" é ${COP_PLANO_TIPOS[s.tipo]} — não vira fluxo; configure-o fora do rascunho.`);
      if (!cop.conectado) throw new Error(copMsgConecteAntes('implantar'));
      if (activeClientIdx < 0) throw new Error('Selecione o cliente onde o serviço será implantado.');
      if (copPlano.gerando) throw new Error('Espere o ajuste do planejamento terminar.');
      const prog = (p.programa && typeof p.programa === 'object') ? p.programa : {};
      const servico = copPlanoSemEstado({ servicos: [s] }).servicos[0];
      const arq = JSON.stringify((p.arquitetura && typeof p.arquitetura === 'object') ? p.arquitetura : {});
      const texto = `Implante no ACTO o serviço "${String(s.nome).slice(0, 200)}" do planejamento "${String(prog.nome || '').slice(0, 200)}". `
        + 'Siga a skill "plano-de-fluxo" (peça-a primeiro se ainda não a leu nesta conversa) e devolva o PLANO DO FLUXO completo '
        + '(objeto com "nome", "descricao", "etapas", "formularios", "acoes") para eu abrir o rascunho de criação. '
        + 'Use as etapas, regras, encaminhamentos (viram "acoes") e as abas/campos do formulário definidos abaixo; complete o que faltar '
        + 'pelas convenções da skill. Nos campos, o texto entre parênteses no fim é o TIPO (data, lista, anexo, sim/não, texto longo…) e "*" '
        + 'marca obrigatório — use-os para o tipo e a obrigatoriedade, não no nome do campo. Nome do fluxo em MAIÚSCULAS com "_". Executores (estruturas), alertas, cópias de campo e PDF são '
        + 'configurados depois de criado, com as skills próprias — não devolva nada disso agora.\n\n'
        + 'SERVIÇO NO PLANEJAMENTO (JSON):\n' + JSON.stringify(servico).slice(0, 20000)
        + '\n\nARQUITETURA DO PROGRAMA (domínios, integrações, agrupamentos):\n' + arq.slice(0, 6000);
      return { s, texto, rotulo: `Implantar o serviço "${String(s.nome).slice(0, 120)}" do planejamento` };
    }

    // Envia um serviço do plano para a criação de fluxo.
    async function copPlanoMandarImplantacao(ped) {
      const { s } = ped;
      // Rascunho de CRIAÇÃO: sem isto, um fluxo aberto antes em modo edição
      // receberia o plano como alteração do fluxo existente.
      iaModoEdicao = false; iaOrigem = null; iaEtapasFechadas = null; iaModoExterno = true; iaEditor.clipboard = null;
      iaPlano = null;
      $('iaModalTitle').textContent = '✨ Criar fluxo — ' + String(s.nome).slice(0, 80);
      $('iaBtnAlterar').style.display = 'none';
      $('iaServicoWrap').style.display = '';
      // Pré-filtra os serviços livres pelo começo do nome; sem resultado, a
      // lista volta inteira quando o rascunho abrir.
      $('iaServBusca').value = String(s.nome || '').split(/\s[–—-]\s|\(/)[0].trim().slice(0, 60);
      // Se nenhum serviço livre casar, o rascunho oferece criar este no catálogo.
      catModoServico('ia', 'existente');
      iaSvPlanejado = { nome: String(s.nome || '').slice(0, 200), descricao: String(s.contextualizacao || s.publico || '').slice(0, 2000) };
      iaCarregarBase();
      copPlano.implantando = { nome: s.nome, desde: Date.now() };
      s.implantacao = { situacao: 'rascunho', em: copPlanoAgora() };
      copPlanoSalvar();
      copPlanoPintar();
      fecharPlanoModal();
      if (!copAberto()) await copAbrir();
      for (let i = 0; cop.ocupado && i < 100; i++) await pausa(100);
      if (cop.ocupado) { copErro('A Ísis ainda está respondendo outro pedido. Peça a implantação de novo em instantes.'); return; }
      copConsultasSeguidas = 0;
      copConsultasFeitas.clear();
      copMandar(ped.texto, ped.rotulo, 'p1');
    }

    // Botão de implantar um serviço do plano.
    async function copPlanoImplantarClique(idx) {
      try { await copPlanoMandarImplantacao(copPlanoPrepararImplantacao(idx)); }
      catch (e) { $('cpStatus').textContent = 'Não consegui pedir a implantação: ' + e.message; }
    }

    // Chamado por iaExecutarPlano quando o fluxo nasce no ACTO: marca o serviço
    // do planejamento que originou o rascunho (se foi ele).
    function copPlanoMarcarCriado(codFluxo) {
      const alvo = copPlano.implantando;
      copPlano.implantando = null;
      if (!alvo || Date.now() - alvo.desde > 6 * 3600000 || !copPlanoValido(copPlano.plano)) return;
      const s = copPlano.plano.servicos.find(x => x && x.nome === alvo.nome);
      if (!s) return;
      s.implantacao = { situacao: 'criado', codFluxo: codFluxo || '?', em: copPlanoAgora() };
      copPlanoSalvar();
      copBolha('Ísis', `Marquei "${s.nome}" como implantado no planejamento (fluxo ${codFluxo || '?'}). `
        + 'Agora dá para configurar executores, alertas, cópias e PDF do fluxo, etapa por etapa.', 'cop-msg-nota');
    }

    // Ponto único de despacho: nunca aplica nada sozinho, só relata o que
    // preparou (ou o que deu errado) na bolha do chat.
    async function copExecutarAcao(obj) {
      if (!copAberto()) copAbrir();
      const executar = COP_ACOES[obj.acao];
      if (!executar) {
        copErro(`Ação "${obj.acao}" não é reconhecida. Nada foi alterado.`);
        return;
      }
      const encerrarAviso = COP_ACOES_ARQUIVO.has(obj.acao) ? copAvisarProgresso('Gerando arquivo') : null;
      try {
        // tudo o que a ação disparar contra o ACTO sai marcado como da IA (cerca)
        const msg = await iaComOrigem(() => executar(obj));
        copEnsinarPasso('isis', 'Ísis executou ' + JSON.stringify(obj).slice(0, 300));
        copBolha('Ísis', msg || 'Ação preparada. Revise e confirme antes de salvar.', 'cop-msg-nota');
        copFalarFim();
      } catch (e) {
        copErro('Não consegui preparar essa ação: ' + e.message);
      } finally {
        if (encerrarAviso) encerrarAviso();
      }
    }

    // Texto completo que vai para a área de transferência. O prompt base entra
    // só na primeira vez de cada conversa: repetir 6 mil caracteres de regras a
    // cada ajuste faria o usuário colar um paredão por pedido.
    function copMontarPedido(texto, forcarBase) {
      const base = copSistemaDoDestino();
      if (forcarBase || !cop.baseCopiada) return base + '\n\n' + (texto || '');
      return 'Lembrete: responda de novo só com o JSON combinado, sem texto em volta.\n\n' + texto;
    }

    // Endereço do chat na web do GHE. `cop.host` vem do `/status`; sem ele o
    // padrão da Eicon já é o certo para quem usa este Editor.
    function copChatUrl() {
      const padrao = 'https://' + (cop.host || 'eicon.ghe.com') + '/copilot';
      try {
        const salvo = localStorage.getItem(COP_CHAT_KEY);
        // Só http(s): um `javascript:` guardado aqui rodaria no contexto do
        // Editor no primeiro clique em "Abrir o chat ao lado".
        if (salvo) {
          const p = new URL(salvo);
          if (p.protocol === 'https:' || p.protocol === 'http:') return salvo;
        }
      } catch (_) { /* modo privado ou URL inválida — cai no padrão */ }
      return padrao;
    }

    // Abre o chat numa janela na metade DIREITA da tela, para o Editor (à
    // esquerda) e a conversa ficarem visíveis ao mesmo tempo — que é o ponto de
    // trabalhar copiando e colando. Reaproveita a mesma janela: um `window.open`
    // por pedido encheria a área de trabalho de abas iguais.
    function copAbrirChat() {
      const larguraTela = (window.screen && window.screen.availWidth) || 1280;
      const alturaTela = (window.screen && window.screen.availHeight) || 800;
      const esquerda = Math.round((window.screen && window.screen.availLeft || 0) + larguraTela / 2);
      const topo = Math.round((window.screen && window.screen.availTop) || 0);
      const feats = 'width=' + Math.round(larguraTela / 2)
        + ',height=' + alturaTela + ',left=' + esquerda + ',top=' + topo;
      // `noopener` NÃO entra nas features: com ele o `window.open` devolve
      // `null` SEMPRE, inclusive quando a janela abre — e o aviso de "pop-up
      // bloqueado" apareceria em toda abertura bem-sucedida, ensinando o
      // usuário a desconfiar do caminho que funcionou. A proteção continua:
      // zerar `opener` logo aqui tira a referência antes de a página aberta
      // rodar qualquer script, que é o que `noopener` faria.
      // MANUTENÇÃO: o `w.opener = null` abaixo PRECISA continuar síncrono, na
      // mesma tarefa deste `window.open`. A janela volta ainda em `about:blank`
      // e só navega numa tarefa seguinte; basta um `await` entre as duas linhas
      // para a página de destino passar a enxergar o `opener` e a proteção
      // virar ficção.
      // Nome fixo em vez de `_blank`: um pedido por janela encheria a área de
      // trabalho de cópias do mesmo chat.
      const w = window.open(copChatUrl(), 'copilotEiconChat', feats);
      if (!w) {
        copNota('O navegador bloqueou a janela do chat. Libere o pop-up deste site, ou abra ' + copChatUrl() + ' à mão.');
        return;
      }
      try { w.opener = null; } catch (_) { /* já navegou para outra origem */ }
      try { w.focus(); } catch (_) { /* o navegador pode recusar o foco */ }
    }

    // Copiar sem depender de permissão: `navigator.clipboard` exige contexto
    // seguro e pode ser negado. O `execCommand` sobre um textarea é o caminho
    // que ainda funciona em tudo — e, se os dois falharem, o texto continua
    // visível em "Ver o texto exato", de onde dá para copiar à mão.
    async function copParaAreaTransferencia(texto) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
          await navigator.clipboard.writeText(texto);
          return true;
        }
      } catch (_) { /* cai no plano B */ }
      // `finally` no `removeChild`: se `select()`/`execCommand` lançar depois do
      // `appendChild`, o textarea ficaria órfão no `<body>` — um por falha.
      let ta = null;
      try {
        ta = document.createElement('textarea');
        ta.value = texto;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        return document.execCommand('copy');
      } catch (_) { return false; }
      finally { if (ta && ta.parentNode) ta.parentNode.removeChild(ta); }
    }

    // Deixa o pedido à vista mesmo quando a cópia falha — sem isso, "não
    // consegui copiar" seria um beco sem saída.
    function copMostrarPedido(texto) {
      $('copPedido').value = texto;
      $('copPedidoDet').style.display = '';
    }

    // Copia as instruções para o modo manual.
    async function copCopiarBase() {
      const base = copSistemaDoDestino();
      copMostrarPedido(base);
      const ok = await copParaAreaTransferencia(base);
      // Só marca como copiada quando FOI copiada: senão os pedidos seguintes
      // sairiam curtos ("responda só com o JSON") para um chat que nunca leu as
      // regras — e o Copilot responderia em prosa.
      if (ok) cop.baseCopiada = true;
      copNota(ok
        ? 'Prompt base copiado. Cole no chat do Copilot antes do seu pedido.'
        : 'Não consegui copiar sozinho — o prompt base está em “Ver o texto exato” aqui embaixo; selecione e copie.');
      return ok;
    }

    // Copiar de novo, agora DENTRO de um clique. É a rede de segurança do caso
    // real: o pedido do modal é montado depois de esperas de rede, e sem gesto
    // do usuário o navegador pode recusar a área de transferência.
    async function copCopiarPedido() {
      const texto = $('copPedido').value;
      if (!texto) { copErro('Ainda não há pedido preparado. Escreva o que você quer e clique em “Copiar pedido e abrir o chat”.'); return; }
      const ok = await copParaAreaTransferencia(texto);
      copNota(ok ? 'Pedido copiado de novo.'
        : 'Não consegui copiar — selecione o texto em “Ver o texto exato” e copie com Ctrl+C.');
    }

    // Atalho de envio no modo manual.
    function copTeclaManual(ev) {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); copEnviarManual(); }
    }

