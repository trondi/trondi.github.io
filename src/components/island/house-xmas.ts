import * as THREE from "three";

/**
 * 크리스마스 시즌(11월~1월 6일)의 집 장식 — 앞 박공·용마루·양옆 지붕선·처마·벽 모서리의 전구, 아치형 현관 테두리 전구,
 * 굴뚝에 걸어 둔 산타 양말, 문 양쪽 랜턴의 빨간 리본, 현관문 리스.
 * 좌표는 집 모델(보라 지붕 단층 집, House.glb — 폭 3.5, 바닥 중심이 원점) 기준이라 집 오브젝트의 자식으로 붙인다.
 * 전구는 색마다 재질을 하나씩 두고, 밤이 되면 밝아지며 번갈아 반짝인다.
 */

type Mat = (color: string) => THREE.Material;
export type HouseXmas = {
  group: THREE.Group;
  /** 매 프레임 — time(초), night(0 낮 ~ 1 밤) */
  update: (time: number, night: number) => void;
};

const BULB_COLORS = ["#ff5a4f", "#ffd54a", "#5fd17a", "#5aa8ff"];

// 집 모델에서 잰 자리 (현관이 +z 쪽)
const GABLE = { z: 1.8, eaveX: 1.3, eaveY: 1.97, peakY: 3.3 }; // 앞 박공 지붕 끝
const RIDGE = { x: 1.72, y: 3.4, z: 0 }; // 본채 용마루 (x축 방향)
const RAKE = { x: 1.8, topY: 3.33, eaveY: 1.95, eaveZ: 1.3 }; // 양옆 박공의 앞쪽 경사
const EAVE = { x0: 1.32, x1: 1.76, y: 1.9, z: 1.38 }; // 앞 박공 옆으로 보이는 본채 처마
const CORNER = { x: 1.66, y0: 0.3, y1: 1.8, z: 1.26 }; // 앞벽 양쪽 모서리
const ARCH = { r: 0.7, cy: 1.24, y0: 0.32, z: 1.8 }; // 아치형 현관 테두리 (반원 중심 높이 cy)
const DOOR = { x: 0, y: 0.86, z: 1.64 }; // 리스 — 문 창문 아래
const LANTERNS = { x: 1.14, y: 1.62, z: 1.74 }; // 문 양쪽 랜턴 위
const CHIMNEY = { x: 1.07, y: 3.74, z: 0.47 }; // 굴뚝 앞면 꼭대기 — 양말 고리 자리

export function buildHouseXmas(mat: Mat): HouseXmas {
  const g = new THREE.Group();
  g.name = "house-xmas";

  const bulbMats = BULB_COLORS.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.4 }),
  );
  const bulbGeo = new THREE.SphereGeometry(0.034, 6, 4);
  let k = 0;
  const bulb = (x: number, y: number, z: number) => {
    const m = new THREE.Mesh(bulbGeo, bulbMats[k++ % bulbMats.length]);
    m.position.set(x, y, z);
    g.add(m);
  };
  // a→b 사이에 간격 step으로 전구를 늘어놓는다 (sag만큼 사이사이 살짝 처지게)
  const string = (a: THREE.Vector3, b: THREE.Vector3, step: number, sag = 0, every = 1) => {
    const n = Math.max(1, Math.round(a.distanceTo(b) / step));
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const p = a.clone().lerp(b, u);
      p.y -= sag * Math.abs(Math.sin(u * n * Math.PI / every));
      bulb(p.x, p.y, p.z);
    }
  };

  // 앞 박공 지붕선과 그 용마루
  const peak = new THREE.Vector3(0, GABLE.peakY, GABLE.z);
  string(new THREE.Vector3(-GABLE.eaveX, GABLE.eaveY, GABLE.z), peak, 0.13);
  string(peak, new THREE.Vector3(GABLE.eaveX, GABLE.eaveY, GABLE.z), 0.13);
  string(new THREE.Vector3(0, GABLE.peakY + 0.08, GABLE.z - 0.15), new THREE.Vector3(0, RIDGE.y, RIDGE.z + 0.15), 0.13);

  // 본채 지붕 라인 — 용마루, 양옆 박공의 앞쪽 경사, 앞 박공 옆으로 보이는 처마
  string(new THREE.Vector3(-RIDGE.x, RIDGE.y, RIDGE.z), new THREE.Vector3(RIDGE.x, RIDGE.y, RIDGE.z), 0.13);
  for (const sx of [-1, 1]) {
    string(new THREE.Vector3(sx * RAKE.x, RAKE.topY, RIDGE.z), new THREE.Vector3(sx * RAKE.x, RAKE.eaveY, RAKE.eaveZ), 0.13);
    string(new THREE.Vector3(sx * EAVE.x1, EAVE.y, EAVE.z), new THREE.Vector3(sx * EAVE.x0, EAVE.y, EAVE.z), 0.11);
    // 앞벽 모서리를 따라 내려오는 전구
    string(new THREE.Vector3(sx * CORNER.x, CORNER.y1, CORNER.z), new THREE.Vector3(sx * CORNER.x, CORNER.y0, CORNER.z), 0.11);
  }

  // 아치형 현관 테두리 — 양쪽 기둥을 올라가 반원을 그린다
  for (const sx of [-1, 1]) {
    string(new THREE.Vector3(sx * ARCH.r, ARCH.y0, ARCH.z), new THREE.Vector3(sx * ARCH.r, ARCH.cy, ARCH.z), 0.11);
  }
  const arcN = Math.round((Math.PI * ARCH.r) / 0.11);
  for (let i = 1; i < arcN; i++) {
    const a = Math.PI * (i / arcN);
    bulb(Math.cos(a) * ARCH.r, ARCH.cy + Math.sin(a) * ARCH.r, ARCH.z);
  }

  // 문 양쪽 랜턴에 빨간 리본
  const red = mat("#d33a35");
  const bowGeo = new THREE.IcosahedronGeometry(0.05, 0);
  for (const sx of [-1, 1]) {
    for (const s of [-1, 1]) {
      const loop = new THREE.Mesh(bowGeo, red);
      loop.position.set(sx * LANTERNS.x + s * 0.05, LANTERNS.y, LANTERNS.z);
      loop.scale.set(1, 0.7, 0.5);
      g.add(loop);
    }
  }

  // 현관문 리스
  const wreath = buildWreath(mat);
  wreath.position.set(DOOR.x, DOOR.y, DOOR.z);
  wreath.scale.setScalar(1.3);
  g.add(wreath);

  // 산타 양말 — 굴뚝 앞면에 걸어 둔다 (발끝은 오른쪽)
  const stocking = buildStocking(mat);
  stocking.position.set(CHIMNEY.x, CHIMNEY.y, CHIMNEY.z);
  stocking.rotation.z = 0.08;
  stocking.scale.setScalar(1.2);
  g.add(stocking);

  return {
    group: g,
    update(time, night) {
      // 낮에는 은은하게, 밤에는 밝게 — 색마다 박자를 달리해 번갈아 반짝인다
      bulbMats.forEach((m, i) => {
        const tw = 0.5 + 0.5 * Math.sin(time * 2.4 + i * 1.7);
        m.emissiveIntensity = 0.35 + night * (0.5 + 0.9 * tw);
      });
    },
  };
}

/** 리스 — 초록 고리에 빨간 열매, 꼭대기에 호랑가시 잎 두 장과 열매 송이, 그 바로 아래에 버건디 리본(고리·매듭·끈). 고리 중심이 원점이고 앞(+z)을 본다. 반지름 약 0.11 */
export function buildWreath(mat: Mat) {
  const green = mat("#2f6b3a");
  const red = mat("#d33a35");
  const wreath = new THREE.Group();
  wreath.add(new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.042, 6, 14), green));
  // 고리의 열매 — 꼭대기(호랑가시·리본)만 비우고 양옆과 아래에 둔다
  const berryGeo = new THREE.IcosahedronGeometry(0.022, 0);
  for (const a of [0.45, -0.05, -0.6, -1.2]) {
    for (const side of [1, -1]) {
      const berry = new THREE.Mesh(berryGeo, red);
      berry.position.set(side * Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.035);
      wreath.add(berry);
    }
  }
  // 꼭대기 리본 (버건디) — 호랑가시 잎 바로 아래, 납작한 고리 두 개와 매듭, 고리 위로 늘어진 끈 두 가닥
  const ribbon = mat("#7b1e2e");
  const bow = new THREE.Group();
  bow.position.set(0, 0.1, 0.065);
  const loopGeo = new THREE.TorusGeometry(0.03, 0.011, 4, 10);
  const tailGeo = new THREE.BoxGeometry(0.018, 0.065, 0.008);
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(loopGeo, ribbon);
    loop.position.set(s * 0.038, 0.004, 0);
    loop.scale.set(1.35, 0.8, 0.6);
    loop.rotation.z = s * 0.25;
    const tail = new THREE.Mesh(tailGeo, ribbon);
    tail.position.set(s * 0.02, -0.042, 0);
    tail.rotation.z = s * 0.35;
    bow.add(loop, tail);
  }
  bow.add(new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.022), ribbon));
  wreath.add(bow);
  // 꼭대기 호랑가시 — 리본 뒤로 뾰족한 잎 두 장을 V자로 펼치고, 매듭 위에 열매 세 알
  const leafGeo = hollyLeafGeo();
  const leafMat = mat("#3f8f45");
  for (const a of [Math.PI - 0.42, 0.42]) {
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(0, 0.115, 0.05);
    leaf.rotation.z = a;
    wreath.add(leaf);
  }
  for (const [x, y] of [[-0.017, 0.132], [0.017, 0.132], [0, 0.153]]) {
    const berry = new THREE.Mesh(berryGeo, red);
    berry.position.set(x, y, 0.06);
    wreath.add(berry);
  }
  return wreath;
}

/** 호랑가시 잎 — 가장자리가 뾰족뾰족한 길쭉한 잎. 밑동이 원점이고 +x 쪽으로 뻗는다 (길이 0.13) */
function hollyLeafGeo() {
  const top: [number, number][] = [
    [0.02, 0.022], [0.034, 0.042], [0.05, 0.026], [0.068, 0.044], [0.084, 0.027], [0.1, 0.036], [0.13, 0],
  ];
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  for (const [x, y] of top) s.lineTo(x, y);
  for (const [x, y] of [...top].reverse().slice(1)) s.lineTo(x, -y);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
  g.translate(0, 0, -0.006);
  return g;
}

/** 산타 양말 — 빨간 양말에 흰 털 단, 호랑가시 잎과 열매, 거는 고리. 고리 아래(단 윗면)가 원점 */
function buildStocking(mat: Mat) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-0.11, 0);
  s.lineTo(-0.11, -0.36);
  s.quadraticCurveTo(-0.11, -0.48, 0.0, -0.48);
  s.lineTo(0.17, -0.48);
  s.quadraticCurveTo(0.27, -0.48, 0.27, -0.395);
  s.quadraticCurveTo(0.27, -0.31, 0.17, -0.31);
  s.lineTo(0.11, -0.31);
  s.lineTo(0.11, 0);
  s.closePath();
  const body = new THREE.ExtrudeGeometry(s, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
    curveSegments: 6,
  });
  body.translate(0, 0, -0.035);
  g.add(new THREE.Mesh(body, mat("#cf2f2b")));
  // 흰 털 단 (위쪽)과 발끝
  const white = mat("#f7f3ea");
  const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.11, 0.13), white);
  cuff.position.set(0, -0.03, 0);
  g.add(cuff);
  const toe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), white);
  toe.position.set(0.22, -0.4, 0);
  toe.scale.set(1, 1, 0.75);
  g.add(toe);
  // 털 단 위의 호랑가시 잎 두 장과 빨간 열매
  const leaf = mat("#2f6b3a");
  for (const sx of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04, 0), leaf);
    l.position.set(-0.05 + sx * 0.035, -0.03, 0.075);
    l.scale.set(1.3, 0.6, 0.4);
    l.rotation.z = sx * 0.4;
    g.add(l);
  }
  const berry = new THREE.Mesh(new THREE.IcosahedronGeometry(0.022, 0), mat("#d33a35"));
  berry.position.set(-0.05, -0.03, 0.09);
  g.add(berry);
  // 거는 고리
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 4, 10), white);
  loop.position.set(-0.08, 0.04, 0);
  g.add(loop);
  return g;
}
