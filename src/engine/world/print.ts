import { CanvasTexture, SRGBColorSpace, Vector4 } from "three";

export const NOISE = /* glsl */ `
float gh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float gn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y); }
float gf(vec2 p){ return gn(p)*.55+gn(p*2.1+7.)*.28+gn(p*4.3+3.)*.17; }
`;

/** Who stands on the floor: x, z, height, half width. Draws their contact shadow, and rings in the water of an inner world. */
export const standing = { uStand: { value: [new Vector4(0, 0, 0, 1), new Vector4(0, 0, 0, 1)] } };

/** The grin in the middle of the crossing, in road paint. Drawn here so it stays sharp at any size. */
export function grin(size = 1024): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size / 2;
  const g = canvas.getContext("2d")!;
  g.scale(size / 1024, size / 1024);
  const mouth = (grow: number) => {
    g.beginPath();
    g.moveTo(60 - grow, 150 - grow * 0.4);
    g.bezierCurveTo(230, 120 - grow, 400, 60 - grow, 462, 66 - grow);
    g.quadraticCurveTo(496, 72 - grow, 512, 96 - grow);
    g.quadraticCurveTo(528, 72 - grow, 562, 66 - grow);
    g.bezierCurveTo(624, 60 - grow, 794, 120 - grow, 964 + grow, 150 - grow * 0.4);
    g.bezierCurveTo(900, 380 + grow, 700, 470 + grow, 512, 470 + grow);
    g.bezierCurveTo(324, 470 + grow, 124, 380 + grow, 60 - grow, 150 - grow * 0.4);
    g.closePath();
  };
  mouth(0);
  g.fillStyle = "#e8252b";
  g.fill();
  const inside = () => {
    g.beginPath();
    g.moveTo(130, 178);
    g.bezierCurveTo(300, 178, 420, 146, 512, 150);
    g.bezierCurveTo(604, 146, 724, 178, 894, 178);
    g.bezierCurveTo(820, 340, 680, 404, 512, 404);
    g.bezierCurveTo(344, 404, 204, 340, 130, 178);
    g.closePath();
  };
  inside();
  g.fillStyle = "#ffffff";
  g.fill();
  g.save();
  inside();
  g.clip();
  g.strokeStyle = "#171024";
  g.lineWidth = 11;
  for (let i = -5; i <= 5; i++) {
    g.beginPath();
    g.moveTo(512 + i * 74, 120);
    g.quadraticCurveTo(512 + i * 70, 290, 512 + i * 50, 420);
    g.stroke();
  }
  g.lineWidth = 12;
  g.beginPath();
  g.moveTo(130, 232);
  g.quadraticCurveTo(512, 330, 894, 232);
  g.stroke();
  g.restore();
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
