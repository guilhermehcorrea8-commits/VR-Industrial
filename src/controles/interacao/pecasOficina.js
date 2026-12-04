import * as THREE from "three";

// Peças interativas da oficina nova.
//
// O GLB já traz os eixos de dobradiça, gaveta, botão e alavanca prontos. Em vez
// de remontar as máquinas, este módulo só pendura controladores nesses eixos e
// cria caixas invisíveis de seleção. Nada aqui move, recentraliza ou substitui
// geometria: quando muito, gira o próprio nó autoral em torno do pivô que ele
// já tem.

const CAIXA = new THREE.Box3();
const VETOR = new THREE.Vector3();
const MATRIZ = new THREE.Matrix4();

// Caixa do nó no espaço local dele mesmo (inclui filhos). É a base das caixas
// de seleção e da leitura da dobradiça.
export function caixaLocal(no) {
  no.updateWorldMatrix(true, true);
  CAIXA.setFromObject(no);
  MATRIZ.copy(no.matrixWorld).invert();
  return CAIXA.clone().applyMatrix4(MATRIZ);
}

// Caixa do nó no espaço de outro nó (usada para achar o sentido radial das
// castanhas em relação ao eixo do mandril).
export function caixaEm(no, espaco) {
  espaco.updateWorldMatrix(true, true);
  CAIXA.setFromObject(no);
  MATRIZ.copy(espaco.matrixWorld).invert();
  return CAIXA.clone().applyMatrix4(MATRIZ);
}

export function encontrarMalha(no, padrao) {
  let achado = null;
  no.traverse((filho) => {
    if (achado || !filho.isMesh) return;
    if (padrao.test(filho.name ?? "")) achado = filho;
  });
  return achado;
}

// Cria uma caixa invisível de seleção cobrindo o nó. O material fica com
// visible=false, então não entra no desenho, mas continua respondendo ao
// raycast — é o que permite selecionar 193 ferramentas sem pesar a cena.
export function criarProxy(no, dados) {
  const caixa = caixaLocal(no);
  if (caixa.isEmpty()) return null;

  const tamanho = caixa.getSize(VETOR);
  const centro = caixa.getCenter(new THREE.Vector3());
  const geometria = new THREE.BoxGeometry(
    Math.max(tamanho.x, 0.02),
    Math.max(tamanho.y, 0.02),
    Math.max(tamanho.z, 0.02)
  );
  const material = new THREE.MeshBasicMaterial({
    visible: false,
    side: THREE.DoubleSide
  });

  const proxy = new THREE.Mesh(geometria, material);
  proxy.name = `alvo_${dados.idPeca}`;
  proxy.position.copy(centro);
  proxy.castShadow = false;
  proxy.receiveShadow = false;
  proxy.userData = { ...dados, interativo: true, proxy: true };
  no.add(proxy);
  return proxy;
}

// Traz as peças de um botão para um pivô no centro delas, para o "afundar"
// acontecer em torno do próprio botão e não da origem da máquina.
export function agruparPorCentro(objetos, nome) {
  const pecas = objetos.filter(Boolean);
  if (!pecas.length) return null;

  const caixa = new THREE.Box3();
  for (const peca of pecas) caixa.expandByObject(peca);
  if (caixa.isEmpty()) return null;

  const pai = pecas[0].parent;
  pai.updateWorldMatrix(true, false);
  const centroMundo = caixa.getCenter(new THREE.Vector3());
  const centroLocal = pai.worldToLocal(centroMundo.clone());

  const pivo = new THREE.Group();
  pivo.name = nome;
  pivo.position.copy(centroLocal);
  pai.add(pivo);
  pivo.updateMatrixWorld(true);
  for (const peca of pecas) pivo.attach(peca);
  return pivo;
}

export function formatarNomeFerramenta(nome, padrao = "Ferramenta") {
  const texto = String(nome ?? "").trim();
  if (!texto) return padrao;
  return texto
    .replace(/_ou_grupo/gi, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b([a-zà-ú])/gi, (letra) => letra.toUpperCase());
}

// ---------------------------------------------------------------- portas

export function criarPorta(no, { angulo = 1.45 } = {}) {
  let pivo = no;

  // O nó autoral costuma ter a origem na dobradiça. Quando a origem está no
  // meio da folha, monta-se uma dobradiça na borda sem mexer na geometria.
  const caixa = caixaLocal(no);
  if (caixa.isEmpty()) {
    return { alvo: no, acionar: () => "Porta sem movimento.", atualizar() {}, reiniciar() {} };
  }

  const centro = caixa.getCenter(new THREE.Vector3());
  const largura = Math.max(0.0001, caixa.getSize(VETOR).x);
  let sinal;

  if (Math.abs(centro.x) > largura * 0.12) {
    sinal = centro.x > 0 ? -1 : 1;
  } else {
    const pai = no.parent;
    pai.updateWorldMatrix(true, false);
    const mundo = new THREE.Box3().setFromObject(no);
    const centroMundo = mundo.getCenter(new THREE.Vector3());
    const ladoEsquerdo = !/direita/i.test(no.name ?? "");
    const borda = new THREE.Vector3(
      ladoEsquerdo ? mundo.min.x : mundo.max.x,
      centroMundo.y,
      centroMundo.z
    );
    const local = pai.worldToLocal(borda.clone());

    pivo = new THREE.Group();
    pivo.name = `Dobradica_${no.name || "porta"}`;
    pivo.position.copy(local);
    pai.add(pivo);
    pivo.updateMatrixWorld(true);
    pivo.attach(no);

    sinal = ladoEsquerdo ? -1 : 1;
  }

  const base = pivo.rotation.y;
  const alvoAngulo = sinal * angulo;
  let aberta = false;
  let atual = base;
  let alvo = base;
  let rotulo = "fechada";

  function acionar() {
    aberta = !aberta;
    alvo = base + (aberta ? alvoAngulo : 0);
    rotulo = aberta ? "aberta" : "fechada";
    return `Porta ${rotulo}.`;
  }

  function atualizar(delta) {
    const fator = Math.min(1, delta * 9);
    atual += (alvo - atual) * fator;
    pivo.rotation.y = atual;
  }

  function reiniciar() {
    aberta = false;
    rotulo = "fechada";
    alvo = base;
    atual = base;
    pivo.rotation.y = base;
  }

  return { alvo: pivo, acionar, atualizar, reiniciar, get aberta() { return aberta; } };
}

// ---------------------------------------------------------------- gavetas

export function criarGaveta(no) {
  const caixa = caixaLocal(no);
  if (caixa.isEmpty()) {
    return { alvo: no, acionar: () => "Gaveta sem movimento.", atualizar() {}, reiniciar() {} };
  }

  const profundidade = caixa.getSize(VETOR).z;
  const curso = Math.min(0.28, Math.max(0.12, profundidade * 0.55));
  const base = no.position.clone();

  let aberta = false;
  let deslocamento = 0;
  let alvo = 0;

  function acionar() {
    aberta = !aberta;
    alvo = aberta ? curso : 0;
    return aberta ? "Gaveta aberta." : "Gaveta fechada.";
  }

  function atualizar(delta) {
    deslocamento += (alvo - deslocamento) * Math.min(1, delta * 10);
    no.position.z = base.z + deslocamento;
  }

  function reiniciar() {
    aberta = false;
    deslocamento = 0;
    alvo = 0;
    no.position.copy(base);
  }

  return { alvo: no, acionar, atualizar, reiniciar, get aberta() { return aberta; } };
}

// ---------------------------------------------------------------- ferramentas

export function criarFerramenta(no) {
  const eixo = "y";
  const base = no.rotation[eixo];
  const passo = 0.22;
  let alternada = false;
  let atual = base;
  let alvo = base;

  function acionar() {
    alternada = !alternada;
    alvo = base + (alternada ? passo : 0);
    return "Ferramenta selecionada.";
  }

  function atualizar(delta) {
    atual += (alvo - atual) * Math.min(1, delta * 8);
    no.rotation[eixo] = atual;
  }

  function reiniciar() {
    alternada = false;
    alvo = base;
    atual = base;
    no.rotation[eixo] = base;
  }

  return { alvo: no, acionar, atualizar, reiniciar, get selecionada() { return alternada; } };
}

// ---------------------------------------------------------------- volantes

export function criarVolante(no, { eixo = "z", passo = Math.PI / 2 } = {}) {
  const base = no.rotation[eixo];
  let giro = 0;
  let atual = base;
  let alvo = base;

  function acionar() {
    giro += passo;
    alvo = base + giro;
    return "Volante girado.";
  }

  function atualizar(delta) {
    atual += (alvo - atual) * Math.min(1, delta * 8);
    no.rotation[eixo] = atual;
  }

  function reiniciar() {
    giro = 0;
    atual = base;
    alvo = base;
    no.rotation[eixo] = base;
  }

  return { alvo: no, acionar, atualizar, reiniciar };
}

// ---------------------------------------------------------------- alavancas

export function criarAlavanca(no, { eixo = "z", angulo = -0.55 } = {}) {
  const base = no.rotation[eixo];
  let acionada = false;
  let atual = base;
  let alvo = base;

  function acionar() {
    acionada = !acionada;
    alvo = base + (acionada ? angulo : 0);
    return acionada ? "Alavanca acionada." : "Alavanca liberada.";
  }

  function atualizar(delta) {
    atual += (alvo - atual) * Math.min(1, delta * 8);
    no.rotation[eixo] = atual;
  }

  function reiniciar() {
    acionada = false;
    atual = base;
    alvo = base;
    no.rotation[eixo] = base;
  }

  return { alvo: no, acionar, atualizar, reiniciar, get acionada() { return acionada; } };
}

// ---------------------------------------------------------------- botões

export function criarBotao(no, { aoApertar, encontrarLuz } = {}) {
  const escalaBase = no.scale.clone();
  const malhaLuz = encontrarMalha(no, encontrarLuz ?? /(Peca_Sobressalente|tampa|face|simbolo)/i);

  let materialLuz = null;
  if (malhaLuz?.material) {
    malhaLuz.material = malhaLuz.material.clone();
    materialLuz = malhaLuz.material;
  }

  let pulso = 0;
  let cor = 0x000000;
  let intensidade = 0;

  function aplicarLuz() {
    if (!materialLuz?.emissive) return;
    materialLuz.emissive.setHex(cor);
    materialLuz.emissiveIntensity = intensidade;
  }

  function luz(novaCor, novaIntensidade = 1.2) {
    cor = novaCor;
    intensidade = novaIntensidade;
    aplicarLuz();
  }

  function acionar() {
    pulso = 0.22;
    return aoApertar?.() ?? "Botão acionado.";
  }

  function atualizar(delta) {
    if (pulso > 0) {
      pulso = Math.max(0, pulso - delta);
      const t = pulso / 0.22;
      const fator = 1 - 0.08 * Math.sin(t * Math.PI);
      no.scale.copy(escalaBase).multiplyScalar(fator);
    } else {
      no.scale.copy(escalaBase);
    }
  }

  function reiniciar() {
    pulso = 0;
    no.scale.copy(escalaBase);
    luz(0x000000, 0);
  }

  return { alvo: no, acionar, atualizar, reiniciar, luz };
}

// ---------------------------------------------------------------- inspeção

export function criarInspecao(no) {
  const escalaBase = no.scale.clone();
  let pulso = 0;

  function acionar() {
    pulso = 1;
    return "Peça inspecionada.";
  }

  function atualizar(delta) {
    if (pulso <= 0) return;
    pulso = Math.max(0, pulso - delta * 2.4);
    const fator = 1 + 0.035 * Math.sin(pulso * Math.PI);
    no.scale.copy(escalaBase).multiplyScalar(fator);
  }

  function reiniciar() {
    pulso = 0;
    no.scale.copy(escalaBase);
  }

  return { alvo: no, acionar, atualizar, reiniciar };
}

// ---------------------------------------------------------------- ação pura

export function criarAcao(no, acionar) {
  return {
    alvo: no,
    acionar,
    atualizar() {},
    reiniciar() {}
  };
}

export const REINICIAR = (controle) => {
  const vistos = new Set();
  for (const controlador of controle.controladores.values()) {
    if (vistos.has(controlador)) continue;
    vistos.add(controlador);
    controlador.reiniciar?.();
  }
};
