import { useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { ambientes as AMBIENTES } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';

// Mostra o que o login automático descobriu: acesso recusado, indisponível ou quantos clientes serão consultados.
function textoAcesso(acesso, padrao) {
  if (!acesso || acesso.estado === 'verificando') return `${padrao} · entrando…`;
  if (acesso.estado === 'acesso_necessario') return `${padrao} · acesso necessário: outra credencial será pedida`;
  if (acesso.estado === 'indisponivel') return `${padrao} · ambiente indisponível agora`;
  return `${padrao} · ${acesso.clientes.length} cliente(s): ${acesso.clientes.map((cliente) => cliente.nome).join(', ') || 'nenhum'}`;
}

// Tela 03 · Seleção de ambientes. `resumo` é o texto seguro do critério (CPF/e-mail mascarados).
export default function SelecaoAmbientes({ resumo, rotuloAcao = 'Iniciar verificação ao vivo', inicial, acessos = {}, aoVoltar, aoIniciar, titulo = 'Selecione os ambientes' }) {
  const [selecionados, setSelecionados] = useState(() => new Set(inicial?.length ? inicial : AMBIENTES.map((item) => item.key)));
  const todos = selecionados.size === AMBIENTES.length;

  function alternar(chave) {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(chave)) novo.delete(chave); else novo.add(chave);
      return novo;
    });
  }

  return (
    <section className="aos-box vc-form" aria-labelledby="vc-ambientes-titulo">
      <span className="eyebrow">ETAPA 2 DE 3</span>
      <p className="vc-criterio">{resumo}</p>
      <h2 id="vc-ambientes-titulo">{titulo}</h2>
      <p className="aos-muted">Você pode consultar um ambiente, vários ou todos. Cada ambiente usa a conta informada no acesso; se ela não for aceita, você poderá informar outra só para aquele ambiente.</p>

      <label className="vc-todos">
        <input type="checkbox" checked={todos} onChange={(event) => setSelecionados(new Set(event.target.checked ? AMBIENTES.map((item) => item.key) : []))} />
        Selecionar todos
        <span className="vc-contagem" role="status">{selecionados.size} de {AMBIENTES.length} ambientes selecionados</span>
      </label>

      <ul className="vc-ambientes">
        {AMBIENTES.map((item) => (
          <li key={item.key}>
            <label className={selecionados.has(item.key) ? 'vc-ambiente vc-ambiente--ativo' : 'vc-ambiente'}>
              <input type="checkbox" checked={selecionados.has(item.key)} onChange={() => alternar(item.key)} />
              <span>
                <strong>{item.label}</strong>
                <small>{textoAcesso(acessos[item.key], item.key === 'acto' ? 'Ambiente padrão' : 'Ambiente ACTO')}</small>
              </span>
              <em>{selecionados.has(item.key) ? 'Selecionado' : 'Não selecionado'}</em>
            </label>
          </li>
        ))}
      </ul>

      <div className="vc-acoes">
        <button type="button" className="aos-secondary" onClick={aoVoltar}><ArrowLeft size={15} /> Voltar</button>
        <button type="button" className="aos-primary" disabled={!selecionados.size} onClick={() => aoIniciar(AMBIENTES.filter((item) => selecionados.has(item.key)).map((item) => item.key))}><Play size={15} /> {rotuloAcao}</button>
      </div>
    </section>
  );
}
