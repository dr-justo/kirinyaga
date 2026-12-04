import * as THREE from "three";

import { TERRAIN } from "../lib/data.ts";
import { PALETTE } from "../lib/palette.ts";
import { EXAGGERATION } from "../lib/view.ts";
import { ZONES } from "../lib/zones.ts";
import type { Surface } from "./surface.ts";

/** A hex colour as the shader wants it. The shader works in the page's own colour space. */
const rgb = (hex: string) => {
  const value = Number.parseInt(hex.slice(1), 16);
  return new THREE.Vector3((value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
};

const vertexShader = /* glsl */ `
  uniform sampler2D uHeight;
  uniform float uTexSize;
  uniform float uRange;
  uniform float uYScale;
  uniform float uRelief;
  varying vec2 vGeo;
  varying vec3 vWorld;

  void main() {
    vGeo = uv;
    vec2 texel = (uv * (uTexSize - 1.0) + 0.5) / uTexSize;
    float above = texture2D(uHeight, texel).r * uRange;
    vWorld = vec3(position.x, above * uYScale * uRelief, position.z);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uHeight;
  uniform float uTexSize;
  uniform float uMin;
  uniform float uRange;
  uniform float uCell;
  uniform float uExaggeration;
  uniform float uRelief;
  uniform vec4 uEdges;
  uniform vec3 uPaper;
  uniform vec3 uInk;
  uniform vec3 uRock;
  uniform vec3 uLowland;
  uniform vec3 uForest;
  uniform vec3 uHeath;
  uniform vec3 uMoorland;
  uniform vec3 uAlpine;
  uniform vec3 uNival;
  varying vec2 vGeo;
  varying vec3 vWorld;

  // Bicubic B-spline sampling in four bilinear taps: contour lines drawn from a
  // bilinear height field kink at every texel, these do not.
  vec4 cubic(float v) {
    vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
    vec4 s = n * n * n;
    float x = s.x;
    float y = s.y - 4.0 * s.x;
    float z = s.z - 4.0 * s.y + 6.0 * s.x;
    return vec4(x, y, z, 6.0 - x - y - z) / 6.0;
  }

  float smoothHeight(vec2 uv) {
    vec2 p = uv * uTexSize - 0.5;
    vec2 f = fract(p);
    p -= f;
    vec4 xc = cubic(f.x);
    vec4 yc = cubic(f.y);
    vec4 c = p.xxyy + vec2(-0.5, 1.5).xyxy;
    vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
    vec4 o = (c + vec4(xc.yw, yc.yw) / s) / uTexSize;
    float sx = s.x / (s.x + s.y);
    float sy = s.z / (s.z + s.w);
    return mix(
      mix(texture2D(uHeight, o.yw).r, texture2D(uHeight, o.xw).r, sx),
      mix(texture2D(uHeight, o.yz).r, texture2D(uHeight, o.xz).r, sx),
      sy
    );
  }

  // 1 on a contour line, 0 off it, about width pixels wide however steep the ground.
  float contour(float metres, float interval, float width) {
    float v = metres / interval;
    float distance = abs(fract(v - 0.5) - 0.5) / fwidth(v);
    return 1.0 - smoothstep(width - 0.5, width + 0.5, distance);
  }

  void main() {
    // The map is cut to a disc that fades out into the page.
    float alpha = 1.0 - smoothstep(0.86, 0.985, distance(vGeo, vec2(0.5)) * 2.0);
    if (alpha < 0.004) discard;

    vec2 texel = (vGeo * (uTexSize - 1.0) + 0.5) / uTexSize;
    float metres = uMin + smoothHeight(texel) * uRange;

    float e = 1.0 / uTexSize;
    float east = (texture2D(uHeight, texel + vec2(e, 0.0)).r - texture2D(uHeight, texel - vec2(e, 0.0)).r) * uRange;
    float south = (texture2D(uHeight, texel + vec2(0.0, e)).r - texture2D(uHeight, texel - vec2(0.0, e)).r) * uRange;
    float stretch = uExaggeration * uRelief;
    vec3 normal = normalize(vec3(-east * stretch, 2.0 * uCell, -south * stretch));

    // Hypsometric tint: one colour for each vegetation belt.
    vec3 colour = mix(uLowland, uForest, smoothstep(1800.0, 2700.0, metres));
    colour = mix(colour, uHeath, smoothstep(uEdges.x - 70.0, uEdges.x + 70.0, metres));
    colour = mix(colour, uMoorland, smoothstep(uEdges.y - 70.0, uEdges.y + 70.0, metres));
    colour = mix(colour, uAlpine, smoothstep(uEdges.z - 70.0, uEdges.z + 70.0, metres));
    colour = mix(colour, uNival, smoothstep(uEdges.w - 110.0, uEdges.w + 110.0, metres));
    // The still map has only the first tint below the tree line; match it until the relief rises.
    colour = mix(mix(uForest, colour, step(uEdges.x - 70.0, metres)), colour, uRelief);

    // Light from the north-west, as on a printed map. Level ground keeps its tint.
    vec3 light = normalize(vec3(-0.55, 0.62, -0.55));
    float shade = dot(normal, light) - light.y;
    colour *= clamp(1.0 + shade * 0.95, 0.5, 1.22);
    colour = mix(colour, uRock, smoothstep(0.3, 0.62, 1.0 - normal.y) * 0.5);

    // Contours every 50 m, heavier every 250 m. The fine ones fade where they
    // would crowd together, and wait for the relief so the still map can match.
    float fine = contour(metres, 50.0, 0.55) * (1.0 - smoothstep(0.16, 0.42, fwidth(metres / 50.0)));
    float bold = contour(metres, 250.0, 0.95) * (1.0 - smoothstep(0.4, 0.9, fwidth(metres / 250.0)));
    colour = mix(colour, uInk, fine * 0.2 * uRelief);
    colour = mix(colour, uInk, bold * mix(0.3, 0.46, uRelief));

    // Distance pales towards the paper.
    float haze = smoothstep(10.0, 62.0, distance(cameraPosition, vWorld)) * 0.4 * uRelief;
    gl_FragColor = vec4(mix(colour, uPaper, haze), alpha);
  }
`;

export interface Terrain {
  mesh: THREE.Mesh;
  /** 0 lays the map flat, 1 raises it to full relief. */
  setRelief(relief: number): void;
  dispose(): void;
}

export function createTerrain(heights: Uint16Array, surface: Surface): Terrain {
  const { size: texSize, min, max } = TERRAIN;
  const range = max - min;

  // Heights as a half-float texture, 0 at the lowest point and 1 at the highest.
  const texels = new Uint16Array(heights.length);
  for (let i = 0; i < heights.length; i++) {
    texels[i] = THREE.DataUtils.toHalfFloat((heights[i] - min) / range);
  }
  const texture = new THREE.DataTexture(texels, texSize, texSize, THREE.RedFormat, THREE.HalfFloatType);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const n = surface.resolution;
  const positions = new Float32Array(n * n * 3);
  const uvs = new Float32Array(n * n * 2);
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const i = row * n + col;
      const u = col / (n - 1);
      const v = row / (n - 1);
      positions[i * 3] = (u - 0.5) * surface.size;
      positions[i * 3 + 2] = (v - 0.5) * surface.size;
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = v;
    }
  }
  const indices = new Uint32Array((n - 1) * (n - 1) * 6);
  let k = 0;
  for (let row = 0; row < n - 1; row++) {
    for (let col = 0; col < n - 1; col++) {
      const a = row * n + col;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      indices.set([a, c, b, b, c, d], k);
      k += 6;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    uniforms: {
      uHeight: { value: texture },
      uTexSize: { value: texSize },
      uMin: { value: min },
      uRange: { value: range },
      uYScale: { value: EXAGGERATION / 1000 },
      uCell: { value: (surface.size * 1000) / (texSize - 1) },
      uExaggeration: { value: EXAGGERATION },
      uRelief: { value: 0 },
      uEdges: { value: new THREE.Vector4(...ZONES.slice(1).map((zone) => zone.from)) },
      uPaper: { value: rgb(PALETTE.paper) },
      uInk: { value: rgb(PALETTE.ink) },
      uRock: { value: rgb(PALETTE.rock) },
      uLowland: { value: rgb(PALETTE.lowland) },
      uForest: { value: rgb(PALETTE.zones.forest) },
      uHeath: { value: rgb(PALETTE.zones.heath) },
      uMoorland: { value: rgb(PALETTE.zones.moorland) },
      uAlpine: { value: rgb(PALETTE.zones.alpine) },
      uNival: { value: rgb(PALETTE.zones.nival) },
    },
  });

  const mesh = new THREE.Mesh(geometry, material);
  // The vertices are raised in the shader, so the bounds three.js knows are flat.
  mesh.frustumCulled = false;

  return {
    mesh,
    setRelief(relief) {
      material.uniforms.uRelief.value = relief;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
