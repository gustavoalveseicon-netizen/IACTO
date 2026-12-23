import { useCallback, useEffect, useState } from 'react';
import { EVENTO_BIBLIOTECA, requisitarBiblioteca } from './bibliotecaService.js';
import './biblioteca.css';

const data = iso => new Date(iso).toLocaleDateString('pt-BR');
const numero = n => n.toLocaleString('pt-BR');

const lerBase64 = arquivo => new Promise((ok, falha) => {
  const leitor = new FileReader();
  leitor.onload = () => ok(String(leitor.result).split(',')[1] || '');
  leitor.onerror = () => falha(new Error(`Não foi possível ler ${arquivo.name}.`));
  leitor.readAsDataURL(arquivo);
});

export default function BibliotecaIsis({ sessao }) {
  const [dados, setDados] = useState(null), [ocupado, setOcupado] = useState(''), [erro, setErro] = useState('');
  const [aviso, setAviso] = useState(''), [orientacao, setOrientacao] = useState('');

  const carregar = useCallback(async () => {
    try { setDados(await requisitarBiblioteca(sessao)); }
    catch (e) { setErro(e.message); }
  }, [sessao]);

  useEffect(() => {
    carregar();
    window.addEventListener(EVENTO_BIBLIOTECA, carregar);
    return () => window.removeEventListener(EVENTO_BIBLIOTECA, carregar);
  }, [carregar]);

  async function executar(descricao, acao) {
    setOcupado(descricao); setErro(''); setAviso('');
    try { await acao(); }
    catch (e) { setErro(e.message); }
    finally { await carregar(); setOcupado(''); }
  }

  function enviar(evento) {
    const arquivos = [...evento.target.files];
    evento.target.value = '';
    if (!arquivos.length) return;
    executar('Lendo documentos…', async () => {
      const falhas = [];
      for (const arquivo of arquivos) {
        setOcupado(`Lendo ${arquivo.name}…`);
        try {
          const r = await requisitarBiblioteca(sessao, '/documentos', { corpo: { nome: arquivo.name, base64: await lerBase64(arquivo) } });
          if (r.repetido) setAviso(`${arquivo.name} já estava na biblioteca.`);
        } catch (e) { falhas.push(`${arquivo.name}: ${e.message}`); }
      }
      if (falhas.length) throw new Error(falhas.join(' '));
    });
  }

  const remover = (colecao, id, nome) => {
    if (!window.confirm(`Remover da biblioteca: ${nome}?`)) return;
    executar('Removendo…', () => requisitarBiblioteca(sessao, '/remover', { corpo: { colecao, id } }));
  };

  const orientar = () => executar('Salvando…', async () => {
    await requisitarBiblioteca(sessao, '/correcoes', { corpo: { explicacao: orientacao } });
    setOrientacao('');
  });

  return <details className="biblioteca-isis">
    <summary>Biblioteca da Ísis{dados ? ` · ${dados.documentos.length} documento(s), ${dados.correcoes.length} correção(ões), ${dados.aprendizados.length} aprendizado(s)` : ''}</summary>
    <p>O que entra aqui passa a ser usado direto pela Ísis: documentos, suas correções e o que ela aprende nas auditorias. As novidades documentadas do IACTO entram sozinhas no chat.</p>
    {dados && !dados.persistente && <p className="biblioteca-alerta">Nesta versão hospedada a biblioteca é temporária e pode se perder. Use a versão local para guardar de forma permanente.</p>}
    {erro && <p className="qa-erro" role="alert">{erro}</p>}
    {aviso && <p role="status">{aviso}</p>}
    {ocupado && <p role="status">{ocupado}</p>}

    <h3>Documentos</h3>
    <label className="biblioteca-enviar">Adicionar PDF, Word (.docx) ou TXT
      <input type="file" multiple accept=".pdf,.docx,.txt,.md" disabled={!!ocupado} onChange={enviar} />
    </label>
    <ul>{dados?.documentos.map(d => <li key={d.id}>
      <span><strong>{d.nome}</strong><small>{data(d.em)} · {d.autor} · {numero(d.caracteres)} caracteres</small></span>
      <button type="button" disabled={!!ocupado} onClick={() => remover('documentos', d.id, d.nome)}>Remover</button>
    </li>)}</ul>

    <h3>Suas correções e orientações</h3>
    <div className="biblioteca-orientar">
      <textarea value={orientacao} maxLength={600} rows={2} aria-label="Nova orientação para a Ísis"
        placeholder="Ex.: campo de observação da vistoria não precisa de cópia." onChange={e => setOrientacao(e.target.value)} />
      <button type="button" disabled={!!ocupado || !orientacao.trim()} onClick={orientar}>Ensinar a Ísis</button>
    </div>
    <ul>{dados?.correcoes.map(c => <li key={c.id}>
      <span><strong>{c.padrao ? `${c.correto === 'e-erro' ? 'É problema' : 'Não é problema'}: ${c.padrao}` : 'Orientação'}</strong>
        <small>{c.explicacao} · {data(c.em)} · {c.autor}{c.servico ? ` · ${c.servico}` : ''}</small></span>
      <button type="button" disabled={!!ocupado} onClick={() => remover('correcoes', c.id, c.explicacao)}>Remover</button>
    </li>)}</ul>

    <h3>Aprendido nas auditorias</h3>
    <ul>{dados?.aprendizados.slice(0, 50).map(a => <li key={a.id}>
      <span><strong>{a.padrao}</strong><small>Confirmado {a.confirmado}× · descartado {a.descartado}× · a verificar {a.verificar}× · {a.motivo}</small></span>
      <button type="button" disabled={!!ocupado} onClick={() => remover('aprendizados', a.id, a.padrao)}>Remover</button>
    </li>)}</ul>
    {dados?.aprendizados.length > 50 && <p><small>Mostrando os 50 mais recentes de {dados.aprendizados.length}.</small></p>}
  </details>;
}
