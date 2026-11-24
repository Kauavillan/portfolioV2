import { NOISE_GLSL } from "./noise";

export const PLASMA_VERTEX = /* glsl */ `
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vPos = position;
  vNormal = normalMatrix * normal;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vViewDir = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

// A churning star surface, three layers deep:
//   1. big convective cells: domain-warped fbm → the rust / ember mottling;
//   2. a bright network of thin veins along the cell borders (ridged noise);
//   3. fine granulation riding on top.
// Latitude shear bends the cells into slow bands, and a wide fresnel term burns
// the limb to near white, so the disc reads as a hot sphere and not a flat
// sticker. `uHeat` (0..1) brightens it while the section is in focus.
export const PLASMA_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uHeat;
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vViewDir;
${NOISE_GLSL}

// The ramp is kept low on purpose: ACES bleaches anything near 1.0 towards
// cream, and the disc must stay a saturated orange with only the limb burning.
vec3 starRamp(float h) {
  vec3 rust = vec3(0.30, 0.048, 0.006);
  vec3 ember = vec3(0.64, 0.150, 0.016);
  vec3 amber = vec3(0.90, 0.360, 0.060);
  vec3 pale = vec3(1.00, 0.640, 0.240);
  vec3 c = mix(rust, ember, smoothstep(0.06, 0.40, h));
  c = mix(c, amber, smoothstep(0.38, 0.72, h));
  return mix(c, pale, smoothstep(0.78, 1.00, h));
}

void main() {
  vec3 dir = normalize(vPos);
  float flow = uTime * 0.045;

  // 1. Cells: a warp field bends the sampling point, so the blobs smear and fold.
  vec3 p = dir * 2.1;
  vec3 warp = vec3(
    fbm(p + vec3(0.0, flow, 0.0)),
    fbm(p + vec3(4.1, -flow * 0.8, 1.7)),
    fbm(p + vec3(8.3, 2.2, flow * 0.6))
  );
  float shear = fbm(vec3(dir.y * 3.4 + warp.x * 1.6, flow * 0.7, 3.0));
  float cells = fbm(p * 1.15 + warp * 1.5 + vec3(0.0, flow * 1.3, 0.0));

  // 2. Veins: 1 - |2n - 1| peaks along the zero crossings of the noise, which
  //    makes thin bright lanes between the cells.
  float ridge = 1.0 - abs(2.0 * fbm(p * 2.3 + warp * 2.0 + vec3(1.3, flow * 2.0, 0.0)) - 1.0);
  float veins = pow(ridge, 7.0);

  // 3. Granulation: small, fast, low contrast.
  float grain = fbm(dir * 11.0 + vec3(0.0, flow * 3.0, 0.0) + warp * 1.2);

  float h = cells * 0.68 + shear * 0.22 + grain * 0.14 + veins * 0.10;
  h = clamp((h - 0.30) * 1.75, 0.0, 1.0);
  vec3 col = starRamp(h);

  // Limb: a wide fresnel pushes only the edge through amber to near-white.
  float facing = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
  float rim = 1.0 - facing;
  col = mix(col, vec3(1.0, 0.70, 0.34), smoothstep(0.45, 1.0, rim) * 0.5);
  col += vec3(1.0, 0.80, 0.50) * pow(rim, 3.0) * 1.1;

  col *= 0.88 + uHeat * 0.22;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
