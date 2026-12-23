// Roteador mínimo com a mesma interface do Express usada pelos trechos portados do servidor legado
// (app.get/post/put/delete, parâmetros ":nome", middlewares e res.status/json/send/set).

export function criarRoteador() {
  const rotas = [];
  const app = {};
  for (const metodo of ['get', 'post', 'put', 'delete']) {
    app[metodo] = (caminho, ...tratadores) => rotas.push({ metodo: metodo.toUpperCase(), partes: caminho.split('/'), tratadores });
  }

  function encontrar(metodo, caminho) {
    const partes = caminho.split('/');
    for (const rota of rotas) {
      if (rota.metodo !== metodo || rota.partes.length !== partes.length) continue;
      const params = {};
      const serve = rota.partes.every((parte, i) => {
        if (!parte.startsWith(':')) return parte === partes[i];
        try { params[parte.slice(1)] = decodeURIComponent(partes[i]); } catch { return false; }
        return partes[i] !== '';
      });
      if (serve) return { rota, params };
    }
    return null;
  }

  async function executar({ rota, params }, req, res) {
    req.params = params;
    let indice = 0;
    const proximo = async () => {
      const tratador = rota.tratadores[indice++];
      if (!tratador) return;
      let chamado = false;
      let seguinte;
      await tratador(req, res, () => { chamado = true; seguinte = proximo(); });
      if (chamado) await seguinte;
    };
    await proximo();
  }

  return { app, encontrar, executar };
}

/** Acrescenta à resposta do Node os atalhos que o Express oferecia. */
export function prepararResposta(res) {
  res.locals = {};
  res.status = (codigo) => { res.statusCode = codigo; return res; };
  res.set = (nome, valor) => {
    if (typeof nome === 'object') Object.entries(nome).forEach(([chave, v]) => res.setHeader(chave, v));
    else res.setHeader(nome, valor);
    return res;
  };
  res.json = (dados) => {
    if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(dados));
    return res;
  };
  res.send = (dados) => {
    if (dados !== undefined && !Buffer.isBuffer(dados) && typeof dados !== 'string') return res.json(dados);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(dados);
    return res;
  };
  return res;
}
