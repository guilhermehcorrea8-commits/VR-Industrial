import * as THREE from "three";

// Orçamento de renderização por dispositivo. O Quest não segura as mesmas
// configurações de um desktop, então o modo é reavaliado ao entrar e ao sair do XR.
// Alta e Média nunca ficam abaixo do pixel nativo; Baixa rende 1:1 com o CSS
// para ser o preset mais leve possível.
const ORCAMENTOS = {
  desktop: {
    sombras: true,
    mapaSombra: 2048
  },
  desktopLimitado: {
    // GPU de software (WARP/SwiftShader): sem sombras dinâmicas.
    sombras: false,
    mapaSombra: 1024
  },
  mobile: {
    pixelRatioMax: 1.5,
    sombras: false,
    mapaSombra: 512
  },
  vr: {
    pixelRatioMax: 0.7,
    sombras: false,
    mapaSombra: 512
  }
};

let perfilCache = null;

// Sonda o adaptador antes de criar o WebGLRenderer: o MSAA precisa ser decidido
// no construtor e é caríssimo quando a rasterização cai para a CPU.
export function sondaGpu() {
  if (perfilCache) return perfilCache;

  let nome = "desconhecida";
  let software = false;

  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { powerPreference: "high-performance" }) ||
      canvas.getContext("webgl");

    if (gl) {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      nome = String(
        info
          ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
          : gl.getParameter(gl.RENDERER) || nome
      );
      software = /basic render driver|swiftshader|llvmpipe|softpipe|software adapter|software rasterizer|microsoft basic/i.test(nome);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    // Sem sonda o jogo segue com o orçamento de desktop normal.
  }

  perfilCache = { nome, software };
  return perfilCache;
}

export function criarRenderizador(perfil = sondaGpu()) {
  const renderer = new THREE.WebGLRenderer({
    antialias:
      !perfil.software &&
      !window.matchMedia?.("(pointer: coarse)").matches,
    powerPreference: "high-performance",
    stencil: false
  });

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.xr.enabled = true;

  return renderer;
}

// Resolução interna por modo. No desktop nunca fica abaixo do pixel nativo;
// o preset alta ainda persegue 1080p mesmo em janelas menores (supersampling),
// e o média persegue 900p. Assim nenhum modo "pixeliza" a tela.
export function pixelRatioPara(qualidade = "equilibrada", modo = "desktop") {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

  if (modo === "vr") return Math.min(dpr, ORCAMENTOS.vr.pixelRatioMax);
  if (modo === "mobile") return Math.min(dpr, ORCAMENTOS.mobile.pixelRatioMax);

  const altura = Math.max(1, window.innerHeight);

  if (qualidade === "alta") {
    return Math.min(Math.max(dpr, 1080 / altura), 2.5);
  }

  if (qualidade === "equilibrada") {
    return Math.min(Math.max(dpr, 900 / altura), 2.5);
  }

  // Baixa: mínimo sem supersampling — 1 pixel de CSS por pixel de tela.
  return Math.min(dpr, 1);
}

export function tipoDispositivo() {
  // `maxTouchPoints` sozinho classificava notebooks com tela sensível ao toque
  // como mobile e travava a qualidade em Baixa mesmo usando mouse. Só é mobile
  // quem não tem ponteiro fino (celular/tablet).
  const coarse = window.matchMedia?.("(pointer: coarse)").matches;
  const semHover = window.matchMedia?.("(hover: none)").matches;
  return coarse && semHover ? "mobile" : "desktop";
}

export function modoAtual(renderer) {
  return renderer.xr.isPresenting ? "vr" : tipoDispositivo();
}

function orcamentoPara(modo, perfil) {
  if (modo === "desktop" && perfil?.software) return ORCAMENTOS.desktopLimitado;
  return ORCAMENTOS[modo] || ORCAMENTOS.desktop;
}

// Reaplica o orçamento do modo corrente. `luzes` são as DirectionalLight que
// possuem shadow.mapSize; PointLights do teto não projetam sombra.
export function aplicarQualidade(
  renderer,
  luzes = [],
  modo = modoAtual(renderer),
  perfil = sondaGpu(),
  qualidade = "equilibrada"
) {
  const orcamento = orcamentoPara(modo, perfil);
  const sombras = orcamento.sombras && qualidade !== "baixa";

  renderer.setPixelRatio(pixelRatioPara(qualidade, modo));

  const mapaSombra =
    modo === "desktop" && !perfil.software
      ? qualidade === "alta" ? 2048 : 1024
      : orcamento.mapaSombra;

  renderer.shadowMap.enabled = sombras;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // O refit de sombra desenha a cena inteira no mapa; com a oficina estática
  // só valem atualizações periódicas (pedidas pelo loop) — economiza um passe
  // completo de geometria por quadro em GPU dedicada.
  renderer.shadowMap.autoUpdate = false;

  for (const luz of luzes) {
    luz.castShadow = sombras;
    luz.shadow.mapSize.set(mapaSombra, mapaSombra);
    luz.shadow.camera.left = -20;
    luz.shadow.camera.right = 20;
    luz.shadow.camera.top = 20;
    luz.shadow.camera.bottom = -20;
    luz.shadow.camera.near = 1;
    luz.shadow.camera.far = 60;
    luz.shadow.bias = -0.00018;
    luz.shadow.normalBias = 0.035;
    luz.shadow.camera.updateProjectionMatrix();
    luz.shadow.map?.dispose();
    luz.shadow.map = null;
  }

  // Sem isso os shaders não são recompilados quando as sombras são desligadas.
  renderer.shadowMap.needsUpdate = true;

  return orcamento;
}

export function configurarRedimensionamento(renderer, camera) {
  const ajustar = () => {
    if (renderer.xr.isPresenting) return;

    const largura = window.innerWidth || 1;
    const altura = window.innerHeight || 1;

    camera.aspect = largura / altura;
    camera.updateProjectionMatrix();
    renderer.setSize(largura, altura);
  };

  window.addEventListener("resize", ajustar);
  window.addEventListener("orientationchange", ajustar);

  ajustar();

  return ajustar;
}
