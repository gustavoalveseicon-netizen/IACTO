import { useState } from 'react';
import { Download, File as IconeArquivo, Paperclip, Trash2 } from 'lucide-react';
import { LIMITES } from '../../lib/modelo.js';
import { formatarDataHora, formatarTamanho } from './formatos.js';

const lerArquivo = (arquivo) => new Promise((resolver, rejeitar) => {
  const leitor = new FileReader();
  leitor.onload = () => resolver(String(leitor.result));
  leitor.onerror = () => rejeitar(leitor.error);
  leitor.readAsDataURL(arquivo);
});

// Anexos: envio (respeitando os limites), lista com tamanho, download e exclusão. Baixar é permitido a todos.
export default function TarefaAnexos({ ctx, tarefa }) {
  const editavel = ctx.pode.editarTarefas;
  const [erros, setErros] = useState([]);
  const [enviando, setEnviando] = useState(false);

  async function anexar(evento) {
    const arquivos = [...evento.target.files];
    evento.target.value = '';
    if (!arquivos.length) return;
    setEnviando(true);
    const falhas = [];
    let total = tarefa.anexos.length;
    for (const arquivo of arquivos) {
      if (total >= LIMITES.anexosPorTarefa) {
        falhas.push(`“${arquivo.name}” não foi anexado: o limite é de ${LIMITES.anexosPorTarefa} anexos por tarefa.`);
      } else if (arquivo.size > LIMITES.bytesPorAnexo) {
        falhas.push(`“${arquivo.name}” tem ${formatarTamanho(arquivo.size)}; o limite é de ${formatarTamanho(LIMITES.bytesPorAnexo)} por arquivo.`);
      } else if (arquivo.size === 0) {
        falhas.push(`“${arquivo.name}” está vazio.`);
      } else {
        try {
          const dados = await lerArquivo(arquivo);
          const anexado = ctx.despachar({ tipo: 'ANEXO_ADICIONAR', tarefaId: tarefa.id, anexo: { nome: arquivo.name, tamanho: arquivo.size, tipo: arquivo.type, dados } });
          if (anexado) total += 1;
          else falhas.push(`Não foi possível anexar “${arquivo.name}”.`);
        } catch {
          falhas.push(`Não foi possível ler “${arquivo.name}”.`);
        }
      }
    }
    setErros(falhas);
    setEnviando(false);
  }

  return (
    <section className="ot-tarefa-secao" aria-labelledby="ot-tarefa-anexos">
      <h3 id="ot-tarefa-anexos" className="ot-tarefa-secao-titulo">Anexos ({tarefa.anexos.length}/{LIMITES.anexosPorTarefa})</h3>
      {tarefa.anexos.length > 0 ? (
        <ul className="ot-anexos" role="list">
          {tarefa.anexos.map((anexo) => (
            <li key={anexo.id} className="ot-anexo">
              {anexo.tipo?.startsWith('image/') && anexo.dados ? <img className="ot-anexo-miniatura" src={anexo.dados} alt="" /> : <span className="ot-anexo-icone" aria-hidden="true"><IconeArquivo size={20} /></span>}
              <div className="ot-anexo-info">
                <span className="ot-anexo-nome">{anexo.nome}</span>
                <span className="ot-muted">{formatarTamanho(anexo.tamanho)} · {formatarDataHora(anexo.em)}</span>
              </div>
              <a className="ot-btn ot-btn--pequeno" href={anexo.dados} download={anexo.nome} aria-label={`Baixar ${anexo.nome}`}><Download size={14} aria-hidden="true" /> Baixar</a>
              {editavel && (
                <button type="button" className="ot-icone-botao" aria-label={`Excluir o anexo ${anexo.nome}`} onClick={() => ctx.despachar({ tipo: 'ANEXO_EXCLUIR', tarefaId: tarefa.id, anexoId: anexo.id })}><Trash2 size={15} /></button>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="ot-muted">Nenhum anexo.</p>}
      {editavel && (
        <div>
          <label className={`ot-btn ot-btn--pequeno ot-anexo-enviar${enviando || tarefa.anexos.length >= LIMITES.anexosPorTarefa ? ' ot-anexo-enviar--desativado' : ''}`}>
            <Paperclip size={14} aria-hidden="true" /> {enviando ? 'Enviando…' : 'Anexar arquivo'}
            <input type="file" multiple className="ot-sr-only" disabled={enviando || tarefa.anexos.length >= LIMITES.anexosPorTarefa} onChange={anexar} />
          </label>
          <p className="ot-muted">Até {formatarTamanho(LIMITES.bytesPorAnexo)} por arquivo e {LIMITES.anexosPorTarefa} anexos por tarefa.</p>
        </div>
      )}
      {erros.length > 0 && (
        <div className="ot-anexo-erros" role="alert">{erros.map((erro) => <p key={erro} className="ot-erro">{erro}</p>)}</div>
      )}
    </section>
  );
}
