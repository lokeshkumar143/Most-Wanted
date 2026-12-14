import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export interface PostFxFrameParams {
  dt: number;
  speedKmh: number;
  nitroActive: boolean;
  nightFactor: number; // 0 = bright day, 1 = night
}

const MostWantedGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uSpeedFactor: { value: 0 },
    uNitroFactor: { value: 0 },
    uImpactFlash: { value: 0 },
    uNightFactor: { value: 0 },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSpeedFactor;
    uniform float uNitroFactor;
    uniform float uImpactFlash;
    uniform float uNightFactor;
    uniform float uTime;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 center = vec2(0.5, 0.47);
      vec2 toEdge = vUv - center;
      float r = length(toEdge);
      float edgeMask = smoothstep(0.16, 0.88, r);

      // 1. Radial speed blur (driven by highway speed & nitrous)
      float blurStrength = (uSpeedFactor * 0.014 + uNitroFactor * 0.018) * edgeMask;
      vec2 radialDir = toEdge * blurStrength;

      // 2. Chromatic aberration (subtle base, stronger on nitro & collision impact)
      float ca = (0.0007 + uSpeedFactor * 0.0022 + uNitroFactor * 0.0034 + uImpactFlash * 0.0065) * edgeMask;
      vec2 caOffset = toEdge * ca;

      vec3 col = vec3(0.0);
      if (blurStrength > 0.0004) {
        // 5-tap outward radial streak with split R/B at outer taps
        vec3 s0 = vec3(
          texture2D(tDiffuse, clamp(vUv + caOffset, 0.001, 0.999)).r,
          texture2D(tDiffuse, vUv).g,
          texture2D(tDiffuse, clamp(vUv - caOffset, 0.001, 0.999)).b
        );
        vec3 s1 = texture2D(tDiffuse, clamp(vUv - radialDir * 0.35, 0.001, 0.999)).rgb;
        vec3 s2 = texture2D(tDiffuse, clamp(vUv - radialDir * 0.70, 0.001, 0.999)).rgb;
        vec3 s3 = texture2D(tDiffuse, clamp(vUv - radialDir * 1.05, 0.001, 0.999)).rgb;
        vec3 s4 = texture2D(tDiffuse, clamp(vUv - radialDir * 1.45, 0.001, 0.999)).rgb;
        col = s0 * 0.34 + s1 * 0.25 + s2 * 0.19 + s3 * 0.13 + s4 * 0.09;
      } else {
        float rCh = texture2D(tDiffuse, clamp(vUv + caOffset, 0.001, 0.999)).r;
        float gCh = texture2D(tDiffuse, vUv).g;
        float bCh = texture2D(tDiffuse, clamp(vUv - caOffset, 0.001, 0.999)).b;
        col = vec3(rCh, gCh, bCh);
      }

      // 3. Fairhaven AAA Motorsport color grade: obsidian teal shadows, warm amber highlights
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowW = 1.0 - smoothstep(0.03, 0.44, luma);
      float highW = smoothstep(0.30, 1.30, luma);

      vec3 tealShadow = mix(vec3(0.89, 0.98, 1.08), vec3(0.82, 0.96, 1.14), uNightFactor);
      vec3 warmHigh = mix(vec3(1.08, 1.01, 0.91), vec3(1.11, 0.98, 0.88), uNightFactor);
      col *= mix(vec3(1.0), tealShadow, shadowW * 0.62);
      col *= mix(vec3(1.0), warmHigh, highW * 0.54);

      // Punchy S-curve cinema contrast while preserving HDR bloom highlights
      col = max(col, vec3(0.0));
      col = mix(col, pow(col + vec3(0.0001), vec3(1.06)), 0.52);

      // 4. Nitro electric-cyan peripheral rush tint
      float nitroEdge = uNitroFactor * smoothstep(0.22, 0.92, r);
      col += vec3(0.05, 0.34, 0.74) * nitroEdge * 0.48;

      // 5. Collision / barricade impact flash
      if (uImpactFlash > 0.001) {
        float flashRim = mix(0.45, 1.0, edgeMask);
        col += vec3(0.95, 0.68, 0.36) * uImpactFlash * 0.38 * flashRim;
      }

      // 6. Cinematic vignette (tightens subtly at high speed)
      float vig = 1.0 - smoothstep(0.42, 1.24, r) * (0.24 + uSpeedFactor * 0.14 + uNitroFactor * 0.08);
      col *= vig;

      // 7. Very light animated film grain to prevent sky/dusk banding
      float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.31) * 256.0) - 0.5) * 0.016;
      col = max(col + vec3(grain), vec3(0.0));

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Builds a procedural dusk-city IBL environment map via PMREMGenerator:
 * sodium-orange horizon band, deep-blue upper dusk sky, dark wet asphalt ground,
 * skyline silhouettes, and crisp street-lamp light boxes for realistic car-paint reflections.
 */
export function buildDuskCityEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Procedural dusk sky + sodium-orange horizon + dark road dome
  const skyGeo = new THREE.SphereGeometry(50, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        // Deep-blue dusk zenith down to cool indigo mid-sky
        vec3 zenith = vec3(0.05, 0.11, 0.28);
        vec3 midSky = vec3(0.14, 0.24, 0.46);
        // Warm sodium-orange urban horizon glow
        vec3 horizon = vec3(1.55, 0.66, 0.22);
        // Dark wet asphalt ground with subtle warm urban bounce
        vec3 ground = vec3(0.06, 0.07, 0.10);

        vec3 col;
        if (y >= 0.0) {
          float hBand = exp(-y * 8.5);
          vec3 skyGrad = mix(midSky, zenith, smoothstep(0.05, 0.72, y));
          col = mix(skyGrad, horizon, hBand * 0.92);
          // Subtle sunset hot-spot on the western horizon
          float sunAz = max(0.0, dot(normalize(vec3(vDir.x, 0.0, vDir.z)), normalize(vec3(0.75, 0.0, 0.65))));
          col += vec3(1.8, 0.88, 0.36) * pow(sunAz, 10.0) * exp(-abs(y - 0.08) * 14.0);
        } else {
          float gBounce = exp(y * 7.0);
          col = mix(ground, horizon * 0.32, gBounce);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));
  disposables.push(skyGeo, skyMat);

  // 2. Dark urban skyline blocks around the horizon for crisp door/fender reflections
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const towerMat = new THREE.MeshBasicMaterial({ color: 0x0b101b });
  disposables.push(towerGeo, towerMat);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const dist = 34;
    const w = 3.2 + (i % 3) * 1.4;
    const h = 4.5 + ((i * 7) % 9) * 1.4;
    const m = new THREE.Mesh(towerGeo, towerMat);
    m.scale.set(w, h, 3.0);
    m.position.set(Math.cos(a) * dist, h * 0.5 - 1.5, Math.sin(a) * dist);
    m.lookAt(0, m.position.y, 0);
    envScene.add(m);
  }

  // 3. Bright overhead & roadside street-lamp light boxes (warm sodium + crisp xenon + neon cyan strips)
  const lampGeo = new THREE.BoxGeometry(1, 1, 1);
  const sodiumLampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.6, 2.85, 1.05) });
  const coolLampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 4.2, 5.4) });
  const neonCyanMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.65, 3.6, 4.8) });
  const crimsonAccentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 0.55, 0.45) });
  disposables.push(lampGeo, sodiumLampMat, coolLampMat, neonCyanMat, crimsonAccentMat);

  // Overhead highway & commercial studio light-box corridor for crisp hood/roof clearcoat reflections
  for (let i = -3; i <= 3; i++) {
    const lamp = new THREE.Mesh(lampGeo, i % 2 === 0 ? coolLampMat : sodiumLampMat);
    lamp.scale.set(2.1, 0.35, 3.8);
    lamp.position.set(i * 4.5, 13.0, i % 2 === 0 ? -8.5 : 8.5);
    envScene.add(lamp);
  }

  // Horizon sodium streetlamp ring + cyan/crimson urban reflection accents
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.18;
    const mat = i % 4 === 1 ? neonCyanMat : i % 6 === 3 ? crimsonAccentMat : sodiumLampMat;
    const isAccent = mat !== sodiumLampMat;
    const lamp = new THREE.Mesh(lampGeo, mat);
    lamp.scale.set(isAccent ? 4.2 : 2.1, isAccent ? 1.8 : 0.85, 0.45);
    lamp.position.set(Math.cos(a) * 25, isAccent ? 5.0 : 6.4, Math.sin(a) * 25);
    lamp.lookAt(0, lamp.position.y, 0);
    envScene.add(lamp);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  for (const d of disposables) d.dispose();

  return rt.texture;
}

export class PostFxPipeline {
  private readonly composer: EffectComposer;
  private readonly renderTarget: THREE.WebGLRenderTarget;
  private readonly bloomPass: UnrealBloomPass;
  private readonly gradePass: ShaderPass;
  private readonly outputPass: OutputPass;

  private smoothSpeed = 0;
  private smoothNitro = 0;
  private impactFlash = 0;
  private elapsed = 0;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    width: number,
    height: number,
  ) {
    const dpr = renderer.getPixelRatio();
    const rtW = Math.max(1, Math.floor(width * dpr));
    const rtH = Math.max(1, Math.floor(height * dpr));

    // HalfFloat HDR render target with 4x MSAA so edges stay crisp without FXAA softness
    this.renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      samples: 4,
    });

    this.composer = new EffectComposer(renderer, this.renderTarget);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.12, // strength (dynamically updated day -> night)
      0.38, // radius
      2.2, // threshold (dynamically updated day -> night)
    );
    this.composer.addPass(this.bloomPass);

    this.gradePass = new ShaderPass(MostWantedGradeShader);
    this.composer.addPass(this.gradePass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  public triggerImpactFlash(intensity = 0.7) {
    this.impactFlash = Math.min(1, Math.max(this.impactFlash, intensity));
  }

  public update(params: PostFxFrameParams) {
    const dt = Math.min(0.05, Math.max(0, params.dt));
    this.elapsed += dt;

    const night = THREE.MathUtils.clamp(params.nightFactor, 0, 1);

    // Dynamic day/twilight/night bloom: luminous xenon headlights, taillights, police lightbars & N2O flames
    this.bloomPass.strength = THREE.MathUtils.lerp(0.22, 0.56, night);
    this.bloomPass.threshold = THREE.MathUtils.lerp(1.32, 0.72, night);
    this.bloomPass.radius = THREE.MathUtils.lerp(0.42, 0.64, night);

    const targetSpeed = THREE.MathUtils.clamp((params.speedKmh - 105) / 195, 0, 1);
    this.smoothSpeed = THREE.MathUtils.damp(this.smoothSpeed, targetSpeed, 6.5, dt);
    this.smoothNitro = THREE.MathUtils.damp(this.smoothNitro, params.nitroActive ? 1 : 0, 8.0, dt);
    this.impactFlash = Math.max(0, this.impactFlash - dt * 3.8);

    const u = this.gradePass.uniforms;
    u.uSpeedFactor.value = this.smoothSpeed;
    u.uNitroFactor.value = this.smoothNitro;
    u.uImpactFlash.value = this.impactFlash;
    u.uNightFactor.value = night;
    u.uTime.value = this.elapsed;
  }

  public render() {
    this.composer.render();
  }

  public resize(width: number, height: number, pixelRatio: number) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(width, height);
  }

  public dispose() {
    this.bloomPass.dispose();
    this.gradePass.dispose();
    this.outputPass.dispose();
    this.renderTarget.dispose();
    this.composer.dispose();
  }
}
