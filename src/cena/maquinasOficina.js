import * as THREE from "three";
import {
  agruparPorCentro,
  caixaEm,
  criarAcao,
  criarAlavanca,
  criarBotao,
  criarFerramenta,
  criarGaveta,
  criarInspecao,
  criarPorta,
  criarProxy,
  criarVolante,
  formatarNomeFerramenta,
  REINICIAR
} from "../controles/interacao/pecasOficina.js";

// Carregador da oficina nova.
//
// Cada modelo é carregado do seu próprio GLB. Este arquivo reconhece os blocos,
// leva cada máquina ao seu posto no galpão e pendura os controladores nas peças
// que já têm pivô autoral. A geometria não é alterada: o LAYOUT só translada,
// gira e escala o nó raiz, mantendo as peças e animações.

const CAIXA = new THREE.Box3();
const CAIXA_MALHA = new THREE.Box3();
const VETOR = new THREE.Vector3();

// As máquinas ficam alinhadas à esquerda e as bancadas à direita, voltadas
// para o corredor central. As escalas individuais aproximam a altura das
// máquinas e o comprimento das bancadas, sem alterar a geometria dos modelos.
// O fator global aumenta todos os blocos proporcionalmente.
const AUMENTO_ESCALA = 1.05;

const LAYOUT = {
  cnc: { x: -7.3, z: -8.1, rotY: Math.PI / 2, escala: 1.74 },
  torno: { x: -7.3, z: -2.7, rotY: Math.PI / 2, escala: 1.43 },
  furadeira: { x: -7.3, z: 2.7, rotY: Math.PI / 2, escala: 1.2 },
  prensa: { x: -7.3, z: 8.1, rotY: Math.PI / 2, escala: 1.18 },

  bancada_industrial: { x: 7.3, z: -8.95, rotY: -Math.PI / 2, escala: 0.99 },
  // Escala uniforme de base (proporções reais do modelo) + um ajuste por eixos:
  // como a bancada é girada -90° em Y, o eixo local X é o comprimento (ao longo
  // da parede) e o local Y é a altura. Alarga e sobe um pouco o posto.
  bancada_armarios: {
    x: 7.3, z: -3.58, rotY: -Math.PI / 2, escala: 1.0,
    eixos: { x: 1.7, y: 1.54, z: 1.0 }
  },
  bancada_morsas_1: { x: 7.3, z: 0, rotY: -Math.PI / 2, escala: 1.25 },
  bancada_morsas_2: { x: 7.3, z: 4.35, rotY: -Math.PI / 2, escala: 1.25 },
  bancada_morsas_3: { x: 7.3, z: 8.7, rotY: -Math.PI / 2, escala: 1.25 }
};

function posicionar(root, destino) {
  if (!destino) return;
  root.rotation.y = destino.rotY;
  if (destino.escala) {
    root.scale.multiplyScalar(destino.escala * AUMENTO_ESCALA);
  }
  root.updateMatrixWorld(true);
  CAIXA.setFromObject(root);
  const centro = CAIXA.getCenter(VETOR);
  root.position.x += destino.x - centro.x;
  root.position.z += destino.z - centro.z;
  // Assenta a base no piso: alguns blocos vinham flutuando ou afundados.
  root.position.y -= CAIXA.min.y;
  root.updateMatrixWorld(true);
}

// As frentes das gavetas e portas nascem duplicadas no GLB: uma chapa
// texturizada por fora e a chapa de dobras por dentro, com menos de 1 mm de
// separação (em alguns casos 0,1 mm). Com a câmera andando as duas disputam o
// mesmo pixel — z-fighting — e a textura pisca/treme. Um polygonOffset empurra
// as dobras um fio para trás no buffer de profundidade sem mexer na geometria,
// então a chapa texturizada vence sempre.
const MATERIAL_DOBRAS = "Aço pintado azul | dobras";

function separarDobras(root) {
  const ajustados = new Set();

  root.traverse((no) => {
    if (!no.isMesh) return;
    const materiais = Array.isArray(no.material) ? no.material : [no.material];
    for (const material of materiais) {
      if (!material || material.name !== MATERIAL_DOBRAS || ajustados.has(material)) continue;
      ajustados.add(material);
      material.polygonOffset = true;
      material.polygonOffsetFactor = 2;
      material.polygonOffsetUnits = 8;
      material.needsUpdate = true;
    }
  });
}

export const CATALOGO_OFICINA = [
  { id: "bancada_armarios", nome: "Bancada com armários" },
  { id: "bancada_industrial", nome: "Bancada industrial" },
  { id: "bancada_morsas", nome: "Bancada de morsas" },
  { id: "prensa", nome: "Prensa manual" },
  { id: "torno", nome: "Torno mecânico" },
  { id: "cnc", nome: "Centro de usinagem CNC" },
  { id: "furadeira", nome: "Furadeira de coluna" }
];

const REGRAS = [
  { teste: /bancada.*arm[aá]rio/i, id: "bancada_armarios", nome: "Bancada com armários" },
  { teste: /bancada.*industrial/i, id: "bancada_industrial", nome: "Bancada industrial" },
  { teste: /bancada.*morsa/i, id: "bancada_morsas", nome: "Bancada de morsas" },
  { teste: /prensa/i, id: "prensa", nome: "Prensa manual" },
  { teste: /torno/i, id: "torno", nome: "Torno mecânico" },
  { teste: /cnc|centro.*usinagem/i, id: "cnc", nome: "Centro de usinagem CNC" },
  { teste: /furadeira|drill/i, id: "furadeira", nome: "Furadeira de coluna" }
];

function achar(root, nome) {
  if (!nome) return null;
  return root.getObjectByName(nome) ?? null;
}

function novoControle(ctx) {
  return {
    id: ctx.id,
    nome: ctx.nome,
    estado: {},
    proxies: [],
    controladores: new Map(),
    mixer: null,
    clipes: [],
    atualizar: null,
    reiniciar: null
  };
}

function registrar(controle, no, { idPeca, nome, descricao, som = "clique" }, controlador) {
  if (!no || !idPeca) return null;

  const proxy = criarProxy(no, {
    idEquipamento: controle.id,
    idPeca,
    nomeEquipamento: nome,
    descricao,
    som
  });

  if (!proxy) {
    console.warn(`[oficina] ${controle.id}: sem caixa de seleção para ${idPeca}.`);
    return null;
  }

  controle.proxies.push(proxy);
  controle.controladores.set(idPeca, controlador);
  return proxy;
}

function definirNomes(root, id, nome) {
  root.traverse((no) => {
    if (!no.isMesh) return;
    no.userData.idEquipamento = id;
    no.userData.nomeEquipamento = nome;
  });
}

function contarMalhas(root) {
  let total = 0;
  root.traverse((no) => {
    if (no.isMesh && !no.userData.proxy) total += 1;
  });
  return total;
}

function montarBotaoAgrupado(root, controle, definicao) {
  const pecas = definicao.nomes.map((nome) => achar(root, nome)).filter(Boolean);
  if (!pecas.length) {
    console.warn(`[oficina] ${controle.id}: botão ${definicao.idPeca} não encontrado.`);
    return null;
  }

  const pivo = agruparPorCentro(pecas, `Pivo_${definicao.idPeca}`);
  if (!pivo) return null;

  const controlador = criarBotao(pivo, {
    aoApertar: definicao.aoApertar,
    encontrarLuz: definicao.encontrarLuz
  });

  registrar(
    controle,
    pivo,
    {
      idPeca: definicao.idPeca,
      nome: definicao.nome,
      descricao: definicao.descricao,
      som: definicao.som ?? "botao"
    },
    controlador
  );

  return controlador;
}

// ---------------------------------------------------------------- bancada com armários

function montarBancadaArmarios({ root, id, nome }) {
  const controle = novoControle({ id, nome });

  for (let i = 1; i <= 4; i += 1) {
    const porta = achar(root, `Porta_0${i}`);
    if (!porta) continue;
    const controlador = criarPorta(porta);
    registrar(
      controle,
      controlador.alvo,
      {
        idPeca: `porta_armario_${i}`,
        nome: `Porta do armário ${i}`,
        descricao: "Abra para conferir o estoque guardado no armário.",
        som: "porta"
      },
      controlador
    );
  }

  const categorias = [
    {
      grupo: "Suspensas",
      prefixo: "suspensa",
      descricao: "Ferramenta suspensa no painel perfurado."
    },
    {
      grupo: "Peças_circulares",
      prefixo: "circular",
      descricao: "Peça circular separada para montagem."
    },
    {
      grupo: "Alargadores_e_ferramentas",
      prefixo: "alargador",
      descricao: "Alargador de precisão para acabamento do furo."
    },
    {
      grupo: "Fresas_de_topo",
      prefixo: "fresa",
      descricao: "Fresa de topo para faceamento e cavidades."
    },
    {
      grupo: "Brocas",
      prefixo: "broca",
      descricao: "Broca de bancada para furação manual."
    }
  ];

  for (const categoria of categorias) {
    const grupo = achar(root, categoria.grupo);
    if (!grupo) {
      console.warn(`[oficina] ${id}: categoria ${categoria.grupo} não encontrada.`);
      continue;
    }

    grupo.children.forEach((ferramenta, indice) => {
      const nomeFerramenta = formatarNomeFerramenta(
        ferramenta.name,
        `${categoria.prefixo} ${indice + 1}`
      );
      const idPeca = ferramenta.name || `${categoria.prefixo}_${indice + 1}`;
      const controlador = criarFerramenta(ferramenta);
      registrar(
        controle,
        controlador.alvo,
        {
          idPeca,
          nome: nomeFerramenta,
          descricao: categoria.descricao,
          som: "ferramenta"
        },
        controlador
      );
    });
  }

  controle.estado = {};
  return controle;
}

// ---------------------------------------------------------------- bancada industrial

function montarBancadaIndustrial({ root, id, nome }) {
  const controle = novoControle({ id, nome });

  const gavetas = ["A01", "A02", "A03", "A04", "A05", "B01", "B02", "B03", "B04"];
  for (const codigo of gavetas) {
    const gaveta = achar(root, `Gaveta_${codigo}`);
    if (!gaveta) continue;
    const controlador = criarGaveta(gaveta);
    registrar(
      controle,
      controlador.alvo,
      {
        idPeca: `gaveta_industrial_${codigo.toLowerCase()}`,
        nome: `Gaveta ${codigo}`,
        descricao: "Puxe para conferir as ferramentas guardadas.",
        som: "gaveta"
      },
      controlador
    );
  }

  const portas = [
    ["Armário_esquerdo_|_porta_esquerda", "porta_industrial_esq_1", "Armário esquerdo · porta esquerda"],
    ["Armário_esquerdo_|_porta_direita", "porta_industrial_dir_1", "Armário esquerdo · porta direita"],
    ["Armário_central_|_porta_esquerda", "porta_industrial_esq_2", "Armário central · porta esquerda"],
    ["Armário_central_|_porta_direita", "porta_industrial_dir_2", "Armário central · porta direita"],
    ["Armário_direito_|_porta_esquerda", "porta_industrial_esq_3", "Armário direito · porta esquerda"],
    ["Armário_direito_|_porta_direita", "porta_industrial_dir_3", "Armário direito · porta direita"]
  ];

  for (const [nodeName, idPeca, rotulo] of portas) {
    const porta = achar(root, nodeName);
    if (!porta) continue;
    const controlador = criarPorta(porta);
    registrar(
      controle,
      controlador.alvo,
      {
        idPeca,
        nome: rotulo,
        descricao: "Abra para guardar ou retirar ferramentas.",
        som: "porta"
      },
      controlador
    );
  }

  controle.estado = {};
  return controle;
}

// ---------------------------------------------------------------- bancada de morsas

function montarBancadaMorsas({ root, id, nome }, indice) {
  const controle = novoControle({ id, nome });

  let movel = null;
  root.traverse((no) => {
    if (movel) return;
    if ((no.name ?? "").startsWith("Portas_e_gavetas_|_peças_móveis")) movel = no;
  });

  if (movel) {
    for (const filho of movel.children) {
      const nomeFilho = filho.name ?? "";

      if (/^Gaveta_\d{2}/.test(nomeFilho)) {
        const numero = nomeFilho.match(/^Gaveta_(\d{2})/)?.[1] ?? "00";
        const controlador = criarGaveta(filho);
        registrar(
          controle,
          controlador.alvo,
          {
            idPeca: `gaveta_morsas_${indice}_${numero}`,
            nome: `Gaveta ${numero}`,
            descricao: "Puxe para acessar as peças de apoio da bancada.",
            som: "gaveta"
          },
          controlador
        );
        continue;
      }

      if (/^Porta_esquerda/i.test(nomeFilho)) {
        const controlador = criarPorta(filho);
        registrar(
          controle,
          controlador.alvo,
          {
            idPeca: `porta_morsas_${indice}_esq`,
            nome: "Porta esquerda do armário",
            descricao: "Abra para guardar as peças menores.",
            som: "porta"
          },
          controlador
        );
        continue;
      }

      if (/^Porta_direita/i.test(nomeFilho)) {
        const controlador = criarPorta(filho);
        registrar(
          controle,
          controlador.alvo,
          {
            idPeca: `porta_morsas_${indice}_dir`,
            nome: "Porta direita do armário",
            descricao: "Abra para guardar as peças menores.",
            som: "porta"
          },
          controlador
        );
      }
    }
  }

  const rotulosMorsa = {
    1: "Morsa traseira esquerda",
    2: "Morsa traseira direita",
    3: "Morsa dianteira direita",
    4: "Morsa dianteira esquerda"
  };

  const partes = new Map();
  root.traverse((no) => {
    const casamento = (no.name ?? "").match(/^model_part(\d)(?:_\d+)?$/);
    if (!casamento) return;
    const numero = Number(casamento[1]);
    if (!partes.has(numero)) partes.set(numero, no);
  });

  for (const [numero, no] of partes) {
    if (numero >= 1 && numero <= 4) {
      const controlador = criarInspecao(no);
      registrar(
        controle,
        controlador.alvo,
        {
          idPeca: `morsa_morsas_${indice}_${numero}`,
          nome: rotulosMorsa[numero],
          descricao: "Confira o aperto e o alinhamento da morsa.",
          som: "ferramenta"
        },
        controlador
      );
    } else if (numero === 5) {
      const controlador = criarInspecao(no);
      registrar(
        controle,
        controlador.alvo,
        {
          idPeca: `tampo_morsas_${indice}`,
          nome: "Tampo da bancada de morsas",
          descricao: "Superfície de apoio das morsas.",
          som: "ferramenta"
        },
        controlador
      );
    }
  }

  controle.estado = {};
  return controle;
}

// ---------------------------------------------------------------- prensa

function montarPrensa({ root, id, nome, clipes }) {
  const controle = novoControle({ id, nome });
  const estado = { prensando: false };
  controle.estado = estado;

  const clipe = clipes.find((item) => /prensar/i.test(item.name));
  const mixer = new THREE.AnimationMixer(root);
  let acao = null;

  if (clipe) {
    acao = mixer.clipAction(clipe);
    acao.setLoop(THREE.LoopOnce, 1);
    acao.clampWhenFinished = false;
    acao.timeScale = 4;
    controle.clipes = [clipe];
  } else {
    console.warn(`[oficina] ${id}: clipe "Prensar e retornar" não encontrado.`);
  }

  controle.mixer = mixer;

  function acionarPrensa() {
    if (acao) {
      acao.reset();
      acao.timeScale = 4;
      acao.play();
    }
    estado.prensando = true;
    return "Prensa acionada.";
  }

  const alavanca = criarAcao(achar(root, "Manivela"), acionarPrensa);
  const cursor = criarAcao(achar(root, "Cursor_e_punção"), acionarPrensa);

  registrar(
    controle,
    alavanca.alvo,
    {
      idPeca: "alavanca_prensa",
      nome: "Alavanca da prensa",
      descricao: "Gire a manivela para prensar e retornar.",
      som: "prensa"
    },
    alavanca
  );

  registrar(
    controle,
    cursor.alvo,
    {
      idPeca: "alavanca_prensa",
      nome: "Alavanca da prensa",
      descricao: "Gire a manivela para prensar e retornar.",
      som: "prensa"
    },
    cursor
  );

  const base = criarInspecao(achar(root, "Bancada_de_aço"));
  registrar(
    controle,
    base.alvo,
    {
      idPeca: "base_prensa",
      nome: "Base da prensa",
      descricao: "Mesa de aço que recebe a peça prensada.",
      som: "ferramenta"
    },
    base
  );

  controle.atualizar = () => {
    estado.prensando = Boolean(acao?.isRunning());
  };

  controle.reiniciar = () => {
    acao?.stop();
    estado.prensando = false;
    REINICIAR(controle);
  };

  return controle;
}

// ---------------------------------------------------------------- torno

function montarTorno({ root, id, nome }) {
  const controle = novoControle({ id, nome });
  const estado = {
    ligada: false,
    girando: false,
    fechado: true,
    mandril: true,
    velocidade: 0,
    emergencia: false
  };
  controle.estado = estado;

  const mandril = achar(root, "Garra_Torno");
  const garras = [1, 2, 3]
    .map((numero) => achar(root, `Independent_claw_${numero}`))
    .filter(Boolean);

  const basesGarra = garras.map((garra) => garra.position.clone());
  const direcoesGarra = garras.map((garra) => {
    const caixa = caixaEm(garra, garra.parent);
    const centro = caixa.getCenter(new THREE.Vector3());
    const direcao = new THREE.Vector3(0, centro.y, centro.z);
    if (direcao.lengthSq() < 1e-8) direcao.set(0, 1, 0);
    return direcao.normalize();
  });

  const baseGiro = mandril ? mandril.rotation.x : 0;
  let giro = 0;
  let aberto = false;
  let abertura = 0;
  let alvoAbertura = 0;

  let botaoLiga = null;
  let botaoDesliga = null;

  function atualizarLuzes() {
    botaoLiga?.luz(estado.ligada ? 0x22c55e : 0x000000, estado.ligada ? 1.2 : 0);
    botaoDesliga?.luz(!estado.ligada ? 0xef4444 : 0x000000, !estado.ligada ? 0.9 : 0);
  }

  function acionarMandril() {
    if (estado.ligada) {
      estado.ligada = false;
      atualizarLuzes();
    }
    aberto = !aberto;
    alvoAbertura = aberto ? 0.045 : 0;
    estado.fechado = !aberto;
    estado.mandril = !aberto;
    return aberto ? "Mandril aberto." : "Mandril fechado.";
  }

  function ligar() {
    if (aberto) return "Não: feche o mandril antes de ligar.";
    if (estado.ligada) return "Não: o torno já está ligado.";
    estado.ligada = true;
    atualizarLuzes();
    return "Torno ligado.";
  }

  function desligar() {
    if (!estado.ligada) return "Não: o torno já está desligado.";
    estado.ligada = false;
    atualizarLuzes();
    return "Torno desligado.";
  }

  if (mandril) {
    const controlador = { alvo: mandril, acionar: acionarMandril, atualizar() {}, reiniciar() {} };
    registrar(
      controle,
      mandril,
      {
        idPeca: "mandril_torno",
        nome: "Mandril do torno",
        descricao: "Abra as castanhas para fixar ou soltar a peça.",
        som: "ferramenta"
      },
      controlador
    );
  } else {
    console.warn(`[oficina] ${id}: mandril não encontrado.`);
  }

  const noLiga = achar(root, "Botao_Liga");
  if (noLiga) {
    botaoLiga = criarBotao(noLiga, {
      aoApertar: ligar,
      encontrarLuz: /tampa|simbolo/i
    });
    registrar(
      controle,
      noLiga,
      {
        idPeca: "botao_liga_torno",
        nome: "Botão verde de ligação do torno",
        descricao: "Liga a rotação do mandril.",
        som: "botao"
      },
      botaoLiga
    );
  }

  const noDesliga = achar(root, "Botao_Desliga");
  if (noDesliga) {
    botaoDesliga = criarBotao(noDesliga, {
      aoApertar: desligar,
      encontrarLuz: /tampa|simbolo/i
    });
    registrar(
      controle,
      noDesliga,
      {
        idPeca: "botao_desliga_torno",
        nome: "Botão vermelho de desligamento do torno",
        descricao: "Interrompe a rotação do mandril.",
        som: "botao"
      },
      botaoDesliga
    );
  }

  atualizarLuzes();

  const alavanca = criarAlavanca(achar(root, "Alavanca_Porta_Ferramenta"), {
    eixo: "z",
    angulo: -0.55
  });
  registrar(
    controle,
    alavanca.alvo,
    {
      idPeca: "alavanca_porta_ferramenta",
      nome: "Alavanca do porta-ferramentas",
      descricao: "Troca a ferramenta de corte do carro.",
      som: "alavanca"
    },
    alavanca
  );

  const volantes = [
    ["Volante_Alavanca_Medio", "volante_medio_torno", "Volante médio do carro"],
    ["Volante_Alavanca_Superior", "volante_superior_torno", "Volante superior do contraponto"],
    ["Volante_Avanco_Novo", "volante_avanco_torno", "Volante de avanço longitudinal"]
  ];

  for (const [nodeName, idPeca, rotulo] of volantes) {
    const no = achar(root, nodeName);
    if (!no) continue;
    const controlador = criarVolante(no, { eixo: "z" });
    registrar(
      controle,
      controlador.alvo,
      {
        idPeca,
        nome: rotulo,
        descricao: "Gire para deslocar o conjunto.",
        som: "volante"
      },
      controlador
    );
  }

  controle.atualizar = (delta) => {
    abertura += (alvoAbertura - abertura) * Math.min(1, delta * 8);
    garras.forEach((garra, indice) => {
      garra.position
        .copy(basesGarra[indice])
        .addScaledVector(direcoesGarra[indice], abertura);
    });

    const alvoVelocidade = estado.ligada ? 7.5 : 0;
    estado.velocidade += (alvoVelocidade - estado.velocidade) * Math.min(1, delta * 2.2);
    if (!estado.ligada && Math.abs(estado.velocidade) < 0.02) estado.velocidade = 0;
    giro += estado.velocidade * delta;

    if (mandril) mandril.rotation.x = baseGiro + giro;
    estado.girando = Math.abs(estado.velocidade) > 0.05;
    estado.mandril = !aberto;
  };

  controle.reiniciar = () => {
    estado.ligada = false;
    estado.girando = false;
    estado.fechado = true;
    estado.mandril = true;
    estado.velocidade = 0;
    estado.emergencia = false;
    aberto = false;
    abertura = 0;
    alvoAbertura = 0;
    giro = 0;
    if (mandril) mandril.rotation.x = baseGiro;
    garras.forEach((garra, indice) => garra.position.copy(basesGarra[indice]));
    REINICIAR(controle);
  };

  return controle;
}

// ---------------------------------------------------------------- CNC

function montarCnc({ root, id, nome }) {
  const controle = novoControle({ id, nome });
  const estado = { ciclo: false, emergencia: false };
  controle.estado = estado;

  let botaoLiga = null;
  let botaoParada = null;
  let botaoEmergencia = null;

  function atualizarLuzes() {
    botaoLiga?.luz(estado.ciclo ? 0x22c55e : 0x000000, estado.ciclo ? 1.2 : 0);
    botaoParada?.luz(0x000000, 0);
    botaoEmergencia?.luz(
      estado.emergencia ? 0xef4444 : 0x000000,
      estado.emergencia ? 1.4 : 0
    );
  }

  function ligar() {
    if (estado.emergencia) return "Não: rearme a parada de emergência.";
    if (estado.ciclo) return "Não: o ciclo já está em andamento.";
    estado.ciclo = true;
    atualizarLuzes();
    return "Ciclo da CNC iniciado.";
  }

  function parar() {
    if (!estado.ciclo) return "Não: o ciclo já está parado.";
    estado.ciclo = false;
    atualizarLuzes();
    return "Ciclo da CNC interrompido.";
  }

  function emergencia() {
    estado.emergencia = !estado.emergencia;
    if (estado.emergencia) estado.ciclo = false;
    atualizarLuzes();
    return estado.emergencia ? "Parada de emergência acionada." : "Emergência rearmada.";
  }

  const prefixos = [
    {
      prefixo: "BOTAO_Liga",
      idPeca: "botao_liga_cnc",
      nome: "Botão verde de ciclo da CNC",
      descricao: "Inicia o ciclo de usinagem.",
      acao: ligar
    },
    {
      prefixo: "BOTAO_Parada",
      idPeca: "botao_parada_cnc",
      nome: "Botão vermelho de parada da CNC",
      descricao: "Interrompe o ciclo sem cortar a energia.",
      acao: parar
    },
    {
      prefixo: "BOTAO_Emergencia",
      idPeca: "botao_emergencia_cnc",
      nome: "Parada de emergência da CNC",
      descricao: "Corta a energia do ciclo imediatamente.",
      acao: emergencia,
      som: "emergencia"
    }
  ];

  const sufixos = ["Topo", "Peca_Sobressalente", "Aro", "Base"];

  for (const definicao of prefixos) {
    const controlador = montarBotaoAgrupado(root, controle, {
      idPeca: definicao.idPeca,
      nome: definicao.nome,
      descricao: definicao.descricao,
      nomes: sufixos.map((sufixo) => `${definicao.prefixo}_${sufixo}`),
      aoApertar: definicao.acao,
      som: definicao.som ?? "botao"
    });

    if (definicao.idPeca === "botao_liga_cnc") botaoLiga = controlador;
    if (definicao.idPeca === "botao_parada_cnc") botaoParada = controlador;
    if (definicao.idPeca === "botao_emergencia_cnc") botaoEmergencia = controlador;
  }

  atualizarLuzes();

  const pecasBroca = [achar(root, "BROCA_Ponta_Corte"), achar(root, "BROCA_Haste")].filter(Boolean);
  const pivoBroca = pecasBroca.length
    ? agruparPorCentro(pecasBroca, "Broca_CNC")
    : null;

  const baseBroca = pivoBroca ? pivoBroca.position.clone() : null;
  let giro = 0;
  let tempo = 0;

  if (pivoBroca) {
    const controlador = criarInspecao(pivoBroca);
    registrar(
      controle,
      pivoBroca,
      {
        idPeca: "broca_cnc",
        nome: "Broca da CNC",
        descricao: "Ferramenta de corte montada no cone da máquina.",
        som: "ferramenta"
      },
      controlador
    );
  } else {
    console.warn(`[oficina] ${id}: broca da CNC não encontrada.`);
  }

  controle.atualizar = (delta) => {
    tempo += delta;

    if (pivoBroca && baseBroca) {
      const ativo = estado.ciclo && !estado.emergencia;
      if (ativo) giro += delta * 14;
      pivoBroca.rotation.y = giro;

      const alvoY = baseBroca.y + (ativo ? Math.sin(tempo * 7) * 0.006 : 0);
      pivoBroca.position.y += (alvoY - pivoBroca.position.y) * Math.min(1, delta * 8);
    }
  };

  controle.reiniciar = () => {
    estado.ciclo = false;
    estado.emergencia = false;
    giro = 0;
    tempo = 0;
    if (pivoBroca && baseBroca) {
      pivoBroca.rotation.y = 0;
      pivoBroca.position.copy(baseBroca);
    }
    REINICIAR(controle);
  };

  return controle;
}

// ---------------------------------------------------------------- furadeira

function montarFuradeira({ root, id, nome, clipes }) {
  const controle = novoControle({ id, nome });
  const estado = {
    ligada: false,
    emergencia: false,
    fechado: true,
    mandril: true,
    ciclo: false
  };
  controle.estado = estado;

  const clipe = clipes.find((item) => /furadeira/i.test(item.name));
  const mixer = new THREE.AnimationMixer(root);
  let acao = null;

  if (clipe) {
    acao = mixer.clipAction(clipe);
    acao.setLoop(THREE.LoopRepeat, Infinity);
    controle.clipes = [clipe];
  } else {
    console.warn(`[oficina] ${id}: clipe da furadeira não encontrado.`);
  }

  controle.mixer = mixer;

  const mandril = achar(root, "MANDRIL_Pivo_do_Eixo");
  const mordentes = [1, 2, 3]
    .map((numero) => achar(root, `Mordente_${numero}`))
    .filter(Boolean);

  const basesMordente = mordentes.map((mordente) => mordente.position.clone());
  const direcoesMordente = mordentes.map((mordente) => {
    const caixa = caixaEm(mordente, mandril ?? mordente.parent);
    const centro = caixa.getCenter(new THREE.Vector3());
    const direcao = new THREE.Vector3(centro.x, 0, centro.z);
    if (direcao.lengthSq() < 1e-8) direcao.set(1, 0, 0);
    return direcao.normalize();
  });

  let aberto = false;
  let abertura = 0;
  let alvoAbertura = 0;

  let botaoLiga = null;
  let botaoParada = null;
  let botaoEmergencia = null;

  function atualizarLuzes() {
    botaoLiga?.luz(estado.ligada ? 0x22c55e : 0x000000, estado.ligada ? 1.2 : 0);
    botaoParada?.luz(0x000000, 0);
    botaoEmergencia?.luz(
      estado.emergencia ? 0xef4444 : 0x000000,
      estado.emergencia ? 1.4 : 0
    );
  }

  function acionarMandril() {
    if (estado.ligada) {
      estado.ligada = false;
      acao?.stop();
      atualizarLuzes();
    }
    aberto = !aberto;
    alvoAbertura = aberto ? 0.008 : 0;
    estado.fechado = !aberto;
    estado.mandril = !aberto;
    return aberto ? "Mandril aberto." : "Mandril fechado.";
  }

  function ligar() {
    if (estado.emergencia) return "Não: rearme a parada de emergência.";
    if (estado.ligada) return "Não: a furadeira já está ligada.";
    estado.ligada = true;
    if (acao) {
      acao.reset();
      acao.setLoop(THREE.LoopRepeat, Infinity);
      acao.clampWhenFinished = false;
      acao.play();
    }
    atualizarLuzes();
    return "Furadeira ligada.";
  }

  function parar() {
    if (!estado.ligada) return "Não: a furadeira já está desligada.";
    estado.ligada = false;
    acao?.stop();
    atualizarLuzes();
    return "Furadeira desligada.";
  }

  function emergencia() {
    estado.emergencia = !estado.emergencia;
    if (estado.emergencia) {
      estado.ligada = false;
      acao?.stop();
    }
    atualizarLuzes();
    return estado.emergencia ? "Parada de emergência acionada." : "Emergência rearmada.";
  }

  function avancar() {
    if (estado.emergencia) return "Não: rearme a parada de emergência.";
    if (!acao) return "Avanço acionado.";

    acao.reset();
    acao.clampWhenFinished = false;
    if (estado.ligada) {
      acao.setLoop(THREE.LoopRepeat, Infinity);
    } else {
      acao.setLoop(THREE.LoopOnce, 1);
    }
    acao.play();
    return estado.ligada ? "Ciclo de avanço reiniciado." : "Avanço acionado.";
  }

  if (mandril) {
    const controladorMandril = {
      alvo: mandril,
      acionar: acionarMandril,
      atualizar() {},
      reiniciar() {}
    };

    const corpo = achar(root, "MANDRIL_Corpo_Animavel");
    if (corpo) {
      registrar(
        controle,
        corpo,
        {
          idPeca: "mandril_furadeira",
          nome: "Mandril da furadeira",
          descricao: "Abra as castanhas para trocar a broca.",
          som: "ferramenta"
        },
        controladorMandril
      );
    }

    for (const mordente of mordentes) {
      registrar(
        controle,
        mordente,
        {
          idPeca: "mandril_furadeira",
          nome: "Mandril da furadeira",
          descricao: "Abra as castanhas para trocar a broca.",
          som: "ferramenta"
        },
        controladorMandril
      );
    }
  } else {
    console.warn(`[oficina] ${id}: mandril da furadeira não encontrado.`);
  }

  const broca = achar(root, "BROCA_Pivo_do_Eixo");
  if (broca) {
    const controlador = criarInspecao(broca);
    registrar(
      controle,
      broca,
      {
        idPeca: "broca_furadeira",
        nome: "Broca da furadeira",
        descricao: "Broca presa nas castanhas do mandril.",
        som: "ferramenta"
      },
      controlador
    );
  }

  const alavanca = achar(root, "ALAVANCAS_Pivo_do_Avanco");
  if (alavanca) {
    const controlador = criarAcao(alavanca, avancar);
    registrar(
      controle,
      alavanca,
      {
        idPeca: "alavanca_avanco_furadeira",
        nome: "Alavanca de avanço da furadeira",
        descricao: "Puxa o mandril para baixo e retorna.",
        som: "alavanca"
      },
      controlador
    );
  }

  const botoes = [
    {
      prefixo: "BOTAO_Liga",
      idPeca: "botao_liga_furadeira",
      nome: "Botão verde de ligação da furadeira",
      descricao: "Liga a rotação do eixo.",
      acao: ligar
    },
    {
      prefixo: "BOTAO_Parada",
      idPeca: "botao_parada_furadeira",
      nome: "Botão vermelho de parada da furadeira",
      descricao: "Interrompe a rotação do eixo.",
      acao: parar
    },
    {
      prefixo: "BOTAO_Emergencia",
      idPeca: "botao_emergencia_furadeira",
      nome: "Parada de emergência da furadeira",
      descricao: "Corta a energia da máquina imediatamente.",
      acao: emergencia,
      som: "emergencia"
    }
  ];

  const sufixos = ["Base_Metalica", "Aro_1", "Peca_Sobressalente_1", "Apoio"];

  for (const definicao of botoes) {
    const controlador = montarBotaoAgrupado(root, controle, {
      idPeca: definicao.idPeca,
      nome: definicao.nome,
      descricao: definicao.descricao,
      nomes: sufixos.map((sufixo) => `${definicao.prefixo}_${sufixo}`),
      aoApertar: definicao.acao,
      som: definicao.som ?? "botao"
    });

    if (definicao.idPeca === "botao_liga_furadeira") botaoLiga = controlador;
    if (definicao.idPeca === "botao_parada_furadeira") botaoParada = controlador;
    if (definicao.idPeca === "botao_emergencia_furadeira") botaoEmergencia = controlador;
  }

  atualizarLuzes();

  controle.atualizar = (delta) => {
    abertura += (alvoAbertura - abertura) * Math.min(1, delta * 8);
    mordentes.forEach((mordente, indice) => {
      mordente.position
        .copy(basesMordente[indice])
        .addScaledVector(direcoesMordente[indice], abertura);
    });

    estado.ciclo = Boolean(acao?.isRunning());
    estado.mandril = !aberto;
  };

  controle.reiniciar = () => {
    estado.ligada = false;
    estado.emergencia = false;
    estado.fechado = true;
    estado.mandril = true;
    estado.ciclo = false;
    aberto = false;
    abertura = 0;
    alvoAbertura = 0;
    acao?.stop();
    mordentes.forEach((mordente, indice) => mordente.position.copy(basesMordente[indice]));
    REINICIAR(controle);
  };

  return controle;
}

// ---------------------------------------------------------------- montagem dos blocos

const MONTADORES = {
  bancada_armarios: montarBancadaArmarios,
  bancada_industrial: montarBancadaIndustrial,
  bancada_morsas: montarBancadaMorsas,
  prensa: montarPrensa,
  torno: montarTorno,
  cnc: montarCnc,
  furadeira: montarFuradeira
};

function identificar(nome) {
  return REGRAS.find((regra) => regra.teste.test(nome ?? "")) ?? null;
}

// As bancadas de morsa são a referência de altura da fileira da direita.
// Nivela só no eixo Y para manter o footprint (comprimento/profundidade) de
// cada modelo; a base é reassentada no piso depois do ajuste.
// A bancada de armários fica de fora: usa escala uniforme e já nasce com a
// altura real de um posto de ferramentas (~2 m), então não deve ser rebaixada
// à cota das morsas.
const BANCADAS_NIVELAR = new Set(["bancada_industrial"]);

// Caixa das malhas visíveis do modelo, ignorando as caixas de seleção
// (proxies invisíveis) penduradas nas peças. Medir só a geometria evita que
// uma caixa de toque maior que a própria peça infle a altura da bancada.
function caixaGeometria(root) {
  CAIXA.makeEmpty();
  root.updateMatrixWorld(true);
  root.traverse((no) => {
    if (!no.isMesh || no.userData.proxy || no.visible === false) return;
    if (!no.geometry) return;
    if (!no.geometry.boundingBox) no.geometry.computeBoundingBox();
    if (!no.geometry.boundingBox) return;
    CAIXA_MALHA.copy(no.geometry.boundingBox).applyMatrix4(no.matrixWorld);
    CAIXA.union(CAIXA_MALHA);
  });
  return CAIXA;
}

function nivelarAltura(root, alturaAlvo) {
  caixaGeometria(root);
  if (CAIXA.isEmpty()) return;

  const altura = CAIXA.max.y - CAIXA.min.y;
  if (altura < 1e-4) return;

  const fator = alturaAlvo / altura;
  if (Math.abs(fator - 1) < 0.02) return;

  root.scale.y *= fator;
  caixaGeometria(root);
  root.position.y -= CAIXA.min.y;
  root.updateMatrixWorld(true);
}

// Aplicação de fatores por eixo local (após a escala uniforme de `posicionar`)
// e reassentamento: recentraliza em X/Z no posto e apoia a base no piso, para
// a bancada não flutuar nem afundar quando só a altura muda.
function escalarEixos(root, fatores, destino) {
  root.scale.x *= fatores.x;
  root.scale.y *= fatores.y;
  root.scale.z *= fatores.z;
  root.updateMatrixWorld(true);

  caixaGeometria(root);
  if (CAIXA.isEmpty()) return;
  const centro = CAIXA.getCenter(VETOR);
  root.position.x += destino.x - centro.x;
  root.position.z += destino.z - centro.z;
  root.position.y -= CAIXA.min.y;
  root.updateMatrixWorld(true);
}

export function dividirOficina(cena, { pai, clipes = [] } = {}) {
  cena.updateMatrixWorld(true);

  const maquinas = [];
  const naoReconhecidas = [];
  const preparados = [];
  let contadorMorsas = 0;

  // Passo 1: reconhecer, reparentar e posicionar cada bloco.
  for (const root of [...cena.children]) {
    const regra = identificar(root.name);
    if (!regra) {
      naoReconhecidas.push(root.name || "(sem nome)");
      continue;
    }

    let id = regra.id;
    let nome = regra.nome;
    let indice = 0;

    if (regra.id === "bancada_morsas") {
      contadorMorsas += 1;
      indice = contadorMorsas;
      id = `${regra.id}_${indice}`;
      nome = `${regra.nome} ${indice}`;
    }

    if (pai) pai.add(root);
    root.updateMatrixWorld(true);
    const destino = LAYOUT[id];
    posicionar(root, destino);
    if (destino?.eixos) escalarEixos(root, destino.eixos, destino);

    if (regra.id === "bancada_industrial") separarDobras(root);

    preparados.push({ root, regra, id, nome, indice });
  }

  // Passo 2: medir dimensões/colisores e montar as peças. A montagem assenta
  // portas/gavetas e pendura os proxies, então a altura só é nivelada depois,
  // no passo 3, quando a geometria já está na pose final.
  for (const { root, regra, id, nome, indice } of preparados) {
    caixaGeometria(root);
    if (CAIXA.isEmpty()) {
      naoReconhecidas.push(root.name || "(sem volume)");
      continue;
    }

    const dimensoes = CAIXA.getSize(new THREE.Vector3());
    const colisor = CAIXA.clone();

    root.userData.idEquipamento = id;
    root.userData.nomeEquipamento = nome;
    definirNomes(root, id, nome);

    const montador = MONTADORES[regra.id];
    const criacao = {
      id,
      nome,
      root,
      clipes: root.userData.clipes ?? clipes,
      indice
    };

    const controle = montador(criacao, criacao.indice);
    if (typeof controle.reiniciar !== "function") {
      controle.reiniciar = () => REINICIAR(controle);
    }
    const drawCalls = contarMalhas(root);

    const montada = {
      id,
      nome,
      grupo: root,
      dimensoes,
      colisor,
      interativas: controle.proxies,
      controladores: controle.controladores,
      controle,
      mixer: controle.mixer,
      clipes: controle.clipes,
      drawCalls,
      meshesOriginais: drawCalls,
      especial: true
    };

    maquinas.push(montada);
  }

  // Passo 3: o tampo das morsas vira a cota das demais bancadas da fileira.
  // A altura é medida na geometria já montada, e o mesmo método é usado para
  // nivelar as bancadas — assim os tampos coincidem exatamente.
  let alturaAlvo = 0;
  for (const maquina of maquinas) {
    if (!maquina.id.startsWith("bancada_morsas")) continue;
    caixaGeometria(maquina.grupo);
    if (!CAIXA.isEmpty()) alturaAlvo = Math.max(alturaAlvo, CAIXA.max.y);
  }

  if (alturaAlvo > 0.01) {
    for (const maquina of maquinas) {
      if (!BANCADAS_NIVELAR.has(maquina.id)) continue;
      nivelarAltura(maquina.grupo, alturaAlvo);
      caixaGeometria(maquina.grupo);
      if (CAIXA.isEmpty()) continue;
      maquina.dimensoes = CAIXA.getSize(new THREE.Vector3());
      maquina.colisor = CAIXA.clone();
    }
  }

  return { maquinas, naoReconhecidas };
}

export function descreverOficina(maquinas) {
  const pecas = maquinas.reduce((soma, maquina) => soma + maquina.interativas.length, 0);
  const acoes = maquinas.reduce(
    (soma, maquina) => soma + new Set(maquina.controladores.values()).size,
    0
  );
  return {
    maquinas: maquinas.length,
    pecas,
    acoes
  };
}
