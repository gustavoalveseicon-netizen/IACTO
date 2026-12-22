import { jsPDF } from 'jspdf';

const MARGEM = 16;
const LARGURA = 297;
const ALTURA = 210;
const LARGURA_CONTEUDO = LARGURA - MARGEM * 2;
const ESCALA_PX_MM = 25.4 / 96;

function texto(valor) {
  return String(valor ?? '').replace(/→/g, '->').replace(/\s+/g, ' ').trim();
}

function nomeArquivo(valor) {
  return texto(valor).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'processo';
}

function entregarPdf(pdf, arquivo, janela) {
  if (janela && !janela.closed) {
    const url = URL.createObjectURL(pdf.output('blob'));
    janela.location.replace(url);
    const timer = setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
    timer?.unref?.();
    return true;
  }
  pdf.save(arquivo);
  return false;
}

function cabecalho(pdf, titulo, resultado, paginaNova = false) {
  if (paginaNova) pdf.addPage('a4', 'landscape');
  pdf.setFillColor(16, 43, 74);
  pdf.rect(0, 0, LARGURA, 31, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.text(titulo, MARGEM, 14);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.text(texto(resultado.nome), MARGEM, 23);
  pdf.setTextColor(32, 45, 61);
  pdf.setFontSize(10);
  return 42;
}

function paragrafo(pdf, conteudo, x, y, largura, { tamanho = 9, alturaLinha = 4.5, peso = 'normal' } = {}) {
  const valor = texto(conteudo);
  if (!valor) return y;
  pdf.setFont('helvetica', peso);
  pdf.setFontSize(tamanho);
  let linhas = pdf.splitTextToSize(valor, largura);
  while (linhas.length) {
    if (y > ALTURA - 17) {
      pdf.addPage('a4', 'landscape');
      y = 18;
    }
    const capacidade = Math.max(1, Math.floor((ALTURA - 17 - y) / alturaLinha));
    const bloco = linhas.slice(0, capacidade);
    pdf.text(bloco, x, y);
    linhas = linhas.slice(bloco.length);
    y += bloco.length * alturaLinha;
    if (linhas.length) {
      pdf.addPage('a4', 'landscape');
      y = 18;
    }
  }
  return y;
}

function tituloSecao(pdf, valor, y) {
  if (y > ALTURA - 17) {
    pdf.addPage('a4', 'landscape');
    y = 18;
  }
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(16, 43, 74);
  pdf.text(valor, MARGEM, y);
  pdf.setDrawColor(220, 228, 237);
  pdf.line(MARGEM, y + 2, LARGURA - MARGEM, y + 2);
  pdf.setTextColor(32, 45, 61);
  return y + 9;
}

function rodape(pdf, paginasSemRodape = new Set()) {
  const paginas = pdf.internal.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    if (paginasSemRodape.has(pagina)) continue;
    pdf.setPage(pagina);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(110, 122, 136);
    const largura = pdf.internal.pageSize.getWidth();
    const altura = pdf.internal.pageSize.getHeight();
    pdf.text(`Gerado pelo IACTO React · ${pagina}/${paginas}`, largura - MARGEM, altura - 9, { align: 'right' });
  }
}

function detalhesDoCampo(campo) {
  const obrigatoriedade = [
    `ACTO ${campo.obrigatorioActo ? 'obrigatório' : 'opcional'}`,
    `Portal ${campo.obrigatorioPortal ? 'obrigatório' : 'opcional'}`,
  ].join(' · ');
  const comprimento = campo.comprimentoMinimo || campo.comprimentoMaximo
    ? `comprimento ${campo.comprimentoMinimo || 0}-${campo.comprimentoMaximo || 'sem limite'}`
    : '';
  const detalhes = [
    campo.habilitado ? 'habilitado' : 'desabilitado',
    campo.secao ? `seção ${campo.secao}` : '',
    `ordem ${campo.ordenacao}`,
    campo.mascara ? `máscara ${campo.mascara}` : '',
    comprimento,
    campo.ocultarNoPdf ? 'oculto no PDF do formulário' : '',
    campo.preenchimentoAutomatico ? `autopreenchimento (tipo ${campo.tipoPreenchimentoAutomatico})` : 'sem autopreenchimento',
    campo.tipoValorInicial ? `tipo de valor inicial ${campo.tipoValorInicial}` : '',
    campo.possuiValorInicial ? 'valor inicial configurado' : '',
    campo.possuiCriterio ? 'critério configurado' : '',
  ].filter(Boolean).join(' · ');
  return `${campo.legenda || campo.nome}${campo.tipo ? ` (${campo.tipo})` : ''} — ${obrigatoriedade} · ${detalhes}`;
}

function linhasDiagrama(valor, limite, maximo) {
  const palavras = texto(valor).split(' ').filter(Boolean);
  const linhas = [];
  let linha = '';
  for (const palavra of palavras) {
    const candidata = linha ? `${linha} ${palavra}` : palavra;
    if (candidata.length > limite && linha) {
      linhas.push(linha);
      linha = palavra;
      if (linhas.length === maximo) break;
    } else {
      linha = candidata;
    }
  }
  if (linhas.length < maximo && linha) linhas.push(linha);
  const consumido = linhas.join(' ').length;
  if (consumido < palavras.join(' ').length && linhas.length) {
    linhas[linhas.length - 1] = `${linhas[linhas.length - 1].slice(0, Math.max(1, limite - 3))}...`;
  }
  return linhas.length ? linhas : [''];
}

function criarDiagramaProcesso(resultado) {
  const etapas = Array.isArray(resultado.etapas) ? resultado.etapas : [];
  const indicePorCodigo = new Map(etapas.map((etapa, indice) => [String(etapa.codEtapa), indice]));
  const transicoes = [];
  const bloqueios = [];
  const vistos = new Set();

  etapas.forEach((etapa, indice) => {
    for (const acao of etapa.acoes || []) {
      if (!Array.isArray(acao.regras) || !acao.regras.length) continue;
      const condicao = texto(acao.condicaoTexto) || texto(acao.nome) || 'Condição configurada';
      const destinos = [...new Set((acao.destinos || []).map(String))];
      if (!destinos.length) {
        bloqueios.push({ de: indice, texto: `Sem destino configurado: ${condicao}` });
        continue;
      }
      for (const destino of destinos) {
        const para = indicePorCodigo.get(destino);
        if (para === indice + 1) continue;
        if (para === undefined) {
          bloqueios.push({ de: indice, texto: `Destino ${destino} fora do fluxo: ${condicao}` });
          continue;
        }
        const chave = `${indice}:${para}:${condicao}`;
        if (!vistos.has(chave)) {
          vistos.add(chave);
          transicoes.push({ de: indice, para, texto: condicao });
        }
      }
    }
  });

  const porOrigem = new Map();
  for (const item of [...transicoes, ...bloqueios]) {
    porOrigem.set(item.de, (porOrigem.get(item.de) || 0) + 1);
  }
  const gateways = new Set([...porOrigem].filter(([, quantidade]) => quantidade > 0).map(([indice]) => indice));

  const faixas = [];
  for (const transicao of transicoes) {
    const inicio = Math.min(transicao.de, transicao.para);
    const fim = Math.max(transicao.de, transicao.para);
    let faixa = 0;
    while (faixas[faixa]?.some(([a, b]) => inicio <= b && fim >= a)) faixa += 1;
    (faixas[faixa] ||= []).push([inicio, fim]);
    transicao.faixa = faixa;
  }

  const margemX = 24;
  const poolW = 48;
  const faseW = 300;
  const cabecalhoY = 28;
  const cabecalhoH = 52;
  const tarefaY = 145;
  const tarefaW = 220;
  const tarefaH = 64;
  const losangoTamanho = 48;
  const losangoY = tarefaY + tarefaH + 52;
  const colunas = etapas.map((etapa, indice) => {
    const x = margemX + poolW + indice * faseW;
    const centroX = x + faseW / 2;
    const tarefa = { x: centroX - tarefaW / 2, y: tarefaY, w: tarefaW, h: tarefaH };
    const losango = gateways.has(indice)
      ? { x: centroX - losangoTamanho / 2, y: losangoY, w: losangoTamanho, h: losangoTamanho }
      : null;
    return { etapa, indice, x, centroX, tarefa, losango };
  });

  const bloqueiosPorOrigem = new Map();
  for (const bloqueio of bloqueios) {
    const lista = bloqueiosPorOrigem.get(bloqueio.de) || [];
    lista.push(bloqueio);
    bloqueiosPorOrigem.set(bloqueio.de, lista);
  }
  const maxBloqueios = Math.max(0, ...[...bloqueiosPorOrigem.values()].map((lista) => lista.length));
  const corredorBaseY = losangoY + losangoTamanho + Math.max(38, maxBloqueios * 36 + 20);
  const quantidadeFaixas = faixas.length;
  const legendaY = corredorBaseY + quantidadeFaixas * 30 + 44;
  const largura = Math.max(margemX * 2 + poolW + etapas.length * faseW, 1000);
  const altura = legendaY + 190;
  const corpoFimY = legendaY - 24;

  return {
    etapas, colunas, transicoes, bloqueios, bloqueiosPorOrigem, gateways,
    margemX, poolW, faseW, cabecalhoY, cabecalhoH, tarefaY, tarefaW, tarefaH,
    losangoTamanho, losangoY, corredorBaseY, legendaY, largura, altura, corpoFimY,
    quantidadeFaixas,
  };
}

function desenharDiagrama(pdf, resultado, diagrama, deslocamentoX, deslocamentoY, escala) {
  const x = (valor) => deslocamentoX + valor * escala;
  const y = (valor) => deslocamentoY + valor * escala;
  const medida = (valor) => valor * escala;
  const fonte = (pixels) => pixels * escala * 72 / 25.4;
  const larguraLinha = (pixels) => Math.max(0.1, medida(pixels));
  const larguraTotal = diagrama.largura;
  const colunas = diagrama.colunas;
  const corpoY = diagrama.cabecalhoY + diagrama.cabecalhoH;
  const cores = {
    navy: [28, 63, 95], linha: [47, 85, 120], fundo: [255, 255, 255],
    cabecalho: [235, 242, 248], alternado: [249, 251, 253], tarefa: [219, 233, 247],
    tarefaLinha: [47, 111, 168], texto: [23, 53, 82], laranja: [201, 118, 26],
    bloqueio: [192, 57, 43], alerta: [122, 94, 168], cinza: [103, 103, 103],
  };

  const configurarLinha = (cor, grossura = 1.4) => {
    pdf.setDrawColor(...cor);
    pdf.setLineWidth(larguraLinha(grossura));
  };
  const desenharLinha = (a, b, cor, grossura = 1.4) => {
    configurarLinha(cor, grossura);
    pdf.line(x(a.x), y(a.y), x(b.x), y(b.y));
  };
  const desenharSeta = (pontos, cor, grossura = 1.6) => {
    for (let indice = 1; indice < pontos.length; indice += 1) {
      desenharLinha(pontos[indice - 1], pontos[indice], cor, grossura);
    }
    const ponta = pontos.at(-1);
    const anterior = pontos.at(-2);
    if (!ponta || !anterior) return;
    const dx = ponta.x - anterior.x;
    const dy = ponta.y - anterior.y;
    const comprimento = Math.hypot(dx, dy) || 1;
    const ux = dx / comprimento;
    const uy = dy / comprimento;
    const baseX = ponta.x - ux * 8;
    const baseY = ponta.y - uy * 8;
    const ladoX = -uy * 3.5;
    const ladoY = ux * 3.5;
    pdf.setFillColor(...cor);
    pdf.triangle(
      x(ponta.x), y(ponta.y),
      x(baseX + ladoX), y(baseY + ladoY),
      x(baseX - ladoX), y(baseY - ladoY),
      'F',
    );
  };
  const escrever = (conteudo, px, py, {
    tamanho = 12, cor = cores.texto, negrito = false, alinhamento = 'left',
    limite = 30, linhasMaximas = 2,
  } = {}) => {
    const linhas = Array.isArray(conteudo) ? conteudo : linhasDiagrama(conteudo, limite, linhasMaximas);
    pdf.setFont('helvetica', negrito ? 'bold' : 'normal');
    pdf.setFontSize(fonte(tamanho));
    pdf.setTextColor(...cor);
    const alturaLinhaPx = tamanho * 1.25;
    pdf.text(linhas, x(px), y(py), { align: alinhamento, lineHeightFactor: 1.1 });
    return linhas.length * alturaLinhaPx;
  };

  pdf.setFillColor(...cores.fundo);
  pdf.rect(x(0), y(0), medida(larguraTotal), medida(diagrama.altura), 'F');
  for (const [indice, coluna] of colunas.entries()) {
    pdf.setFillColor(...(indice % 2 ? cores.alternado : cores.fundo));
    pdf.rect(x(coluna.x), y(corpoY), medida(diagrama.faseW), medida(diagrama.corpoFimY - corpoY), 'F');
    pdf.setFillColor(...cores.cabecalho);
    pdf.rect(x(coluna.x), y(diagrama.cabecalhoY), medida(diagrama.faseW), medida(diagrama.cabecalhoH), 'F');
    configurarLinha([195, 211, 224], 1);
    pdf.rect(x(coluna.x), y(diagrama.cabecalhoY), medida(diagrama.faseW), medida(diagrama.corpoFimY - diagrama.cabecalhoY), 'S');
    const linhasCabecalho = linhasDiagrama(
      `${coluna.etapa.sequencia || indice + 1}. ${coluna.etapa.nome}`,
      31, 2,
    );
    const topoCabecalho = diagrama.cabecalhoY + diagrama.cabecalhoH / 2
      - (linhasCabecalho.length - 1) * 7 + 4;
    escrever(linhasCabecalho, coluna.centroX, topoCabecalho, {
      tamanho: 12, negrito: true, alinhamento: 'center',
    });
  }
  pdf.setFillColor(...cores.navy);
  pdf.rect(x(diagrama.margemX), y(diagrama.cabecalhoY), medida(diagrama.poolW), medida(diagrama.corpoFimY - diagrama.cabecalhoY), 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(fonte(12));
  pdf.setTextColor(255, 255, 255);
  pdf.text('PROCESSO', x(diagrama.margemX + diagrama.poolW / 2), y((diagrama.cabecalhoY + diagrama.corpoFimY) / 2), {
    angle: 270, align: 'center',
  });

  const meioTarefa = (coluna) => coluna.tarefa.y + coluna.tarefa.h / 2;
  const railEsquerda = (indice) => colunas[indice].x + 12;
  const railDireita = (indice) => colunas[indice].x + diagrama.faseW - 12;

  if (colunas.length) {
    const primeira = colunas[0];
    const cy = meioTarefa(primeira);
    const cx = primeira.tarefa.x - 26;
    desenharSeta([{ x: cx + 12, y: cy }, { x: primeira.tarefa.x, y: cy }], cores.linha);
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(...cores.navy);
    pdf.setLineWidth(larguraLinha(2));
    pdf.circle(x(cx), y(cy), medida(12), 'FD');
  }

  for (let indice = 0; indice < colunas.length - 1; indice += 1) {
    const origem = colunas[indice];
    const destino = colunas[indice + 1];
    const chegadaY = meioTarefa(destino);
    if (!origem.losango) {
      desenharSeta([
        { x: origem.tarefa.x + origem.tarefa.w, y: meioTarefa(origem) },
        { x: destino.tarefa.x, y: chegadaY },
      ], cores.linha);
    } else {
      const cx = origem.losango.x + origem.losango.w / 2;
      const baixoY = origem.losango.y + origem.losango.h;
      const rail = railDireita(indice);
      desenharSeta([
        { x: cx, y: baixoY },
        { x: rail, y: baixoY },
        { x: rail, y: chegadaY },
        { x: destino.tarefa.x, y: chegadaY },
      ], cores.linha);
    }
  }

  for (const transicao of diagrama.transicoes) {
    const origem = colunas[transicao.de];
    const destino = colunas[transicao.para];
    const centroGatewayY = origem.losango.y + origem.losango.h / 2;
    const corredorY = diagrama.corredorBaseY + transicao.faixa * 30;
    const railOrigem = railEsquerda(transicao.de);
    const railDestino = railEsquerda(transicao.para);
    desenharSeta([
      { x: origem.losango.x, y: centroGatewayY },
      { x: railOrigem, y: centroGatewayY },
      { x: railOrigem, y: corredorY },
      { x: railDestino, y: corredorY },
      { x: railDestino, y: meioTarefa(destino) },
      { x: destino.tarefa.x, y: meioTarefa(destino) },
    ], cores.laranja, 1.5);
    const labelX = Math.max((railOrigem + railDestino) / 2, diagrama.margemX + diagrama.poolW + 70);
    escrever(transicao.texto, labelX, corredorY - 5, {
      tamanho: 9, cor: [168, 93, 15], negrito: true, alinhamento: 'center',
      limite: 34, linhasMaximas: 2,
    });
  }

  for (const [indice, coluna] of colunas.entries()) {
    if (!coluna.losango) continue;
    const centroX = coluna.losango.x + coluna.losango.w / 2;
    const centroY = coluna.losango.y + coluna.losango.h / 2;
    desenharSeta([
      { x: coluna.tarefa.x + coluna.tarefa.w / 2, y: coluna.tarefa.y + coluna.tarefa.h },
      { x: centroX, y: coluna.losango.y },
    ], cores.linha);
    const metadeW = coluna.losango.w / 2;
    const metadeH = coluna.losango.h / 2;
    const vertices = [
      { x: centroX, y: centroY - metadeH },
      { x: centroX + metadeW, y: centroY },
      { x: centroX, y: centroY + metadeH },
      { x: centroX - metadeW, y: centroY },
    ];
    pdf.setFillColor(255, 243, 224);
    pdf.setDrawColor(...cores.laranja);
    pdf.setLineWidth(larguraLinha(1.4));
    pdf.triangle(
      x(centroX), y(centroY - metadeH),
      x(centroX + metadeW), y(centroY),
      x(centroX), y(centroY + metadeH),
      'F',
    );
    pdf.triangle(
      x(centroX), y(centroY - metadeH),
      x(centroX), y(centroY + metadeH),
      x(centroX - metadeW), y(centroY),
      'F',
    );
    desenharLinha(vertices[0], vertices[1], cores.laranja, 1.4);
    desenharLinha(vertices[1], vertices[2], cores.laranja, 1.4);
    desenharLinha(vertices[2], vertices[3], cores.laranja, 1.4);
    desenharLinha(vertices[3], vertices[0], cores.laranja, 1.4);
    escrever('X', centroX, centroY + 4, {
      tamanho: 14, cor: cores.laranja, negrito: true, alinhamento: 'center',
    });

    const bloqueios = diagrama.bloqueiosPorOrigem.get(indice) || [];
    bloqueios.forEach((bloqueio, posicao) => {
      const bx = coluna.losango.x + coluna.losango.w + 30;
      const by = centroY + (posicao - (bloqueios.length - 1) / 2) * 32;
      const trilho = bx - 16;
      desenharLinha({ x: coluna.losango.x + coluna.losango.w, y: centroY }, { x: trilho, y: centroY }, cores.bloqueio, 1.5);
      if (centroY !== by) desenharLinha({ x: trilho, y: centroY }, { x: trilho, y: by }, cores.bloqueio, 1.5);
      desenharLinha({ x: trilho, y: by }, { x: bx - 10, y: by }, cores.bloqueio, 1.5);
      pdf.setFillColor(255, 240, 240);
      pdf.setDrawColor(...cores.bloqueio);
      pdf.setLineWidth(larguraLinha(2));
      pdf.circle(x(bx), y(by), medida(10), 'FD');
      desenharLinha({ x: bx - 6.5, y: by }, { x: bx + 6.5, y: by }, cores.bloqueio, 2.4);
      escrever(bloqueio.texto, bx, by + 23, {
        tamanho: 8, cor: cores.bloqueio, negrito: true, alinhamento: 'center',
        limite: 18, linhasMaximas: 2,
      });
    });
  }

  if (colunas.length) {
    const ultima = colunas.at(-1);
    const raio = 12;
    let centro;
    if (ultima.losango) {
      centro = {
        x: ultima.losango.x + ultima.losango.w / 2,
        y: ultima.losango.y + ultima.losango.h + 30,
      };
      desenharSeta([
        { x: centro.x, y: ultima.losango.y + ultima.losango.h },
        { x: centro.x, y: centro.y - raio },
      ], cores.linha);
    } else {
      centro = { x: ultima.tarefa.x + ultima.tarefa.w + 28, y: meioTarefa(ultima) };
      desenharSeta([
        { x: ultima.tarefa.x + ultima.tarefa.w, y: meioTarefa(ultima) },
        { x: centro.x - raio, y: centro.y },
      ], cores.linha);
    }
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(...cores.navy);
    pdf.setLineWidth(larguraLinha(2));
    pdf.circle(x(centro.x), y(centro.y), medida(raio), 'FD');
    pdf.setLineWidth(larguraLinha(1.6));
    pdf.circle(x(centro.x), y(centro.y), medida(raio - 4), 'S');
  }

  for (const coluna of colunas) {
    const tarefa = coluna.tarefa;
    pdf.setFillColor(...cores.tarefa);
    pdf.setDrawColor(...cores.tarefaLinha);
    pdf.setLineWidth(larguraLinha(1.4));
    pdf.roundedRect(x(tarefa.x), y(tarefa.y), medida(tarefa.w), medida(tarefa.h), medida(8), medida(8), 'FD');
    const linhas = linhasDiagrama(coluna.etapa.nome, 27, 3);
    const topo = tarefa.y + tarefa.h / 2 - (linhas.length - 1) * 8 + 5;
    escrever(linhas, tarefa.x + tarefa.w / 2, topo, {
      tamanho: 12.5, cor: cores.texto, negrito: true, alinhamento: 'center',
    });

    const alertas = [...new Set(coluna.etapa.alertas || [])];
    if (alertas.length) {
      const iconeX = tarefa.x + tarefa.w - 24;
      const iconeY = tarefa.y - 27;
      const larguraIcone = 22;
      const alturaIcone = 14;
      desenharLinha(
        { x: iconeX + larguraIcone / 2, y: iconeY + alturaIcone },
        { x: iconeX + larguraIcone / 2, y: tarefa.y },
        cores.alerta, 1.2,
      );
      pdf.setFillColor(244, 239, 250);
      pdf.setDrawColor(...cores.alerta);
      pdf.setLineWidth(larguraLinha(1.2));
      pdf.roundedRect(x(iconeX), y(iconeY), medida(larguraIcone), medida(alturaIcone), medida(2), medida(2), 'FD');
      desenharLinha(
        { x: iconeX, y: iconeY },
        { x: iconeX + larguraIcone / 2, y: iconeY + alturaIcone / 2 },
        cores.alerta, 1,
      );
      desenharLinha(
        { x: iconeX + larguraIcone / 2, y: iconeY + alturaIcone / 2 },
        { x: iconeX + larguraIcone, y: iconeY },
        cores.alerta, 1,
      );
      escrever(alertas.join('; '), coluna.centroX - 4, iconeY + 5, {
        tamanho: 8, cor: [92, 61, 148], alinhamento: 'center', limite: 27, linhasMaximas: 2,
      });
    }
  }

  const legendaY = diagrama.legendaY;
  configurarLinha([227, 227, 227], 1);
  pdf.line(x(diagrama.margemX), y(legendaY), x(larguraTotal - diagrama.margemX), y(legendaY));
  escrever('LEGENDA', diagrama.margemX, legendaY + 17, {
    tamanho: 10.5, cor: cores.cinza, negrito: true,
  });
  const colunaDadosX = Math.max(diagrama.margemX + diagrama.poolW + 250, larguraTotal * 0.6);
  const itensLegenda = [
    { tipo: 'gateway', texto: 'Gateway: decisão com mais de um direcionamento possível.' },
    { tipo: 'desvio', texto: 'Desvio de fluxo: retorno ou encaminhamento para outra etapa.' },
    { tipo: 'bloqueio', texto: 'Bloqueio: condição sem destino configurado no fluxo.' },
    { tipo: 'alerta', texto: 'Alerta: notificação configurada para a etapa.' },
  ];
  let itemY = legendaY + 28;
  for (const item of itensLegenda) {
    if (item.tipo === 'gateway') {
      const cx = diagrama.margemX + 12;
      const cy = itemY + 6;
      desenharLinha({ x: cx, y: cy - 11 }, { x: cx + 11, y: cy }, cores.laranja, 1.3);
      desenharLinha({ x: cx + 11, y: cy }, { x: cx, y: cy + 11 }, cores.laranja, 1.3);
      desenharLinha({ x: cx, y: cy + 11 }, { x: cx - 11, y: cy }, cores.laranja, 1.3);
      desenharLinha({ x: cx - 11, y: cy }, { x: cx, y: cy - 11 }, cores.laranja, 1.3);
      escrever('X', cx, cy + 3, { tamanho: 9, cor: cores.laranja, negrito: true, alinhamento: 'center' });
    } else if (item.tipo === 'desvio') {
      desenharSeta([
        { x: diagrama.margemX, y: itemY + 6 },
        { x: diagrama.margemX + 24, y: itemY + 6 },
      ], cores.laranja, 1.5);
    } else if (item.tipo === 'bloqueio') {
      pdf.setFillColor(255, 240, 240);
      pdf.setDrawColor(...cores.bloqueio);
      pdf.setLineWidth(larguraLinha(1.7));
      pdf.circle(x(diagrama.margemX + 12), y(itemY + 6), medida(10), 'FD');
      desenharLinha({ x: diagrama.margemX + 6, y: itemY + 6 }, { x: diagrama.margemX + 18, y: itemY + 6 }, cores.bloqueio, 2);
    } else {
      pdf.setFillColor(244, 239, 250);
      pdf.setDrawColor(...cores.alerta);
      pdf.setLineWidth(larguraLinha(1.2));
      pdf.roundedRect(x(diagrama.margemX), y(itemY), medida(22), medida(14), medida(2), medida(2), 'FD');
      desenharLinha({ x: diagrama.margemX, y: itemY }, { x: diagrama.margemX + 11, y: itemY + 7 }, cores.alerta, 1);
      desenharLinha({ x: diagrama.margemX + 11, y: itemY + 7 }, { x: diagrama.margemX + 22, y: itemY }, cores.alerta, 1);
    }
    const linhasTexto = linhasDiagrama(item.texto, 44, 2);
    escrever(linhasTexto, diagrama.margemX + 34, itemY + 8, {
      tamanho: 10, cor: cores.cinza, limite: 44, linhasMaximas: 2,
    });
    itemY += Math.max(24, linhasTexto.length * 13 + 6) + 4;
  }

  escrever('DADOS DO FLUXO', colunaDadosX, legendaY + 17, {
    tamanho: 10.5, cor: cores.cinza, negrito: true,
  });
  const dados = [
    `Cliente: ${resultado.cliente || 'Não informado'}`,
    `Catálogo: ${resultado.codCatalogo || 'Não informado'} · Fluxo: ${resultado.codFluxo || 'Não informado'}`,
    `Etapas: ${diagrama.etapas.length}`,
    `Descrição: ${resultado.descricaoFluxo || 'Não informada no ACTO.'}`,
    `Gerado em: ${resultado.geradoEm ? new Date(resultado.geradoEm).toLocaleString('pt-BR') : 'Não informado'}`,
  ];
  let dadoY = legendaY + 29;
  for (const dado of dados) {
    const linhas = linhasDiagrama(dado, 52, 2);
    escrever(linhas, colunaDadosX, dadoY + 10, { tamanho: 9.5, cor: cores.cinza, limite: 52, linhasMaximas: 2 });
    dadoY += Math.max(18, linhas.length * 12 + 3);
  }
}

function tamanhoPaginaDiagrama(diagrama) {
  const escala = Math.min(
    ESCALA_PX_MM,
    4950 / diagrama.largura,
    4950 / diagrama.altura,
  );
  return {
    escala,
    largura: diagrama.largura * escala + MARGEM * 2,
    altura: diagrama.altura * escala + 25,
  };
}

function adicionarPaginaDiagrama(pdf, resultado, titulo, diagrama, paginaNova = true) {
  const pagina = tamanhoPaginaDiagrama(diagrama);
  if (paginaNova) pdf.addPage([pagina.largura, pagina.altura], 'landscape');
  const numeroPagina = pdf.internal.getNumberOfPages();
  pdf.setFillColor(255, 255, 255);
  pdf.rect(0, 0, pagina.largura, pagina.altura, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(16, 43, 74);
  pdf.text(`${titulo} — ${texto(resultado.nome)}`, MARGEM, 9);
  desenharDiagrama(pdf, resultado, diagrama, MARGEM, 16, pagina.escala);
  return numeroPagina;
}

export function baixarDocumentacao(resultados, janela) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const paginasSemRodape = new Set();
  resultados.forEach((resultado, indice) => {
    let y = cabecalho(pdf, 'Documentação do processo', resultado, indice > 0);
    y = paragrafo(pdf, `Cliente: ${resultado.cliente} · Catálogo: ${resultado.codCatalogo} · Fluxo: ${resultado.codFluxo}`, MARGEM, y, LARGURA_CONTEUDO);
    y = paragrafo(pdf, `Descrição: ${resultado.descricaoFluxo || 'Não informada no ACTO.'}`, MARGEM, y + 2, LARGURA_CONTEUDO);
    y = paragrafo(pdf, `Gerado em: ${resultado.geradoEm ? new Date(resultado.geradoEm).toLocaleString('pt-BR') : 'Não informado'}`, MARGEM, y + 2, LARGURA_CONTEUDO);

    y = tituloSecao(pdf, 'Carta de serviço', y + 5);
    if (resultado.carta?.disponivel && resultado.carta.campos.length) {
      for (const campo of resultado.carta.campos) {
        y = paragrafo(pdf, `${campo.nome}: ${campo.valor}`, MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
      }
    } else {
      y = paragrafo(pdf,
        resultado.carta?.erro || 'Nenhuma carta de serviço com conteúdo foi retornada para este serviço.',
        MARGEM, y, LARGURA_CONTEUDO, { tamanho: 9 });
    }

    y = tituloSecao(pdf, 'Etapas e estruturas configuradas', y + 4);
    const etapaPorCodigo = new Map((resultado.etapas || []).map((etapa) => [String(etapa.codEtapa), etapa.nome]));
    for (const etapa of resultado.etapas || []) {
      if (y > ALTURA - 22) {
        pdf.addPage('a4', 'landscape');
        y = 18;
      }
      y = paragrafo(pdf, `${etapa.sequencia}. ${etapa.nome} · formulário: ${etapa.nomeFormulario || etapa.codFormulario || 'não informado'}`, MARGEM, y, LARGURA_CONTEUDO, { peso: 'bold' });
      if (etapa.campos.length) {
        y = paragrafo(pdf, 'Campos e configurações:', MARGEM + 3, y + 1, LARGURA_CONTEUDO - 3, { tamanho: 8, peso: 'bold' });
        for (const campo of etapa.campos) {
          y = paragrafo(pdf, `- ${detalhesDoCampo(campo)}`, MARGEM + 6, y, LARGURA_CONTEUDO - 6, { tamanho: 7.5, alturaLinha: 3.8 });
        }
      } else {
        y = paragrafo(pdf, 'Nenhum campo retornado para esta etapa.', MARGEM + 3, y + 1, LARGURA_CONTEUDO - 3, { tamanho: 8 });
      }
      const estruturas = [
        ['Administração', etapa.estruturaAdm],
        ['Execução', etapa.estruturaExe],
        ['Acompanhamento', etapa.estruturaCon],
      ].filter(([, estrutura]) => estrutura.encontrada);
      if (estruturas.length) {
        y = paragrafo(pdf, `Estruturas: ${estruturas.map(([rotulo, estrutura]) => `${rotulo}: ${estrutura.nomes.join(', ') || 'nenhuma configurada'}`).join(' · ')}`, MARGEM + 3, y + 1, LARGURA_CONTEUDO - 3, { tamanho: 8 });
      }
      if (etapa.colecoesEtapa) {
        const colecoes = Object.entries(etapa.colecoesEtapa)
          .filter(([nome]) => !['estruturasAdm', 'estruturasExe', 'estruturasInteiroTeor'].includes(nome))
          .map(([nome, colecao]) => `${nome}: ${colecao.encontrada ? colecao.nomes.join(', ') || 'nenhuma configurada' : 'não retornada'}`);
        if (colecoes.length) y = paragrafo(pdf, `Grupos e ações configurados: ${colecoes.join(' · ')}`, MARGEM + 3, y + 1, LARGURA_CONTEUDO - 3, { tamanho: 8 });
      }
      if (etapa.acoesIndisponiveis) {
        y = paragrafo(pdf, 'Ações não puderam ser consultadas.', MARGEM + 3, y + 1, LARGURA_CONTEUDO - 3, { tamanho: 8 });
      } else if (etapa.acoes.length) {
        for (const acao of etapa.acoes) {
          const regras = (acao.regras || []).map((regra) =>
            `${regra.campo || 'condição'}${regra.resposta ? ` = ${regra.resposta}` : ''}`).join(' e ');
          const destinos = acao.destinos.map((id) => etapaPorCodigo.get(String(id)) || `etapa ${id}`);
          y = paragrafo(pdf,
            `Ação: ${acao.nome}${destinos.length ? ` → ${destinos.join(', ')}` : acao.finalizaFluxo ? ' → Fim' : ''}${acao.finalizaFluxo ? ' (finaliza o fluxo)' : ''}${regras ? ` · condição: ${regras}` : ''}`,
            MARGEM + 3, y + 1, LARGURA_CONTEUDO - 3, { tamanho: 8 });
        }
      }
      const integracoes = etapa.integracoes.flatMap((integracao) => integracao.parametros.map((parametro) =>
        `${integracao.nome} (execução ${integracao.tipoExecucao}): ${parametro.parametro || 'parâmetro'} → ${parametro.campo || 'campo não identificado'} (${parametro.direcao}${parametro.possuiValorFixo ? ', valor fixo configurado' : ''})`));
      if (integracoes.length) y = paragrafo(pdf, `Integrações: ${integracoes.join('; ')}`, MARGEM + 3, y + 1, LARGURA_CONTEUDO - 3, { tamanho: 8 });
      if (etapa.alertas.length || etapa.eventos.length) {
        y = paragrafo(pdf, `Alertas: ${etapa.alertas.join(', ') || 'nenhum retornado'} · Eventos: ${etapa.eventos.join(', ') || 'nenhum retornado'}`, MARGEM + 3, y + 1, LARGURA_CONTEUDO - 3, { tamanho: 8 });
      }
      y += 4;
    }

    y = tituloSecao(pdf, 'Cópias entre etapas', y + 3);
    if (!resultado.copiasDisponiveis) {
      y = paragrafo(pdf, 'Não foi possível consultar a configuração de cópias do fluxo.', MARGEM, y, LARGURA_CONTEUDO, { tamanho: 9 });
    } else if (resultado.copias.length) {
      for (const copia of resultado.copias) {
        y = paragrafo(pdf, `${copia.etapaFonte || 'Etapa não identificada'} / ${copia.nomeFonte || 'campo não identificado'} → ${copia.etapaDestino || 'Etapa não identificada'} / ${copia.nomeDestino || 'campo não identificado'}`, MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
      }
    } else {
      y = paragrafo(pdf, 'Nenhuma cópia entre etapas foi retornada pelo ACTO.', MARGEM, y, LARGURA_CONTEUDO, { tamanho: 9 });
    }

    if (!resultado.alertasDisponiveis || resultado.leiturasParciais.length) {
      y = tituloSecao(pdf, 'Consultas incompletas', y + 3);
      if (!resultado.alertasDisponiveis) y = paragrafo(pdf, 'Alertas e eventos não puderam ser consultados.', MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
      if (resultado.leiturasParciais.length) {
        y = paragrafo(pdf, `Algumas configurações não foram retornadas: ${resultado.leiturasParciais.join('; ')}`, MARGEM, y + 1, LARGURA_CONTEUDO, { tamanho: 8 });
      }
    }

    const diagrama = criarDiagramaProcesso(resultado);
    paginasSemRodape.add(adicionarPaginaDiagrama(pdf, resultado, 'Diagrama do Fluxo (BPMN)', diagrama));
    y = cabecalho(pdf, 'Alertas e histórico', resultado, true);
    y = tituloSecao(pdf, 'Alertas e eventos configurados', y);
    const eventos = (resultado.etapas || []).flatMap((etapa) => [
      ...(etapa.alertas || []).map((alerta) => `${etapa.nome}: alerta — ${alerta}`),
      ...(etapa.eventos || []).map((evento) => `${etapa.nome}: evento — ${evento}`),
    ]);
    if (!resultado.alertasDisponiveis) {
      y = paragrafo(pdf, 'Alertas e eventos não puderam ser consultados.', MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
    } else if (eventos.length) {
      for (const evento of eventos) y = paragrafo(pdf, evento, MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
    } else {
      y = paragrafo(pdf, 'Nenhum alerta ou evento configurado foi retornado para as etapas.', MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
    }
    y = tituloSecao(pdf, 'Histórico de auditoria', y + 3);
    y = paragrafo(pdf, 'O histórico de auditoria não está disponível neste módulo; nenhum evento histórico foi presumido ou incluído.', MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
    y = tituloSecao(pdf, 'Escopo', y + 4);
    paragrafo(pdf, 'Documento gerado a partir das configurações retornadas pelo ACTO no momento da consulta. Valores preenchidos por cidadãos e valores fixos de integração são omitidos. O documento não altera configurações do sistema.', MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
  });
  rodape(pdf, paginasSemRodape);
  const arquivo = `documentacao-processos-${nomeArquivo(resultados[0]?.nome)}.pdf`;
  pdf.setProperties({ title: `Documentação do processo - ${texto(resultados[0]?.nome)}` });
  return entregarPdf(pdf, arquivo, janela);
}

function adicionarAnexoConfiguracao(pdf, resultado) {
  let y = cabecalho(pdf, 'Configuração detalhada por etapa', resultado, true);
  const etapaPorCodigo = new Map(resultado.etapas.map((etapa) => [String(etapa.codEtapa), etapa.nome]));
  for (const etapa of resultado.etapas) {
    if (y > ALTURA - 21) y = cabecalho(pdf, 'Configuração detalhada por etapa', resultado, true);
    y = tituloSecao(pdf, `${etapa.sequencia}. ${etapa.nome}`, y);
    if (etapa.configuracoesIndisponiveis) {
      y = paragrafo(pdf, 'Configurações detalhadas não puderam ser carregadas para esta etapa.', MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
    }

    y = paragrafo(pdf, `Formulário: ${etapa.nomeFormulario || etapa.codFormulario || 'não informado'}`, MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
    if (etapa.campos.length) {
      y = paragrafo(pdf, 'Campos e configurações:', MARGEM, y + 1, LARGURA_CONTEUDO, { tamanho: 8, peso: 'bold' });
      for (const campo of etapa.campos) {
        y = paragrafo(pdf, `- ${detalhesDoCampo(campo)}`, MARGEM + 3, y, LARGURA_CONTEUDO - 3, { tamanho: 7.5, alturaLinha: 3.8 });
      }
    } else {
      y = paragrafo(pdf, 'Nenhum campo retornado para esta etapa.', MARGEM, y + 1, LARGURA_CONTEUDO, { tamanho: 8 });
    }

    const estruturas = [
      ['Administração', etapa.estruturaAdm],
      ['Execução', etapa.estruturaExe],
      ['Acompanhamento', etapa.estruturaCon],
    ].filter(([, estrutura]) => estrutura.encontrada);
    if (estruturas.length) {
      y = paragrafo(pdf,
        `Estruturas: ${estruturas.map(([rotulo, estrutura]) => `${rotulo}: ${estrutura.nomes.join(', ') || 'nenhuma configurada'}`).join(' · ')}`,
        MARGEM, y + 1, LARGURA_CONTEUDO, { tamanho: 8 });
    }
    if (etapa.colecoesEtapa && Object.keys(etapa.colecoesEtapa).length) {
      const colecoes = Object.entries(etapa.colecoesEtapa)
        .filter(([nome]) => !['estruturasAdm', 'estruturasExe', 'estruturasInteiroTeor'].includes(nome))
        .map(([nome, colecao]) => `${nome}: ${colecao.encontrada ? colecao.nomes.join(', ') || 'nenhuma configurada' : 'não retornada'}`);
      if (colecoes.length) y = paragrafo(pdf, `Grupos e ações: ${colecoes.join(' · ')}`, MARGEM, y + 1, LARGURA_CONTEUDO, { tamanho: 8 });
    }

    if (etapa.acoesIndisponiveis) {
      y = paragrafo(pdf, 'Ações não puderam ser consultadas.', MARGEM, y + 1, LARGURA_CONTEUDO, { tamanho: 8 });
    } else if (etapa.acoes.length) {
      for (const acao of etapa.acoes) {
        const destinos = acao.destinos.map((id) => etapaPorCodigo.get(String(id)) || `etapa ${id}`);
        const regras = (acao.regras || []).map((regra) =>
          `${regra.campo || 'condição'}${regra.resposta ? ` = ${regra.resposta}` : ''}`).join(' e ');
        y = paragrafo(pdf,
          `Ação: ${acao.nome}${destinos.length ? ` → ${destinos.join(', ')}` : acao.finalizaFluxo ? ' → Fim' : ''}${regras ? ` · condição: ${regras}` : ''}`,
          MARGEM, y + 1, LARGURA_CONTEUDO, { tamanho: 8 });
      }
    } else {
      y = paragrafo(pdf, 'Nenhuma ação retornada para esta etapa.', MARGEM, y + 1, LARGURA_CONTEUDO, { tamanho: 8 });
    }

    const integracoes = etapa.integracoes.flatMap((integracao) => integracao.parametros.map((parametro) =>
      `${integracao.nome} (execução ${integracao.tipoExecucao}): ${parametro.parametro || 'parâmetro'} → ${parametro.campo || 'campo não identificado'} (${parametro.direcao}${parametro.possuiValorFixo ? ', valor fixo configurado' : ''})`));
    if (integracoes.length) y = paragrafo(pdf, `Integrações: ${integracoes.join('; ')}`, MARGEM, y + 1, LARGURA_CONTEUDO, { tamanho: 8 });
    if (etapa.alertas.length || etapa.eventos.length) {
      y = paragrafo(pdf,
        `Alertas: ${etapa.alertas.join(', ') || 'nenhum retornado'} · Eventos: ${etapa.eventos.join(', ') || 'nenhum retornado'}`,
        MARGEM, y + 1, LARGURA_CONTEUDO, { tamanho: 8 });
    }
    y += 3;
  }

  y = tituloSecao(pdf, 'Cópias entre etapas', y + 2);
  if (!resultado.copiasDisponiveis) {
    y = paragrafo(pdf, 'Não foi possível consultar a configuração de cópias do fluxo.', MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
  } else if (resultado.copias.length) {
    for (const copia of resultado.copias) {
      y = paragrafo(pdf,
        `${copia.etapaFonte || 'Etapa não identificada'} / ${copia.nomeFonte || 'campo não identificado'} → ${copia.etapaDestino || 'Etapa não identificada'} / ${copia.nomeDestino || 'campo não identificado'}`,
        MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
    }
  } else {
    y = paragrafo(pdf, 'Nenhuma cópia entre etapas foi retornada pelo ACTO.', MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
  }

  y = tituloSecao(pdf, 'Privacidade e origem', y + 3);
  paragrafo(pdf,
    'Dados consultados ao vivo no ACTO. Valores preenchidos por cidadãos e valores fixos de integração são omitidos. O histórico de auditoria não está disponível neste módulo.',
    MARGEM, y, LARGURA_CONTEUDO, { tamanho: 8 });
}

export function baixarMapaProcesso(resultados, janela) {
  if (!resultados.length) throw new Error('Nenhum processo foi retornado para gerar o PDF.');
  const diagramas = resultados.map(criarDiagramaProcesso);
  const primeiraPagina = tamanhoPaginaDiagrama(diagramas[0]);
  const pdf = new jsPDF({
    unit: 'mm',
    format: [primeiraPagina.largura, primeiraPagina.altura],
    orientation: 'landscape',
  });
  const paginasSemRodape = new Set();
  resultados.forEach((resultado, indice) => {
    paginasSemRodape.add(adicionarPaginaDiagrama(
      pdf,
      resultado,
      'Mapa do Processo',
      diagramas[indice],
      indice > 0,
    ));
    adicionarAnexoConfiguracao(pdf, resultado);
  });
  rodape(pdf, paginasSemRodape);
  const arquivo = `mapa-processos-${nomeArquivo(resultados[0]?.nome)}.pdf`;
  pdf.setProperties({ title: `Mapa do processo - ${texto(resultados[0]?.nome)}` });
  return entregarPdf(pdf, arquivo, janela);
}
