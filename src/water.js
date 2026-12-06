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
  vec3 deep = vec3(0.008, 0.045, 0.09);
  vec3 shallow = vec3(0.035, 0.22, 0.32);
  vec3 col = mix(deep, shallow, 0.45 + fres * 0.4);
  col += (uSunColor * ndl + uAmbColor * 0.5) * 0.18;
  col += vec3(0.5, 0.7, 0.9) * fres * 0.12;
  float fog = smoothstep(uFogNear, uFogFar, distance(vWorld, cameraPosition));
  col = mix(col, uFogColor, fog);
  col = aces(col);
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 0.72);
}`;

export function createWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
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
