// Transparent water surface: a light wave in the vertex shader, a fresh
// view-angle tint, sun glint and fog in the fragment shader.
import * as THREE from '../public/vendor/three.module.js';

const VERT = /* glsl */`
uniform float uTime;
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float wave = sin(wp.x * 0.55 + uTime * 1.1) * 0.035 + sin(wp.z * 0.72 - uTime * 0.9) * 0.028;
  wp.y += wave;
  vWorld = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */`
uniform vec3 uSunDir, uSunColor, uAmbColor, uFogColor;
uniform vec3 uTint;
uniform int uLightCount;
uniform vec3 uLightPos[4];
uniform vec3 uLightColor[4];
uniform float uLightRange[4];
uniform float uLightStrength[4];
uniform float uFogNear, uFogFar, uTime;
varying vec3 vWorld;
varying vec3 vNormal;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorld);
  float w1 = sin(vWorld.x * 0.55 + uTime * 1.1);
  float w2 = sin(vWorld.z * 0.72 - uTime * 0.9);
  vec3 n = normalize(vNormal + vec3(w1 * 0.06, 0.0, w2 * 0.06));
  float fres = pow(1.0 - clamp(dot(n, viewDir), 0.0), 3.0);
  float ndl = max(dot(n, uSunDir), 0.0);

  // Layered moving ripples give the surface a fine, photographic texture
  // without needing a separate image sampler.
  float r1 = sin(vWorld.x * 2.4 + uTime * 1.7 + sin(vWorld.z * 1.5)) * 0.5 + 0.5;
  float r2 = sin(vWorld.z * 3.2 - uTime * 1.4 + sin(vWorld.x * 1.9)) * 0.5 + 0.5;
  float detail = r1 * r2;

  vec3 deep = uTint * 0.10;
  vec3 shallow = uTint * 0.92;
  vec3 col = mix(deep, shallow, 0.38 + fres * 0.45 + detail * 0.08);
  col += (uSunColor * ndl + uAmbColor * 0.5) * 0.18;
  col += vec3(0.5, 0.75, 1.0) * fres * 0.12;
  col += uTint * (detail - 0.5) * 0.08;
  float caustic = pow(max(0.0, r1 * r2), 8.0);
  col += vec3(0.7, 0.95, 1.0) * caustic * 0.10;
  col += vec3(0.65, 0.85, 1.0) * pow(max(dot(n, uSunDir), 0.0), 80.0) * 0.30;

  for (int i = 0; i < 4; i++) {
    if (i >= uLightCount) break;
    vec3 toLight = uLightPos[i] - vWorld;
    float d = length(toLight);
    float norm = d / max(uLightRange[i], 0.001);
    float atten = 1.0 / (1.0 + d * d * 0.18);
    atten *= pow(clamp(1.0 - norm, 0.0, 1.0), 2.0);
    float ndl2 = max(dot(n, toLight / max(d, 0.0001)), 0.0);
    col += uLightColor[i] * atten * (0.30 + 0.70 * ndl2) * uLightStrength[i] * 0.72;
  }

  float fog = smoothstep(uFogNear, uFogFar, distance(vWorld, cameraPosition));
  col = mix(col, uFogColor, fog);
  col = aces(col);
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 0.74);
}`;

export function createWaterMaterial(tint = [0.08, 0.38, 0.58]) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTint: { value: new THREE.Color(tint[0], tint[1], tint[2]) },
      uLightCount: { value: 0 },
      uLightPos: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
      uLightColor: { value: Array.from({ length: 4 }, () => new THREE.Color()) },
      uLightRange: { value: new Float32Array(4) },
      uLightStrength: { value: new Float32Array(4) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 1, 1) },
      uAmbColor: { value: new THREE.Color(0.3, 0.4, 0.5) },
      uFogColor: { value: new THREE.Color(0.6, 0.7, 0.8) },
      uFogNear: { value: 34 },
      uFogFar: { value: 96 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    fog: false,
  });
}
