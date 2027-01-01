import * as THREE from "three";

type Mat = (color: string) => THREE.Material;

/**
 * 섬 상점 가판대 — 나무 계산대와 선반, 민트·흰색 줄무늬 차양, 지붕 위 간판.
 * 계산대 위에는 사과·오렌지 상자, 조개 바구니, 계산 종. 밑면 가운데가 원점이고 앞(+z)을 본다.
 * 폭 약 2.5 × 깊이 1.9 × 높이 2.7 (간판 포함)
 */
export function buildShopStall(mat: Mat, signMat: THREE.Material) {
  const g = new THREE.Group();
  const wood = mat("#c48a55");
  const woodLight = mat("#e3b47c");
  const woodDark = mat("#8a5a36");
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };

  // 계산대 — 앞판에 나무 결 세 줄, 위에 밝은 상판
  box(2.0, 0.8, 0.7, wood, 0, 0.4, 0.35);
  box(2.12, 0.08, 0.82, woodLight, 0, 0.84, 0.35);
  for (const y of [0.2, 0.42, 0.64]) box(2.0, 0.025, 0.02, woodDark, 0, y, 0.71);
  // 뒤쪽 선반
  box(2.0, 1.5, 0.14, wood, 0, 0.75, -0.62);
  for (const y of [0.9, 1.3]) box(1.9, 0.05, 0.32, woodLight, 0, y, -0.46);

  // 기둥 네 개
  const postGeo = new THREE.CylinderGeometry(0.055, 0.065, 2.1, 8);
  for (const [x, z, h] of [[-1.05, 0.78, 1.9], [1.05, 0.78, 1.9], [-1.05, -0.66, 2.25], [1.05, -0.66, 2.25]] as const) {
    const p = new THREE.Mesh(postGeo, woodDark);
    p.scale.y = h / 2.1;
    p.position.set(x, h / 2, z);
    g.add(p);
  }

  // 줄무늬 차양 — 뒤가 높고 앞이 낮은 경사, 앞 끝에 물결 모양 술
  const awning = new THREE.Group();
  awning.position.set(0, 2.08, 0.06);
  awning.rotation.x = 0.2;
  const stripes = 8;
  const mint = mat("#6fc3a5");
  const cream = mat("#fbf6ea");
  for (let i = 0; i < stripes; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(2.5 / stripes, 0.06, 1.9), i % 2 ? cream : mint);
    s.position.x = -1.25 + (i + 0.5) * (2.5 / stripes);
    awning.add(s);
  }
  const scallopGeo = new THREE.CylinderGeometry(0.155, 0.155, 0.05, 12, 1, false, 0, Math.PI);
  for (let i = 0; i < stripes; i++) {
    const sc = new THREE.Mesh(scallopGeo, i % 2 ? cream : mint);
    sc.rotation.set(Math.PI / 2, Math.PI / 2, 0);
    sc.position.set(-1.25 + (i + 0.5) * (2.5 / stripes), -0.02, 0.95);
    awning.add(sc);
  }
  g.add(awning);

  // 간판 — 차양 위 뒤쪽에 세운 나무판
  const board = box(1.5, 0.5, 0.08, woodDark, 0, 2.62, -0.3);
  board.rotation.x = -0.08;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.4), signMat);
  face.position.set(0, 2.62, -0.255);
  face.rotation.x = -0.08;
  g.add(face);

  // 계산대 위 물건 — 과일 상자 둘, 조개 바구니, 계산 종
  const crate = (x: number, fruit: string) => {
    box(0.42, 0.16, 0.32, woodLight, x, 0.96, 0.32);
    const ball = new THREE.IcosahedronGeometry(0.075, 1);
    for (const [dx, dz] of [[-0.11, -0.06], [0.0, 0.06], [0.11, -0.05], [-0.06, 0.08], [0.09, 0.08]]) {
      const f = new THREE.Mesh(ball, mat(fruit));
      f.position.set(x + dx, 1.08, 0.32 + dz);
      g.add(f);
    }
  };
  crate(-0.68, "#d9453a");
  crate(-0.18, "#f0922f");
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.13, 10), mat("#d9b98a"));
  basket.position.set(0.33, 0.95, 0.34);
  g.add(basket);
  for (const [dx, dz, c] of [[-0.06, 0, "#f4b6c2"], [0.06, 0.03, "#fbf3e6"], [0, -0.06, "#f0c48a"]] as const) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), mat(c));
    sh.scale.set(1, 0.5, 1.2);
    sh.position.set(0.33 + dx, 1.02, 0.34 + dz);
    g.add(sh);
  }
  const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.02, 12), woodDark);
  bellBase.position.set(0.78, 0.89, 0.42);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#f2c94c"));
  bell.position.set(0.78, 0.9, 0.42);
  g.add(bellBase, bell);

  // 선반 위 병과 화분
  const jarGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.18, 10);
  [["#f5d26b", -0.7], ["#e8707a", -0.45], ["#4f9fd0", -0.2]].forEach(([c, x]) => {
    const j = new THREE.Mesh(jarGeo, mat(c as string));
    j.position.set(x as number, 1.02, -0.46);
    g.add(j);
  });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.14, 10), mat("#c96f5a"));
  pot.position.set(0.55, 1.4, -0.46);
  const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), mat("#6faa4f"));
  leaf.position.set(0.55, 1.56, -0.46);
  g.add(pot, leaf);

  return g;
}

/** 간판 그림 — 크림색 판에 코인 그림과 "섬 상점" */
export function shopSignTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 148;
  const x = c.getContext("2d")!;
  x.fillStyle = "#fbf1d6";
  x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = "#c48a55";
  x.lineWidth = 10;
  x.strokeRect(5, 5, c.width - 10, c.height - 10);
  // 코인
  x.fillStyle = "#f2c94c";
  x.beginPath();
  x.arc(96, 74, 40, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = "#c9962a";
  x.lineWidth = 6;
  x.stroke();
  x.fillStyle = "#c9962a";
  x.font = "bold 44px sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText("C", 96, 76);
  x.fillStyle = "#6a4a2e";
  x.font = "bold 74px 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
  x.fillText("섬 상점", 310, 78);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
