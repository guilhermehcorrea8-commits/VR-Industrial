import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";

// Ambientação: reflexos PBR de ambiente, poeira em suspensão e o pós-
// processamento (oclusão de ambiente + antisserrilhado). Alta e Média usam
// SMAA, que preserva melhor os detalhes finos que o FXAA; no modo Baixa fica
// só o FXAA, mais barato. Dentro do XR o composer é contornado — o Quest não
// tem orçamento para passes de tela cheia em 72 Hz.

export function criarAtmosfera({ scene, renderer, medidas = {} }) {
  const largura = medidas.largura ?? 20;
  const profundidade = medidas.profundidade ?? 25;
  const altura = medidas.alturaFundo ?? medidas.alturaFrente ?? 9;

  // ---------- CÉU EXTERNO ----------
  function construirCeu() {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    const gradiente = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradiente.addColorStop(0, "#6f91aa");
    gradiente.addColorStop(0.42, "#a9c0cd");
    gradiente.addColorStop(0.58, "#d8ddd7");
    gradiente.addColorStop(1, "#9aa19e");
    ctx.fillStyle = gradiente;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 34; i += 1) {
      const x = Math.random() * canvas.width;
      const y = 70 + Math.random() * 190;
      const raio = 35 + Math.random() * 95;
      const nuvem = ctx.createRadialGradient(x, y, 0, x, y, raio);
      nuvem.addColorStop(0, "rgba(244,247,246,0.13)");
      nuvem.addColorStop(0.55, "rgba(235,240,239,0.06)");
      nuvem.addColorStop(1, "rgba(235,240,239,0)");
      ctx.fillStyle = nuvem;
      ctx.fillRect(x - raio, y - raio * 0.45, raio * 2, raio * 0.9);
    }

    const textura = new THREE.CanvasTexture(canvas);
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.mapping = THREE.EquirectangularReflectionMapping;
    texturaCeu = textura;
    scene.background = texturaCeu;
    scene.backgroundIntensity = 0.9;
    scene.fog?.color.set(0xb8c1c1);
  }

  // ---------- AMBIENTE PBR ----------
  let alvoAmbiente = null;
  let texturaAmbiente = null;
  let texturaCeu = null;

  function construirAmbiente() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const sala = new RoomEnvironment();

    alvoAmbiente = pmrem.fromScene(sala, 0.04);
    texturaAmbiente = alvoAmbiente.texture;

    scene.environment = texturaAmbiente;
    scene.environmentIntensity = 0.5;

    sala.dispose?.();
    pmrem.dispose();
  }

  // Filtragem anisotrópica: o piso e os rótulos vistos em ângulo continuam
  // nítidos em vez de borrar no meio da sala. O limite é 8 em GPU normal e 2
  // em rasterização por software, onde cada amostra extra custa caro.
  const MAPAS = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"];

  function ajustarTexturas(raiz = scene, limite = null) {
    const nativo = renderer.capabilities?.getMaxAnisotropy?.() ?? 1;
    const maximo = Math.min(limite ?? nativo, 8);
    const vistas = new Set();

    raiz.traverse((objeto) => {
      if (!objeto.isMesh) return;

      const materiais = Array.isArray(objeto.material) ? objeto.material : [objeto.material];
      for (const material of materiais) {
        if (!material) continue;

        for (const chave of MAPAS) {
          const textura = material[chave];
          if (!textura || vistas.has(textura)) continue;
          vistas.add(textura);
          textura.anisotropy = maximo;
          textura.needsUpdate = true;
        }
      }
    });
  }

  // Chama depois que as máquinas carregarem: os materiais do GLB nascem com
  // envMapIntensity 1, que estoura o metal com o ambiente ligado.
  function ajustarMateriais(raiz = scene) {
    const materiais = new Set();

    raiz.traverse((objeto) => {
      if (!objeto.isMesh) return;
      if (Array.isArray(objeto.material)) {
        for (const material of objeto.material) materiais.add(material);
      } else if (objeto.material) {
        materiais.add(objeto.material);
      }
    });

    for (const material of materiais) {
      if (!material.isMeshStandardMaterial && !material.isMeshPhysicalMaterial) {
        continue;
      }

      const metalness = material.metalness ?? 0;
      material.envMapIntensity = material.transparent ? 0.95 : metalness > 0.55 ? 1.05 : metalness > 0.2 ? 0.62 : 0.38;
    }
  }

  // ---------- POEIRA ----------
  const QUANTIDADE = 384;
  const meiaL = largura / 2 - 0.4;
  const meiaP = profundidade / 2 - 0.4;
  const teto = Math.max(1, (medidas.alturaFrente ?? altura) - 0.6);
  const piso = 0.3;

  const posicoes = new Float32Array(QUANTIDADE * 3);
  const velocidades = new Float32Array(QUANTIDADE * 3);
  const fases = new Float32Array(QUANTIDADE);

  for (let i = 0; i < QUANTIDADE; i += 1) {
    const i3 = i * 3;
    posicoes[i3] = (Math.random() * 2 - 1) * meiaL;
    posicoes[i3 + 1] = piso + Math.random() * (teto - piso);
    posicoes[i3 + 2] = (Math.random() * 2 - 1) * meiaP;

    velocidades[i3] = (Math.random() - 0.5) * 0.06;
    velocidades[i3 + 1] = 0.008 + Math.random() * 0.03;
    velocidades[i3 + 2] = (Math.random() - 0.5) * 0.06;

    fases[i] = Math.random() * Math.PI * 2;
  }

  function texturaPoeira() {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;

    const ctx = canvas.getContext("2d");
    const gradiente = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradiente.addColorStop(0, "rgba(255,255,255,0.95)");
    gradiente.addColorStop(0.35, "rgba(255,255,255,0.38)");
    gradiente.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradiente;
    ctx.fillRect(0, 0, 64, 64);

    const textura = new THREE.CanvasTexture(canvas);
    textura.colorSpace = THREE.SRGBColorSpace;
    return textura;
  }

  const geometriaPoeira = new THREE.BufferGeometry();
  geometriaPoeira.setAttribute("position", new THREE.BufferAttribute(posicoes, 3));

  const materialPoeira = new THREE.PointsMaterial({
    map: texturaPoeira(),
    color: 0xfff4dc,
    size: 0.042,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    blending: THREE.NormalBlending
  });

  const poeira = new THREE.Points(geometriaPoeira, materialPoeira);
  poeira.name = "PoeiraSuspensa";
  poeira.renderOrder = 2;
  poeira.frustumCulled = false;
  scene.add(poeira);

let tempo = 0;
let acumuladorPoeira = 0;

const INTERVALO_POEIRA = 1 / 30;

function atualizarPoeira(delta) {
    if (!poeira.visible) return;

    acumuladorPoeira += Math.min(delta, 0.05);

    if (acumuladorPoeira < INTERVALO_POEIRA) return;

    const passo = acumuladorPoeira;
    acumuladorPoeira = 0;
    tempo += passo;

    const atributo = geometriaPoeira.attributes.position;
    const array = atributo.array;
    const balanco = Math.sin(tempo * 0.35);

    for (let i = 0; i < QUANTIDADE; i += 1) {
        const i3 = i * 3;

        array[i3] +=
            (velocidades[i3] + balanco * 0.004) * passo;

        array[i3 + 1] += velocidades[i3 + 1] * passo;

        array[i3 + 2] +=
            (velocidades[i3 + 2] +
            Math.cos(tempo * 0.3 + fases[i]) * 0.005) * passo;

        if (array[i3] > meiaL) array[i3] = -meiaL;
        else if (array[i3] < -meiaL) array[i3] = meiaL;

        if (array[i3 + 1] > teto) array[i3 + 1] = piso;

        if (array[i3 + 2] > meiaP) array[i3 + 2] = -meiaP;
        else if (array[i3 + 2] < -meiaP) array[i3 + 2] = meiaP;
    }

        atributo.needsUpdate = true;
}


construirCeu();
construirAmbiente();


return {
  atualizar: atualizarPoeira,

  definirPoeira(ativa) {
    poeira.visible = Boolean(ativa);
  },

  ajustarMateriais,
  ajustarTexturas,

  dispose() {
  scene.remove(poeira);

  geometriaPoeira.dispose();
  materialPoeira.map?.dispose();
  materialPoeira.dispose();

  if (scene.background === texturaCeu) {
    scene.background = null;
    texturaCeu.dispose();
  }

  if (scene.environment === texturaAmbiente) {
    scene.environment = null;
  }

  alvoAmbiente?.dispose();
}
};
}

// ---------- PÓS-PROCESSAMENTO ----------

export function criarPosProcessamento({ renderer, scene, camera, qualidade = "alta" }) {
  let composer = null;
  let passes = [];
  let fxaa = null;
  let qualidadeAtual = "baixa";
  let largura = Math.max(1, window.innerWidth);
  let altura = Math.max(1, window.innerHeight);

  function destruir() {
    for (const passe of passes) passe.dispose?.();
    passes = [];
    fxaa = null;
    composer?.dispose?.();
    composer = null;
  }

  // O composer agora roda na mesma escala do renderer: a nitidez vem da
  // resolução definida pelo modo, não de um buffer reduzido.
  function proporcaoComposer() {
    return renderer.getPixelRatio();
  }

  function atualizarFXAA() {
    if (!fxaa) return;
    const proporcao = proporcaoComposer();
    fxaa.material.uniforms.resolution.value.set(
      1 / Math.max(1, largura * proporcao),
      1 / Math.max(1, altura * proporcao)
    );
  }

  function construir(novaQualidade) {
    destruir();
    qualidadeAtual = novaQualidade;

    composer = new EffectComposer(renderer);
    composer.setPixelRatio(proporcaoComposer());
    composer.setSize(largura, altura);

    const renderPass = new RenderPass(scene, camera);
    passes.push(renderPass);
    composer.addPass(renderPass);

    // O modo Baixa abre mão de oclusão e bloom para render, mas mantém um
    // antisserrilhado barato (FXAA) para as bordas não ficarem serrilhadas.
    // O GTAO é o passe mais caro: fica só no Alta. O Média mantém um bloom
    // discreto, que custa pouco e dá o brilho metálico.
    if (novaQualidade === "alta") {
      const gtao = new GTAOPass(scene, camera, largura, altura);
      gtao.output = GTAOPass.OUTPUT.Default;
      gtao.blendIntensity = 0.95;
      gtao.updateGtaoMaterial({
        radius: 0.5,
        distanceExponent: 1.4,
        thickness: 0.7,
        scale: 1.0,
        samples: 8,
        distanceFallOff: 1.0,
        screenSpaceRadius: false
      });
      gtao.updatePdMaterial({
        lumaPhi: 10,
        depthPhi: 2,
        normalPhi: 3,
        radius: 4,
        radiusExponent: 1,
        rings: 2,
        samples: 8
      });
      passes.push(gtao);
      composer.addPass(gtao);

      const bloom = new UnrealBloomPass(
        new THREE.Vector2(largura, altura),
        0.2,
        0.35,
        0.94
      );
      passes.push(bloom);
      composer.addPass(bloom);
    } else if (novaQualidade === "equilibrada") {
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(largura, altura),
        0.06,
        0.35,
        0.94
      );
      passes.push(bloom);
      composer.addPass(bloom);
    }

    if (novaQualidade === "baixa") {
      const output = new OutputPass();
      passes.push(output);
      composer.addPass(output);

      fxaa = new ShaderPass(FXAAShader);
      passes.push(fxaa);
      composer.addPass(fxaa);
      atualizarFXAA();
    } else {
      // O SMAA trabalha em linear-sRGB e por isso entra antes do OutputPass.
      // Nas bordas ele preserva o detalhe fino sem o leve borrão do FXAA.
      const smaa = new SMAAPass();
      passes.push(smaa);
      composer.addPass(smaa);

      const output = new OutputPass();
      passes.push(output);
      composer.addPass(output);
    }
  }

  // No XR o composer é contornado: o runtime compõe as duas vistas e os
  // passes de tela cheia só gastariam o frame.
  function render() {
    if (!composer || renderer.xr.isPresenting) {
      renderer.render(scene, camera);
      return;
    }
    composer.render();
  }

  function setSize(novaLargura, novaAltura) {
    largura = Math.max(1, novaLargura);
    altura = Math.max(1, novaAltura);
    if (!composer) return;
    composer.setPixelRatio(proporcaoComposer());
    composer.setSize(largura, altura);
    atualizarFXAA();
  }

  function setQualidade(nova) {
    if (!nova || nova === qualidadeAtual) return;
    construir(nova);
  }

  function dispose() {
    destruir();
  }

  construir(qualidade);

  return {
    render,
    setSize,
    setQualidade,
    dispose,
    get qualidade() { return qualidadeAtual; },
    get ativo() { return Boolean(composer); }
  };
}
