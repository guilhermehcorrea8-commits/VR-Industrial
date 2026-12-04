// Missões de treinamento. Cada passo aponta para o `idPeca` de uma peça real
// do scene.glb (ver CATALOGO_OFICINA em src/cena/maquinasOficina.js), então a missão quebra
// visualmente se a peça for renomeada ou deixar de ser preservada na mescla —
// que é exatamente o comportamento desejado.
//
// Três modos de uso:
//   "treino"   — uma missão só, com avaliação ao final;
//   "campanha" — as seis missões em sequência, avaliadas uma a uma;
//   "livre"    — sem pontuação, só exploração e resposta das máquinas.
//
// A pontuação premia precisão: acerto vale 100, mais um bônus de até 50 que
// cai conforme o tempo gasto no passo. Erro custa 15 e derruba a precisão.

const MISSOES = [
  {
    id: "seguranca",
    titulo: "Reconhecimento de segurança",
    resumo: "Extintor, armário, quadro elétrico e as emergências da CNC e da furadeira.",
    objetivo: "Reconheça os dispositivos de segurança e teste o rearme das duas paradas de emergência.",
    briefing:
      "Antes de energizar qualquer célula, o operador reconhece os pontos de " +
      "combate a incêndio, o quadro elétrico e as paradas de emergência. " +
      "Acione e rearme as duas paradas para confirmar que a oficina volta a " +
      "ficar liberada depois de uma emergência.",
    passos: [
      { alvo: "Extintor de incêndio", nome: "Extintor de incêndio", dica: "Confira o manômetro e o lacre do extintor." },
      { alvo: "Armário de emergências", nome: "Armário de emergências", dica: "O armário guarda chaves e EPIs de emergência." },
      { alvo: "Quadro elétrico", nome: "Quadro elétrico", dica: "O quadro distribui a energia da oficina." },
      { alvo: "Parada de emergência da CNC", idPeca: "botao_emergencia_cnc", dica: "O cogumelo vermelho corta o ciclo da CNC imediatamente." },
      { alvo: "Reame a parada de emergência da CNC", idPeca: "botao_emergencia_cnc", dica: "Gire o cogumelo para liberar a CNC depois da emergência." },
      { alvo: "Parada de emergência da furadeira", idPeca: "botao_emergencia_furadeira", dica: "A emergência da furadeira fica no painel lateral." },
      { alvo: "Reame a parada de emergência da furadeira", idPeca: "botao_emergencia_furadeira", dica: "Rearme para devolver a furadeira ao estado liberado." }
    ]
  },
  {
    id: "furadeira",
    titulo: "Preparar a furadeira de coluna",
    resumo: "Mandril, broca, alavanca de avanço e a sequência de ligação.",
    objetivo: "Prepare a furadeira de coluna para furar uma peça com segurança.",
    briefing:
      "A furadeira de coluna concentra quase todos os erros de preparação da " +
      "oficina: broca solta, mandril aberto e avanço acionado com o motor " +
      "parado. Troque a broca na ordem correta, teste o avanço e só então " +
      "ligue o eixo.",
    passos: [
      { alvo: "Abra o mandril da furadeira", idPeca: "mandril_furadeira", dica: "Abra as castanhas para encaixar a broca." },
      { alvo: "Broca da furadeira", idPeca: "broca_furadeira", dica: "Confira se a broca está centrada e sem folga." },
      { alvo: "Feche o mandril da furadeira", idPeca: "mandril_furadeira", dica: "Feche as castanhas apertando a chave do mandril." },
      { alvo: "Alavanca de avanço", idPeca: "alavanca_avanco_furadeira", dica: "Um acionamento desce o mandril e retorna ao topo." },
      { alvo: "Botão verde de ligação", idPeca: "botao_liga_furadeira", dica: "Ligue a rotação com a broca já presa." },
      { alvo: "Botão vermelho de parada", idPeca: "botao_parada_furadeira", dica: "Interrompa a rotação antes de trocar a peça." },
      { alvo: "Parada de emergência da furadeira", idPeca: "botao_emergencia_furadeira", dica: "Encerre o treino acionando a emergência." },
      { alvo: "Reame a parada de emergência da furadeira", idPeca: "botao_emergencia_furadeira", dica: "Deixe a máquina liberada para o próximo operador." }
    ]
  },
  {
    id: "cnc",
    titulo: "Operar o centro de usinagem",
    resumo: "Broca no cone, ciclo, parada e rearme da emergência.",
    objetivo: "Confira a ferramenta e percorra a sequência de ciclo e parada da CNC.",
    briefing:
      "O centro de usinagem só aceita ciclo com a ferramenta conferida e a " +
      "emergência liberada. Confira a broca no cone, inicie o ciclo, pare pelo " +
      "botão vermelho e teste a parada de emergência com rearme.",
    passos: [
      { alvo: "Broca da CNC", idPeca: "broca_cnc", dica: "Confira o aperto da broca no cone antes do ciclo." },
      { alvo: "Botão verde de ciclo da CNC", idPeca: "botao_liga_cnc", dica: "O ciclo só inicia com a emergência liberada." },
      { alvo: "Botão vermelho de parada da CNC", idPeca: "botao_parada_cnc", dica: "A parada interrompe o ciclo sem cortar a energia." },
      { alvo: "Parada de emergência da CNC", idPeca: "botao_emergencia_cnc", dica: "A emergência corta a energia do ciclo imediatamente." },
      { alvo: "Reame a parada de emergência da CNC", idPeca: "botao_emergencia_cnc", dica: "Gire o cogumelo para liberar a máquina." }
    ]
  },
  {
    id: "torno",
    titulo: "Preparar o torno mecânico",
    resumo: "Mandril, porta-ferramentas, volantes e ligação do eixo.",
    objetivo: "Prepare o torno e percorra a rotação e a parada do mandril.",
    briefing:
      "No torno, a peça gira presa no mandril e a ferramenta avança pelos " +
      "volantes. Abra e feche as castanhas com a máquina parada, troque a " +
      "ferramenta, desloque o carro e só então ligue o eixo.",
    passos: [
      { alvo: "Abra o mandril do torno", idPeca: "mandril_torno", dica: "Abra as castanhas para encaixar a peça." },
      { alvo: "Feche o mandril do torno", idPeca: "mandril_torno", dica: "Feche as castanhas com firmeza, sem esmagar a peça." },
      { alvo: "Alavanca do porta-ferramentas", idPeca: "alavanca_porta_ferramenta", dica: "Trave a ferramenta antes de ligar o giro." },
      { alvo: "Volante médio do carro", idPeca: "volante_medio_torno", dica: "Gire o volante para aproximar o carro da peça." },
      { alvo: "Volante superior do contraponto", idPeca: "volante_superior_torno", dica: "O contraponto estabiliza peças longas." },
      { alvo: "Botão verde de ligação do torno", idPeca: "botao_liga_torno", dica: "O giro só é liberado com o mandril fechado." },
      { alvo: "Botão vermelho de desligamento do torno", idPeca: "botao_desliga_torno", dica: "Desligue o eixo antes de soltar a peça." }
    ]
  },
  {
    id: "bancada",
    titulo: "Organizar a bancada industrial",
    resumo: "Gavetas e portas dos armários, abrindo e fechando na ordem.",
    objetivo: "Conheça o estoque da bancada industrial e devolva as portas ao lugar.",
    briefing:
      "A bancada industrial guarda ferramentas em nove gavetas e seis portas. " +
      "Abra as gavetas certas, confira os armários e feche o que foi aberto " +
      "para manter a oficina organizada.",
    passos: [
      { alvo: "Abra a gaveta A01", idPeca: "gaveta_industrial_a01", dica: "Puxe a gaveta pelo puxador frontal." },
      { alvo: "Feche a gaveta A01", idPeca: "gaveta_industrial_a01", dica: "Empurre até o batente para fechar por completo." },
      { alvo: "Abra a gaveta B03", idPeca: "gaveta_industrial_b03", dica: "A fileira B guarda as ferramentas de medição." },
      { alvo: "Abra a porta externa esquerda", idPeca: "porta_industrial_esq_1", dica: "A porta externa dá acesso ao armário esquerdo." },
      { alvo: "Abra a porta externa direita", idPeca: "porta_industrial_dir_1", dica: "Abra as duas portas para acessar o estoque." },
      { alvo: "Feche a porta externa esquerda", idPeca: "porta_industrial_esq_1", dica: "Feche a porta antes de sair da bancada." }
    ]
  },
  {
    id: "ajustagem",
    titulo: "Ajustagem e prensa manual",
    resumo: "Morsas, gaveta, porta, prensa e a broca de bancada.",
    objetivo: "Percorra a bancada de ajustagem, acione a prensa e confira as peças.",
    briefing:
      "Ajustagem é acabamento manual: a peça fica na morsa, as ferramentas de " +
      "apoio ficam nas gavetas e a prensa manual fecha o serviço. Inspecione a " +
      "morsa, organize o armário e acione a prensa com a base conferida.",
    passos: [
      { alvo: "Morsa traseira esquerda", idPeca: "morsa_morsas_1_1", dica: "Confira o aperto e o alinhamento da morsa." },
      { alvo: "Abra a gaveta 02 da bancada de morsas", idPeca: "gaveta_morsas_1_02", dica: "As peças de apoio ficam na segunda gaveta." },
      { alvo: "Abra a porta esquerda do armário de morsas", idPeca: "porta_morsas_1_esq", dica: "O armário guarda as peças menores." },
      { alvo: "Alavanca da prensa", idPeca: "alavanca_prensa", dica: "Gire a manivela para prensar e retornar." },
      { alvo: "Base da prensa", idPeca: "base_prensa", dica: "Confira a mesa de aço que recebe a peça." },
      { alvo: "Broca 01 da bancada", idPeca: "Broca_ou_grupo_01", dica: "Selecione a broca de bancada para o acabamento." }
    ]
  }
];

const IDS_DA_LINHA = new Set();
const NOMES_DA_LINHA = new Set();

for (const missao of MISSOES) {
  for (const passo of missao.passos) {
    if (passo.idPeca) IDS_DA_LINHA.add(passo.idPeca);
    if (passo.nome) NOMES_DA_LINHA.add(passo.nome);
  }
}

// Peça que participa da linha de produção do item (em qualquer etapa). Serve
// para separar "falta a peça deste passo" de um objeto que simplesmente não
// aceita interação naquele momento.
export function pertenceALinha(objeto) {
  const id = objeto?.userData?.idPeca;
  const nome = objeto?.userData?.nomeEquipamento;
  return Boolean((id && IDS_DA_LINHA.has(id)) || (nome && NOMES_DA_LINHA.has(nome)));
}

export function medalhaDe(precisao, erros) {
  if (erros === 0 && precisao >= 99) return { id: "ouro", nome: "Ouro" };
  if (precisao >= 85) return { id: "prata", nome: "Prata" };
  return { id: "bronze", nome: "Bronze" };
}

const BASE_ACERTO = 100;
const PENALIDADE = 15;
const BONUS_MAX = 50;
const JANELA_BONUS = 20;

const TOTAL_PASSOS = MISSOES.reduce((soma, m) => soma + m.passos.length, 0);

export function criarMissoes({
  ui,
  painelVR,
  aoAtualizar,
  aoPontuar,
  aoConcluirMissao,
  aoIniciarMissao
} = {}) {
  let modo = "livre";
  let ativo = false;
  let concluido = false;

  let missaoAtual = 0;
  let passoAtual = 0;

  let pontos = 0;
  let acertos = 0;
  let erros = 0;

  let pontosMissao = 0;
  let acertosMissao = 0;
  let errosMissao = 0;

  let inicioExecucao = 0;
  let inicioMissao = 0;
  let inicioPasso = 0;
  let pausadoEm = 0;

  function agora() {
    return pausadoEm || performance.now();
  }

  function missaoCorrente() {
    return MISSOES[missaoAtual] ?? null;
  }

  function passoCorrente() {
    return missaoCorrente()?.passos[passoAtual] ?? null;
  }

  function titulo() {
    if (modo === "livre") return "Exploração livre";
    if (concluido) return `${missaoCorrente()?.titulo ?? ""} · concluído`;
    return missaoCorrente()?.titulo ?? "Todas as missões concluídas";
  }

  function textoPasso() {
    if (modo === "livre") return "Explore a oficina e experimente os comandos de cada máquina.";
    if (concluido) return "Treinamento concluído. Confira sua avaliação.";
    const passo = passoCorrente();
    return passo ? `Selecione: ${passo.alvo}` : "Treinamento concluído.";
  }

  function feitosGlobais() {
    let soma = 0;
    for (let i = 0; i < missaoAtual; i++) soma += MISSOES[i].passos.length;
    return soma + passoAtual;
  }

  function precisaoDe(a, e) {
    const total = a + e;
    return total === 0 ? 100 : Math.round((a / total) * 100);
  }

  function publicar() {
    const missao = missaoCorrente();
    // No modo livre e depois da conclusão não há passo a destacar: a HUD e o
    // indicador 3D mostram o estado de exploração, não a primeira missão.
    const passo = ativo && modo !== "livre" ? passoCorrente() : null;
    const totalMissao = missao?.passos.length ?? 0;

    if (ui) {
      ui.missao?.(`${titulo()} — ${textoPasso()}`);
      ui.placar?.(pontos, feitosGlobais(), TOTAL_PASSOS);
      ui.objetivo?.({
        modo,
        ativo,
        concluido,
        missao: titulo(),
        passo,
        feitos: passoAtual,
        total: totalMissao,
        feitosGlobais: feitosGlobais(),
        totalGlobal: TOTAL_PASSOS,
        pontos,
        acertos,
        erros,
        precisao: precisaoDe(acertos, erros)
      });
    }

    if (painelVR) {
      painelVR.definirMissao(titulo());
      painelVR.definirPlacar(`${pontos} pts · ${feitosGlobais()}/${TOTAL_PASSOS}`);
      painelVR.exibir(textoPasso());
    }

    aoAtualizar?.(passo);
  }

  function reiniciarContadoresMissao() {
    pontosMissao = 0;
    acertosMissao = 0;
    errosMissao = 0;
    inicioMissao = agora();
    inicioPasso = agora();
  }

  function estatisticasMissao() {
    const missao = missaoCorrente();
    const ultima = modo !== "campanha" || missaoAtual >= MISSOES.length - 1;
    return {
      modo,
      indice: missaoAtual,
      id: missao?.id ?? "",
      titulo: missao?.titulo ?? "",
      passos: missao?.passos.length ?? 0,
      pontos: Math.max(0, pontosMissao),
      pontosAcumulados: pontos,
      acertos: acertosMissao,
      erros: errosMissao,
      precisao: precisaoDe(acertosMissao, errosMissao),
      duracao: Math.max(0, (agora() - inicioMissao) / 1000),
      ultima,
      proxima: !ultima,
      medalha: medalhaDe(precisaoDe(acertosMissao, errosMissao), errosMissao)
    };
  }

  function estatisticasGerais() {
    return {
      modo,
      pontos,
      acertos,
      erros,
      precisao: precisaoDe(acertos, erros),
      duracao: Math.max(0, (agora() - inicioExecucao) / 1000),
      medalha: medalhaDe(precisaoDe(acertos, erros), erros)
    };
  }

  function concluirMissao() {
    concluido = true;
    ativo = false;
    publicar();
    const estatisticas = estatisticasMissao();
    estatisticas.geral = estatisticasGerais();
    aoConcluirMissao?.(estatisticas);
  }

  function avancar() {
    passoAtual += 1;

    if (passoAtual >= (missaoCorrente()?.passos.length ?? 0)) {
      concluirMissao();
      return;
    }

    inicioPasso = agora();
    publicar();
  }

  function registrar(objeto) {
    if (!ativo || concluido) return "ignorado";

    const missao = missaoCorrente();
    if (!missao) return "ignorado";

    const passo = missao.passos[passoAtual];
    const id = objeto?.userData?.idPeca;
    const nome = objeto?.userData?.nomeEquipamento;

    // Sem alvo declarado no passo, nada pode ser considerado acerto.
    const acertou = Boolean(passo.idPeca || passo.nome) &&
      (passo.idPeca ? id === passo.idPeca : nome === passo.nome);

    if (acertou) {
      const decorrido = Math.max(0, (agora() - inicioPasso) / 1000);
      const bonus = Math.round(BONUS_MAX * Math.max(0, 1 - decorrido / JANELA_BONUS));
      const ganho = BASE_ACERTO + bonus;

      pontos += ganho;
      pontosMissao += ganho;
      acertos += 1;
      acertosMissao += 1;

      aoPontuar?.({ tipo: "acerto", ganho, bonus, pontos, passo: passoAtual, total: missao.passos.length });
      avancar();
      return "acerto";
    }

    pontos = Math.max(0, pontos - PENALIDADE);
    pontosMissao -= PENALIDADE;
    erros += 1;
    errosMissao += 1;

    aoPontuar?.({ tipo: "erro", ganho: -PENALIDADE, bonus: 0, pontos, passo: passoAtual });
    publicar();
    return "erro";
  }

  function iniciar(novoModo = "treino", indice = 0) {
    modo = novoModo;

    if (modo === "livre") {
      ativo = false;
      concluido = false;
      missaoAtual = 0;
      passoAtual = 0;
      pontos = 0;
      acertos = 0;
      erros = 0;
      pontosMissao = 0;
      acertosMissao = 0;
      errosMissao = 0;
      pausadoEm = 0;
      publicar();
      return;
    }

    missaoAtual = Math.max(0, Math.min(MISSOES.length - 1, indice));
    passoAtual = 0;
    pontos = 0;
    acertos = 0;
    erros = 0;
    ativo = true;
    concluido = false;
    pausadoEm = 0;
    inicioExecucao = performance.now();
    reiniciarContadoresMissao();

    publicar();
    aoIniciarMissao?.(missaoCorrente());
  }

  function proximaMissao() {
    if (modo !== "campanha" || !concluido || missaoAtual >= MISSOES.length - 1) return false;

    missaoAtual += 1;
    passoAtual = 0;
    concluido = false;
    ativo = true;
    pausadoEm = 0;
    reiniciarContadoresMissao();

    publicar();
    aoIniciarMissao?.(missaoCorrente());
    return true;
  }

  function reiniciar() {
    iniciar(modo === "livre" ? "livre" : modo, modo === "treino" ? missaoAtual : 0);
  }

  function encerrar() {
    ativo = false;
    concluido = false;
    modo = "livre";
    pausadoEm = 0;
    publicar();
  }

  function pausar() {
    if (pausadoEm) return;
    pausadoEm = performance.now();
  }

  function retomar() {
    if (!pausadoEm) return;
    const delta = performance.now() - pausadoEm;
    inicioExecucao += delta;
    inicioMissao += delta;
    inicioPasso += delta;
    pausadoEm = 0;
  }

  publicar();

  return {
    registrar,
    iniciar,
    proximaMissao,
    reiniciar,
    reiniciarMissao: () => iniciar("treino", missaoAtual),
    encerrar,
    pausar,
    retomar,
    publicar,
    get pontos() { return pontos; },
    get acertos() { return acertos; },
    get erros() { return erros; },
    get precisao() { return precisaoDe(acertos, erros); },
    get alvoEsperado() {
      return ativo && modo !== "livre" ? passoCorrente()?.idPeca ?? null : null;
    },
    get passo() {
      return ativo && modo !== "livre" ? passoCorrente() : null;
    },
    get modo() { return modo; },
    get ativo() { return ativo; },
    get concluido() { return concluido; },
    get indiceAtual() { return missaoAtual; },
    get missaoAtual() { return missaoCorrente(); },
    get progresso() { return `${feitosGlobais()}/${TOTAL_PASSOS}`; },
    get progressoMissao() {
      return { feitos: passoAtual, total: missaoCorrente()?.passos.length ?? 0 };
    },
    get tempoSegundos() { return Math.max(0, (agora() - inicioExecucao) / 1000); },
    get nomeMissao() { return titulo(); },
    get estatisticas() { return estatisticasGerais(); },
    get totalPassos() { return TOTAL_PASSOS; },
    pertenceALinha,
    lista: MISSOES
  };
}
