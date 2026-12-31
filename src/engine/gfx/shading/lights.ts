import { ShaderChunk } from "three";

/**
 * The lights of three.js without the work that no picture of ours shows. The spare light for explosions is dark most of
 * the time, and then no pixel asks for it. The correction for light that bounces inside of rough paint is less than a
 * hundredth here, and it would read a texture for every pixel.
 */
const swap = (text: string, from: RegExp, to: string): string => {
  if (!from.test(text)) throw new Error(`three.js has changed its lights: ${from}`);
  return text.replace(from, to);
};
let chunk = swap(ShaderChunk.lights_fragment_begin, /material\.dfg = texture2D\([^;]+;/, "material.dfg = vec2(1., 0.);");
chunk = swap(chunk, /getPointLightInfo\( pointLight, geometryPosition, directLight \);/, "if (pointLight.color.r + pointLight.color.g + pointLight.color.b > 0.) {\n$&");
export const LIGHTS = swap(chunk, /(PointLight pointLight;[\s\S]+?RE_Direct\([^;]+;)/, "$1\n}");
