import { useId, useState } from 'react';
import { HelpCircle } from 'lucide-react';

// Quadro de dúvida da Ísis: título, opções e outra resposta.
export default function CartaoPergunta({ perguntas, respondida, ocupado, onResponder }) {
  const id = useId();
  const [marcadas, setMarcadas] = useState(() => perguntas.map(() => []));
  const [outras, setOutras] = useState(() => perguntas.map(() => ''));
  const [aviso, setAviso] = useState('');
  const travado = Boolean(respondida) || ocupado;

  const trocar = (lista, i, valor) => lista.map((item, j) => (j === i ? valor : item));

  function marcar(i, rotulo, multipla) {
    setAviso('');
    setMarcadas((atual) => trocar(atual, i, !multipla ? [rotulo]
      : atual[i].includes(rotulo) ? atual[i].filter((r) => r !== rotulo) : [...atual[i], rotulo]));
    if (!multipla) setOutras((atual) => trocar(atual, i, ''));
  }

  function escrever(i, valor, multipla) {
    setAviso('');
    setOutras((atual) => trocar(atual, i, valor));
    if (!multipla && valor) setMarcadas((atual) => trocar(atual, i, []));
  }

  const texto = (respostas) => perguntas.map((p, i) => `${p.titulo || p.pergunta}: ${respostas[i]}`).join('\n');

  function enviar(evento) {
    evento.preventDefault();
    const respostas = perguntas.map((_, i) => [...marcadas[i], outras[i].trim()].filter(Boolean).join(', '));
    if (respostas.some((r) => !r)) return setAviso('Escolha uma opção ou escreva a resposta.');
    onResponder(texto(respostas));
  }

  return (
    <form className={`isis-pergunta${respondida ? ' isis-pergunta--respondida' : ''}`} onSubmit={enviar}>
      {perguntas.map((p, i) => (
        <fieldset key={i} disabled={travado}>
          <legend><HelpCircle size={15} aria-hidden="true" />{p.titulo || `Pergunta ${i + 1}`}</legend>
          {p.pergunta && <p>{p.pergunta}</p>}
          {p.opcoes.map((o) => (
            <label key={o.rotulo} className="isis-pergunta-opcao">
              <input type={p.multipla ? 'checkbox' : 'radio'} name={`${id}-${i}`} checked={marcadas[i].includes(o.rotulo)} onChange={() => marcar(i, o.rotulo, p.multipla)} />
              <span><b>{o.rotulo}</b>{o.descricao && <small>{o.descricao}</small>}</span>
            </label>
          ))}
          <input type="text" className="isis-pergunta-outra" value={outras[i]} onChange={(e) => escrever(i, e.target.value, p.multipla)}
            placeholder={p.opcoes.length ? 'Outra resposta…' : 'Sua resposta…'} aria-label={`Outra resposta: ${p.titulo || p.pergunta}`} />
        </fieldset>
      ))}
      {aviso && <p className="isis-pergunta-aviso" role="alert">{aviso}</p>}
      {!respondida && <div className="isis-pergunta-acoes">
        <button type="button" className="aos-secondary" disabled={ocupado} onClick={() => onResponder(texto(perguntas.map(() => 'sem preferência, decida o mais razoável e siga')))}>Pular</button>
        <button type="submit" className="aos-primary" disabled={ocupado}>Enviar resposta</button>
      </div>}
    </form>
  );
}
