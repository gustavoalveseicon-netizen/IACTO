// Regras resumidas dos manuais ACTO/IACTO enviados pela equipe, usadas pela Ísis na revisão do QA.
// Cada bloco recebe só as regras do seu assunto. A ordem é a prioridade quando o modelo é pequeno.
export const MANUAIS = {
  construcao: 'Manual de construção de processos no ACTO',
  passos: 'Primeiros passos ACTO',
  propriedades: 'Propriedades por tipo de campo',
  cep: 'Integração de CEP e seus parâmetros',
  acessos: 'Acessos - Configuração',
  iacto: 'Manual do Usuário IACTO',
  completo: 'Manual ACTO completo (equipe, v7)',
  implantacao: 'Regras da Implantação IA',
};

const regra = (blocos, manual, texto) => ({ blocos: blocos.split(' '), manual, texto });

export const REGRAS = [
  regra('roteamento', 'iacto', 'Toda etapa precisa de saída: ação com destino ou "Finalizar o Fluxo". A última deve encerrar o fluxo.'),
  regra('roteamento', 'construcao', 'Toda decisão precisa de destino. Devolução, reprovação e retrabalho precisam de destino definido; voltar a uma etapa anterior para correção é válido. Nenhuma rota pode encerrar indevidamente.'),
  regra('estruturas', 'passos', 'Cada etapa exige ao menos uma estrutura administradora e uma executora, senão o fluxo fica inativo. Acompanhamento é opcional: sua ausência não é erro.'),
  regra('estruturas', 'passos', 'Administradora só distribui o protocolo; executora atende e avança; acompanhamento só visualiza. Sem executor a solicitação não chega a ninguém.'),
  regra('integracoes', 'cep', 'Integração precisa de nome, integração de serviço, parâmetro de entrada com origem (campo do formulário, valor fixo ou JSON) e saídas ligadas a campos.'),
  regra('integracoes', 'cep', 'CEP: entrada "CEP". Saídas usuais: nomeAbreviado ou nome (logradouro), nomeBairro, nomeLocalidade (cidade), siglaUf, descricaoTipo (tipo), latitude e longitude. O nome do parâmetro é o da API e pode diferir do nome do campo. numero e complemento podem vir vazios.'),
  regra('roteamento', 'completo', 'Uma ação pode ter vários destinos (etapas paralelas); nesse caso é preciso dependência para o fluxo não encerrar antes das etapas obrigatórias.'),
  regra('integracoes', 'completo', 'Com um botão de integração no formulário, a integração só dispara ao clicar nele: isso não é defeito.'),
  regra('integracoes', 'completo', 'Integração de entidade de negócio: entradas usam "Filtro.NOME_DO_CAMPO" com o nome gravado na entidade, em maiúsculas; "_id.$oid" é usado para atualizar o registro em vez de criar outro.'),
  regra('copias campos', 'completo', 'Entidade de negócio traz dados gravados por outros serviços: campos preenchidos por ela não precisam de cópia.'),
  regra('copias campos', 'propriedades', 'Também preenchem um campo sem cópia: "Preencher automaticamente o campo com", valor inicial, texto de conteúdo, critério de data, fórmula (concatenar, número, decimal, moeda, hora, diferença entre datas) e checkbox marcada por responsabilidade.'),
  regra('copias', 'iacto', 'Cópia de campo leva o valor de uma etapa anterior para a seguinte. Só é necessária quando o dado precisa ser reaproveitado e não tem outra origem.'),
  regra('campos integracoes', 'propriedades', 'Obrigatório impede o avanço se estiver vazio. Campo obrigatório sem forma de preenchimento (oculto ou não editável e sem origem de valor) é problema.'),
  regra('campos', 'propriedades', 'Oculto é diferente de invisível (depende de outra resposta) e de não editável; "Ocultar no PDF" afeta só o PDF. Nenhum deles é erro por si só.'),
  regra('roteamento campos', 'construcao', 'Condições e fórmulas usam o valor interno da opção (ex.: exibido "Deferido", valor 1), inclusive maiúsculas e minúsculas; não exija o texto visível.'),
  regra('campos', 'construcao', 'Prefixos usuais: TXT_, TXA_, RAD_, CBO_, CHK_, DT_, ARQ_, ENT_, LBL_. Nome fora do padrão é no máximo informativa.'),
  regra('roteamento', 'construcao', 'Alerta, evento, PDF e dependência existem só quando há necessidade: a ausência não é erro. {ETAPAATUAL/EXECUTORATUAL} pode não ser quem deve agir após mudar de etapa: marque "verificar".'),
  regra('estruturas', 'acessos', 'Usuários são vinculados às estruturas no menu Acessos; os dados recebidos não mostram quem está em cada estrutura.'),
  regra('integracoes', 'implantacao', 'Parâmetro é entrada e/ou saída e tem uma única origem: campo (escolhido, sem valor fixo), valor fixo (preenchido, sem campo) ou estrutura JSON. Exceção: "EntidadeNegocio" com valor fixo do nome da entidade e sem campo está correto. Integração sem parâmetros não faz nada.'),
  regra('campos', 'implantacao', 'Fórmula (Caixa de Texto com máscara numérica, moeda, concatenar ou diferença de datas): {código} deve ser de campo do formulário e nunca o próprio; número fixo só como {CTE10}, pois algarismo fora de chaves é lido como código. Diferença de datas: exatamente {data maior}-{data menor} com formato. "FRM" maiúsculo vira JavaScript, sem {HOJE}/{CTE}.'),
  regra('campos', 'implantacao', 'Máscara só em Caixa de Texto. Endereço em 8 campos, seções por Label, máscara de CPF/CNPJ/CEP/celular e Entidade de Negócio para cadastro existente são convenções: no máximo informativa.'),
  regra('copias', 'implantacao', 'Cópia só entre etapas diferentes e campos do mesmo tipo; cópia repetida é desnecessária.'),
  regra('roteamento', 'implantacao', 'Destino nunca é a própria etapa; ação que encerra antes do fim interrompe o processo; etapa que nenhuma ação alcança indica destino faltando. Ações iguais repetidas são duplicidade.'),
  regra('integracoes', 'construcao', 'Não há padrão documentado para integração de CPF: não presuma parâmetros nem retornos.'),
  regra('roteamento estruturas integracoes campos copias', 'construcao', 'Configurado não é o mesmo que validado: não afirme que funciona em execução. Exemplos dos manuais (serviços, IDs, CEPs) não são requisitos deste serviço.'),
];

export function regrasPara(etapa) {
  const presentes = new Set([
    etapa.acoes && 'roteamento', etapa.estruturaExecucao && 'estruturas', etapa.integracoes && 'integracoes',
    etapa.campos && 'campos', etapa.copias && 'copias',
  ]);
  return REGRAS.filter(r => r.blocos.some(b => presentes.has(b)));
}
