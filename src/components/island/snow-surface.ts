import type * as THREE from "three";

/**
 * 눈 표면 (매끈한 솜눈) — 텍스처를 되풀이해 깔면 같은 무늬가 반복돼 보여서, 화면의 점마다 실제 위치
 * (월드 좌표)로 노이즈를 계산한다. 잔결·요철 없이 수 미터 크기 눈더미의 옅은 푸른 그늘과 아주 완만한
 * 기복만 두고, 자리마다 다른 작은 반짝임을 더한다. 재질의 기존 onBeforeCompile(땅 휘기 등) 뒤에 이어 붙인다.
 *
 * mask "full": 전부 눈 (지붕 눈) · "white": 정점 색이 하얀 곳만 (눈 덮인 땅)
 */
export const snowUniforms = { uSnowTime: { value: 0 } };

const GLSL = /* glsl */ `
uniform float uSnowTime;
varying vec3 vSnowWorld;
float snHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float snNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(snHash(i), snHash(i + vec2(1.0, 0.0)), u.x), mix(snHash(i + vec2(0.0, 1.0)), snHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float snFbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 r = mat2(1.6, 1.2, -1.2, 1.6);
  for (int k = 0; k < 5; k++) { v += a * snNoise(p); p = r * p; a *= 0.5; }
  return v;
}
vec3 snPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}
`;

export function applySnowSurface(m: THREE.Material, opts: { mask: "full" | "white"; scale: number; bump: number; sparkle: number }) {
  if (m.userData.snowSurface) return;
  m.userData.snowSurface = true;
  const prev = m.onBeforeCompile;
  const s = opts.scale.toFixed(3);
  const mask = opts.mask === "white" ? "smoothstep(0.8, 0.93, min(min(vColor.r, vColor.g), vColor.b))" : "1.0";
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    shader.uniforms.uSnowTime = snowUniforms.uSnowTime;
    shader.vertexShader = `varying vec3 vSnowWorld;\n${shader.vertexShader.replace(
      "#include <project_vertex>",
      "vSnowWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>",
    )}`;
    shader.fragmentShader = `${GLSL}\n${shader.fragmentShader}`
      // 색 — 큰 눈더미의 옅은 푸른 그늘만 (잔결 없이 매끈하게)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
  float snMask = ${mask};
  float snBig = snFbm(vSnowWorld.xz * ${s} * 0.35);
  vec3 snTint = mix(vec3(0.88, 0.92, 0.98), vec3(1.0), smoothstep(0.3, 0.7, snBig));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * snTint, snMask);
  float snH = snBig * 0.25;`,
      )
      // 기복 — 눈더미 높이의 기울기로 법선을 아주 살짝만 흔든다
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
  normal = snPerturb(-vViewPosition, normal, vec2(dFdx(snH), dFdy(snH)) * ${opts.bump.toFixed(3)} * snMask, faceDirection);`,
      )
      // 반짝임 — 자리마다 다른 작은 점이 제각각 깜빡인다
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
  vec2 snCell = floor(vSnowWorld.xz * ${(opts.scale * 38).toFixed(2)});
  float snR = snHash(snCell);
  float snGlint = step(0.985, snR) * pow(0.5 + 0.5 * sin(uSnowTime * (2.0 + snR * 3.0) + snR * 80.0), 6.0);
  totalEmissiveRadiance += vec3(snGlint * snMask * ${opts.sparkle.toFixed(2)});`,
      );
  };
  const prevKey = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${prevKey()}-snow-${opts.mask}-${s}`;
  m.needsUpdate = true;
}
