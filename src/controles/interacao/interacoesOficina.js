// Motor de interação da oficina nova.
//
// Mantém a mesma superfície que o sistema antigo (registrar, acionar,
// descrever, atualizar, reiniciar, estado, listar, resumo) para o restante do
// jogo não precisar saber que as máquinas foram trocadas. Cada peça clicável é
// uma caixa invisível que carrega idEquipamento + idPeca; o controlador
// correspondente decide o movimento e devolve a frase do HUD.

export function criarSistemaInteracoesOficina({ aoInteragir } = {}) {
  const instancias = new Map();
  let totalPecas = 0;
  let totalAcoes = 0;

  function registrar(montada) {
    const controle = montada.controle;
    if (!controle) return null;

    const inst = {
      id: montada.id,
      nome: montada.nome,
      montada,
      controle,
      estado: controle.estado ?? {},
      controladores: controle.controladores,
      proxies: montada.interativas ?? [],
      mixer: montada.mixer ?? null,
      tempo: 0
    };

    totalPecas += inst.proxies.length;
    totalAcoes += new Set(controle.controladores.values()).size;

    instancias.set(montada.id, inst);
    return inst;
  }

  function acionar(alvo) {
    const dados = alvo?.userData;
    const id = dados?.idEquipamento;
    const idPeca = dados?.idPeca;
    if (!id || !idPeca) return null;

    const inst = instancias.get(id);
    if (!inst) return null;

    const controlador = inst.controladores.get(idPeca);
    if (!controlador?.acionar) return null;

    const resposta = controlador.acionar(alvo) ?? null;
    aoInteragir?.({ instancia: inst, id, idPeca, resposta, alvo });
    return resposta;
  }

  function descrever(alvo) {
    const dados = alvo?.userData;
    const rotulo = dados?.nomeEquipamento || alvo?.name;
    const inst = instancias.get(dados?.idEquipamento);
    if (!inst || !dados?.idPeca) return rotulo ?? null;

    return dados.descricao ? `${rotulo} · ${dados.descricao}` : rotulo;
  }

  function atualizar(delta) {
    for (const inst of instancias.values()) {
      inst.tempo += delta;

      inst.controle.atualizar?.(delta);

      // Vários alvos podem apontar para o mesmo controlador (as três castanhas
      // do mandril, por exemplo); atualiza cada um só uma vez.
      const vistos = new Set();
      for (const controlador of inst.controladores.values()) {
        if (vistos.has(controlador)) continue;
        vistos.add(controlador);
        controlador.atualizar?.(delta);
      }

      inst.mixer?.update(delta);
    }
  }

  function reiniciar() {
    for (const inst of instancias.values()) {
      inst.controle.reiniciar?.();
      inst.mixer?.stopAllAction();
    }
  }

  function estado(id) {
    return instancias.get(id)?.estado ?? null;
  }

  function listar() {
    return [...instancias.keys()];
  }

  function resumo() {
    return {
      maquinas: instancias.size,
      pecas: totalPecas,
      acoes: totalAcoes
    };
  }

  return { registrar, acionar, descrever, atualizar, reiniciar, estado, listar, resumo };
}
