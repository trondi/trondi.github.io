import * as THREE from "three";

/**
 * 지붕에 쌓인 눈 — 모델의 지붕 경사면을 격자에 찍어 "지붕 높이 지도"를 만들고, 그 위에 도톰하고
 * 울퉁불퉁한 눈 이불을 덮는다. 가장자리는 한 칸 밖으로 둥글게 처져 처마를 덮고, 처마 끝에는 고드름을 단다.
 *
 * 만든 도형은 모델 좌표(template 기준)이고, 정점마다 aLift(지붕 면에서 눈 위까지 올라간 높이,
 * 고드름 끝은 아래로 내려간 만큼 음수)를 함께 담는다. 셰이더에서 쌓인 정도(0~1)에 맞춰
 * 그만큼 내려 주면 눈이 서서히 쌓이고 녹는다.
 */
export type RoofSnowGeometry = { blanket: THREE.BufferGeometry; icicles: THREE.BufferGeometry | null };

const noise = (x: number, z: number) =>
  0.5 + 0.25 * Math.sin(x * 7.3 + Math.sin(z * 5.1) * 1.7) + 0.25 * Math.sin(z * 6.7 - x * 3.9);

export function buildRoofSnow(template: THREE.Object3D, opts: { minUp?: number; maxUp?: number; minHeight?: number } = {}): RoofSnowGeometry | null {
  const minUp = opts.minUp ?? 0.42;
  const maxUp = opts.maxUp ?? 0.97;
  template.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(template.matrixWorld).invert();
  // 1) 모델 전체 크기와, 지붕 경사면 삼각형 모으기 (아래쪽 계단·받침 윗면은 뺀다)
  const box = new THREE.Box3().setFromObject(template).applyMatrix4(toRoot);
  const H = box.max.y - box.min.y;
  const minY = box.min.y + H * (opts.minHeight ?? 0.35);
  const tris: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  template.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = new THREE.Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld);
    const pos = mesh.geometry.getAttribute("position");
    const idx = mesh.geometry.index;
    const count = idx ? idx.count : pos.count;
    for (let t = 0; t < count; t += 3) {
      const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(m);
      b.fromBufferAttribute(pos, i1).applyMatrix4(m);
      c.fromBufferAttribute(pos, i2).applyMatrix4(m);
      n.subVectors(b, a).cross(c.clone().sub(a));
      const len = n.length();
      if (len < 1e-10) continue;
      const up = n.y / len;
      if (up < minUp || up > maxUp || (a.y + b.y + c.y) / 3 < minY) continue;
      tris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  });
  if (!tris.length) return null;
  // 2) 격자에 지붕 높이 찍기 (겹치는 곳은 가장 높은 면)
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < tris.length; i += 3) {
    x0 = Math.min(x0, tris[i]); x1 = Math.max(x1, tris[i]);
    z0 = Math.min(z0, tris[i + 2]); z1 = Math.max(z1, tris[i + 2]);
  }
  const size = Math.max(x1 - x0, z1 - z0);
  const step = size / 44;
  const T = size * 0.035; // 눈 두께
  const pad = 2;
  const nx = Math.ceil((x1 - x0) / step) + 1 + pad * 2;
  const nz = Math.ceil((z1 - z0) / step) + 1 + pad * 2;
  const gx = (i: number) => x0 + (i - pad) * step;
  const gz = (j: number) => z0 + (j - pad) * step;
  const hgt = new Float32Array(nx * nz).fill(NaN);
  for (let t = 0; t < tris.length; t += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = tris.slice(t, t + 9);
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-12) continue;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / step) + pad), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx, cx) - x0) / step) + pad);
    const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / step) + pad), j1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz, cz) - z0) / step) + pad);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const px = gx(i), pz = gz(j);
        const w1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / d;
        const w2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / d;
        const w3 = 1 - w1 - w2;
        if (w1 < -1e-4 || w2 < -1e-4 || w3 < -1e-4) continue;
        const y = w1 * ay + w2 * by + w3 * cy;
        const k = j * nx + i;
        if (Number.isNaN(hgt[k]) || y > hgt[k]) hgt[k] = y;
      }
    }
  }
  const has = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < nz && !Number.isNaN(hgt[j * nx + i]);
  // 3) 한 칸 밖으로 넓혀 처마를 덮는 처진 가장자리 만들기
  const roof = Float32Array.from(hgt);
  const rim = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      if (has(i, j)) continue;
      let sum = 0, cnt = 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (has(i + di, j + dj)) {
          sum += hgt[(j + dj) * nx + i + di];
          cnt++;
        }
      }
      if (cnt) {
        roof[j * nx + i] = sum / cnt;
        rim[j * nx + i] = 1;
      }
    }
  }
  const on = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < nz && !Number.isNaN(roof[j * nx + i]);
  // 높이가 크게 끊기는 곳(높은 지붕과 그 아래 낮은 지붕 사이)은 눈을 잇지 않는다 — 이으면 벽을 덮는다
  const gap = step * 2.2;
  const joined = (k1: number, k2: number) => Math.abs(roof[k1] - roof[k2]) < gap;
  // 4) 눈 이불 — 안쪽은 두껍고 울퉁불퉁, 지붕 끝은 얇아지고, 처진 가장자리는 지붕보다 살짝 아래로
  const vid = new Int32Array(nx * nz).fill(-1);
  const pos: number[] = [];
  const lift: number[] = [];
  const uv: number[] = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      if (!on(i, j)) continue;
      const k = j * nx + i;
      const px = gx(i), pz = gz(j);
      let edge = false;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!has(i + di, j + dj) || !joined(k, (j + dj) * nx + i + di)) edge = true;
      }
      const bump = T * (0.7 + 0.6 * noise(px / size * 6, pz / size * 6));
      const l = rim[k] ? -T * 0.55 : edge ? bump * 0.7 : bump;
      vid[k] = pos.length / 3;
      pos.push(px, roof[k] + l, pz);
      // 질감 텍스처는 위에서 내려다본 좌표로 — 지붕 폭에 여덟 번쯤 되풀이
      uv.push(px / (size / 8), pz / (size / 8));
      lift.push(rim[k] ? T * 0.35 : l);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const ks = [j * nx + i, j * nx + i + 1, (j + 1) * nx + i, (j + 1) * nx + i + 1].filter((k) => vid[k] >= 0);
      const ys = ks.map((k) => roof[k]);
      if (ys.length && Math.max(...ys) - Math.min(...ys) > gap) continue;
      const p00 = vid[j * nx + i], p10 = vid[j * nx + i + 1], p01 = vid[(j + 1) * nx + i], p11 = vid[(j + 1) * nx + i + 1];
      if (p00 >= 0 && p10 >= 0 && p01 >= 0 && p11 >= 0) index.push(p00, p01, p10, p10, p01, p11);
      else if (p00 >= 0 && p10 >= 0 && p01 >= 0) index.push(p00, p01, p10);
      else if (p10 >= 0 && p01 >= 0 && p11 >= 0) index.push(p10, p01, p11);
      else if (p00 >= 0 && p01 >= 0 && p11 >= 0) index.push(p00, p01, p11);
      else if (p00 >= 0 && p10 >= 0 && p11 >= 0) index.push(p00, p11, p10);
    }
  }
  if (!index.length) return null;
  const blanket = new THREE.BufferGeometry();
  blanket.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  blanket.setAttribute("aLift", new THREE.Float32BufferAttribute(lift, 1));
  blanket.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  blanket.setIndex(index);
  blanket.computeVertexNormals();
  // 5) 고드름 — 처진 가장자리 중 아래로 내려가는 쪽(처마)에 띄엄띄엄
  const ice: number[] = [];
  const iceLift: number[] = [];
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (!rim[k] || rnd() > 0.45) continue;
      // 안쪽 이웃보다 낮은 가장자리(지붕이 내려가는 쪽 끝)만
      let inner = -Infinity;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (has(i + di, j + dj)) inner = Math.max(inner, hgt[(j + dj) * nx + i + di]);
      if (inner - roof[k] < step * 0.25) continue;
      const topY = roof[k] - T * 0.35;
      const len = T * (1.6 + rnd() * 2.2);
      const r = T * 0.32;
      const px = gx(i), pz = gz(j);
      for (let s = 0; s < 5; s++) {
        const a0 = (s / 5) * Math.PI * 2, a1 = ((s + 1) / 5) * Math.PI * 2;
        ice.push(px + Math.cos(a0) * r, topY, pz + Math.sin(a0) * r, px, topY - len, pz, px + Math.cos(a1) * r, topY, pz + Math.sin(a1) * r);
        iceLift.push(0, -len, 0);
      }
    }
  }
  let icicles: THREE.BufferGeometry | null = null;
  if (ice.length) {
    icicles = new THREE.BufferGeometry();
    icicles.setAttribute("position", new THREE.Float32BufferAttribute(ice, 3));
    icicles.setAttribute("aLift", new THREE.Float32BufferAttribute(iceLift, 1));
    icicles.computeVertexNormals();
  }
  return { blanket, icicles };
}

/**
 * 눈 질감 텍스처 세 장 (캔버스에 직접 그린다, 256px, 되풀이) —
 * map: 흰 바탕에 옅은 푸른 회색 얼룩, bump: 오돌토돌한 요철, sparkle: 반짝이는 작은 점 (발광 맵)
 */
export function makeSnowTextures() {
  const S = 256;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const canvas = (paint: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d")!;
    paint(g);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  // 되풀이 경계가 티 나지 않게 가장자리 근처 얼룩은 반대편에도 그린다
  const blob = (g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        gr.addColorStop(0, color);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr;
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
  };
  const map = canvas((g) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) blob(g, rnd() * S, rnd() * S, 20 + rnd() * 46, `rgba(214,228,244,${0.05 + rnd() * 0.08})`);
    for (let i = 0; i < 140; i++) blob(g, rnd() * S, rnd() * S, 2.5 + rnd() * 6, `rgba(200,216,238,${0.1 + rnd() * 0.12})`);
  });
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = canvas((g) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 80; i++) blob(g, rnd() * S, rnd() * S, 16 + rnd() * 30, rnd() < 0.5 ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.14)");
    for (let i = 0; i < 700; i++) blob(g, rnd() * S, rnd() * S, 1.5 + rnd() * 3, rnd() < 0.5 ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.22)");
  });
  const sparkle = canvas((g) => {
    g.fillStyle = "#000000";
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 120; i++) {
      const x = rnd() * S, y = rnd() * S;
      g.fillStyle = `rgba(255,255,255,${0.6 + rnd() * 0.4})`;
      g.fillRect(x, y, rnd() < 0.2 ? 2 : 1, rnd() < 0.2 ? 2 : 1);
    }
  });
  return { map, bump, sparkle };
}
