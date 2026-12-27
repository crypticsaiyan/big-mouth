import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";

interface Sign {
  text: string;
  color: string;
  ground: string;
  /** Upright signs stack their letters. */
  upright?: boolean;
}

const SIGNS: Sign[] = [
  { text: "SAY IT", color: "#fff3d6", ground: "#e0342f", upright: true },
  { text: "LOUD", color: "#12f0ff", ground: "#171033", upright: true },
  { text: "ECHO", color: "#ff5fa8", ground: "#1c1036", upright: true },
  { text: "WORDS", color: "#201436", ground: "#ffd23f", upright: true },
  { text: "RAMEN", color: "#fff3d6", ground: "#ff6a2b", upright: true },
  { text: "ONE WORD HOTEL", color: "#fff3d6", ground: "#4b2bb0" },
  { text: "KARAOKE", color: "#ffe14a", ground: "#c51f5d" },
  { text: "BIG MOUTH", color: "#ffffff", ground: "#e0342f" },
];

function board(s: Sign): { map: CanvasTexture; aspect: number } {
  const canvas = document.createElement("canvas");
  const long = 768, short = 192;
  canvas.width = s.upright ? short : long;
  canvas.height = s.upright ? long : short;
  const g = canvas.getContext("2d")!;
  g.fillStyle = s.ground;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.strokeStyle = s.color;
  g.lineWidth = 9;
  g.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
  g.fillStyle = s.color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (s.upright) {
    const step = (long - 60) / s.text.length;
    g.font = `${Math.min(132, step * 0.95)}px 'Dela Gothic One'`;
    [...s.text].forEach((c, i) => g.fillText(c, short / 2, 36 + step * (i + 0.5)));
  } else {
    let size = 130;
    do g.font = `${(size -= 4)}px 'Dela Gothic One'`;
    while (g.measureText(s.text).width > long - 90);
    g.fillText(s.text, long / 2, short / 2 + 6);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return { map, aspect: canvas.width / canvas.height };
}

/** Neon boards on the houses. Lettered here, so the city can talk about itself. */
export function signs(spots: { which: number; x: number; y: number; z: number; turn: number; size: number }[]): Group {
  const group = new Group();
  const made = new Map<number, { material: MeshBasicMaterial; aspect: number }>();
  for (const s of spots) {
    let m = made.get(s.which);
    if (!m) {
      const { map, aspect } = board(SIGNS[s.which]!);
      made.set(s.which, (m = { material: new MeshBasicMaterial({ map, side: DoubleSide, fog: false }), aspect }));
      m.material.color.setScalar(1.25);
    }
    const mesh = new Mesh(new PlaneGeometry(1, 1), m.material);
    const [w, h] = m.aspect < 1 ? [s.size * m.aspect, s.size] : [s.size, s.size / m.aspect];
    mesh.scale.set(w, h, 1);
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.y = s.turn;
    group.add(mesh);
  }
  return group;
}
