import * as THREE from "three";
import type { AudioFrame } from "./analysis";
import { SmoothPalette, type Visualizer, type VizEnv } from "./types";

const COUNT = 26000;
const STARS = 2500;

const vert = /* glsl */ `
uniform float uTime;
uniform float uSwirl;
uniform float uBass;
uniform float uMid;
uniform float uTreble;
uniform float uBeat;
uniform float uExplode;
uniform float uPixelRatio;
attribute vec4 aSeed;   // x radius, y angle, z height, w random
varying float vMix;
varying float vAlpha;

void main() {
  float r = aSeed.x;
  float w = aSeed.w;
  // spiral arms: inner particles orbit faster
  float ang = aSeed.y + uSwirl * (1.6 - r / 34.0) + r * 0.11;
  float burst = 1.0 + uBass * 0.45 + uExplode * (0.4 + w * 1.4);
  vec3 p = vec3(cos(ang) * r, aSeed.z * (1.0 + uBass * 2.5 + uExplode * 3.0), sin(ang) * r) * burst;
  // curl-ish turbulence that gets wilder with treble
  float t = uTime * 0.6;
  p += vec3(
    sin(t + w * 31.0 + p.y * 0.15),
    cos(t * 0.8 + w * 17.0 + p.x * 0.12),
    sin(t * 0.7 + w * 11.0 + p.z * 0.13)
  ) * (0.6 + uTreble * 4.0 + uMid * 1.5);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = (1.2 + w * 2.6) * (1.0 + uBeat * 1.2 + uBass * 0.6);
  gl_PointSize = size * uPixelRatio * (120.0 / -mv.z);
  vMix = clamp(r / 34.0 + (w - 0.5) * 0.35, 0.0, 1.0);
  vAlpha = 0.35 + w * 0.65;
}
`;

const frag = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uBeat;
varying float vMix;
varying float vAlpha;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float soft = smoothstep(0.5, 0.0, d);
  float core = smoothstep(0.18, 0.0, d);
  vec3 col = mix(uColorA, uColorB, vMix);
  col = mix(col, vec3(1.0), core * (0.35 + uBeat * 0.4));
  gl_FragColor = vec4(col * soft, soft * vAlpha);
}
`;

/** Mode 2 — a 3D particle galaxy that swirls with the mids and explodes on the bass. */
export class NebulaViz implements Visualizer {
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  private group = new THREE.Group();
  private mat!: THREE.ShaderMaterial;
  private starMat!: THREE.PointsMaterial;
  private stars!: THREE.Points;
  private pal = new SmoothPalette();
  private swirl = 0;
  private explode = 0;
  private shake = new THREE.Vector3();
  private disposed = false;

  mount(host: HTMLElement) {
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = "viz-canvas";
    host.appendChild(renderer.domElement);
    this.renderer = renderer;

    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(COUNT * 3);
    const seed = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++) {
      const arm = i % 4;
      const r = Math.pow(Math.random(), 0.65) * 34 + 1.5;
      const spread = (Math.random() - 0.5) * (0.9 + r * 0.02);
      seed[i * 4] = r;
      seed[i * 4 + 1] = (arm / 4) * Math.PI * 2 + spread;
      seed[i * 4 + 2] = (Math.random() - 0.5) * (5 - r * 0.08) * Math.random();
      seed[i * 4 + 3] = Math.random();
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);

    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSwirl: { value: 0 },
        uBass: { value: 0 },
        uMid: { value: 0 },
        uTreble: { value: 0 },
        uBeat: { value: 0 },
        uExplode: { value: 0 },
        uPixelRatio: { value: 1 },
        uColorA: { value: new THREE.Color() },
        uColorB: { value: new THREE.Color() },
      },
    });
    const points = new THREE.Points(geo, this.mat);
    this.group.add(points);
    this.group.rotation.x = 0.55;
    this.scene.add(this.group);

    // distant star shell
    const sg = new THREE.BufferGeometry();
    const sp = new Float32Array(STARS * 3);
    for (let i = 0; i < STARS; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(120 + Math.random() * 200);
      sp.set([v.x, v.y, v.z], i * 3);
    }
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
    this.stars = new THREE.Points(sg, this.starMat);
    this.scene.add(this.stars);

    this.camera.position.set(0, 0, 92);
  }

  resize(env: VizEnv) {
    const pr = Math.min(env.dpr, 1.5);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(env.width, env.height, false);
    this.camera.aspect = env.width / env.height;
    this.camera.updateProjectionMatrix();
    this.mat.uniforms.uPixelRatio.value = pr * (env.height / 900);
  }

  render(f: AudioFrame, env: VizEnv) {
    if (this.disposed) return;
    const u = this.mat.uniforms;
    const pal = this.pal;
    pal.update(f.dt);

    // integrate motion so speed changes never cause jumps
    this.swirl += f.dt * (0.12 + f.mid * 0.9 + f.beat * 0.8);
    if (f.beatHit) this.explode = Math.min(1.6, this.explode + 0.85);
    this.explode *= Math.pow(0.06, f.dt);

    u.uTime.value = f.time;
    u.uSwirl.value = this.swirl;
    u.uBass.value = f.bass;
    u.uMid.value = f.mid;
    u.uTreble.value = f.treble;
    u.uBeat.value = f.beat;
    u.uExplode.value = this.explode;
    (u.uColorA.value as THREE.Color).setRGB(pal.primary[0] / 255, pal.primary[1] / 255, pal.primary[2] / 255, THREE.SRGBColorSpace);
    (u.uColorB.value as THREE.Color).setRGB(pal.secondary[0] / 255, pal.secondary[1] / 255, pal.secondary[2] / 255, THREE.SRGBColorSpace);

    this.group.rotation.y += f.dt * (0.05 + f.energy * 0.2);
    this.group.rotation.z = Math.sin(f.time * 0.13) * 0.12;
    this.stars.rotation.y -= f.dt * 0.01;
    this.starMat.opacity = 0.35 + f.treble * 0.8;

    // camera: zoom pulse + shake on the beat
    const shakeAmt = f.beat * 1.4;
    this.shake.set((Math.random() - 0.5) * shakeAmt, (Math.random() - 0.5) * shakeAmt, 0);
    const z = 92 - f.bass * 12 - f.beat * 7 + Math.sin(f.time * 0.2) * 5;
    this.camera.position.set(Math.sin(f.time * 0.07) * 6 + this.shake.x, Math.cos(f.time * 0.09) * 4 + this.shake.y, z);
    this.camera.lookAt(0, 0, 0);

    // shift the projection so the galaxy core sits right behind the album cover
    const W = env.width, H = env.height;
    const ax = Math.max(1, Math.min(W - 1, env.anchor.x));
    const FW = 2 * Math.max(ax, W - ax);
    this.camera.aspect = FW / H;
    this.camera.setViewOffset(FW, H, FW / 2 - ax, 0, W, H);

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.scene.traverse((o) => {
      if (o instanceof THREE.Points) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
