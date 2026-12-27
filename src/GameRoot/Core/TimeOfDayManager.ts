import * as THREE from 'three';
import type { PhaseIndex } from './types';

interface AtmospherePreset {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPosition: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  nightGlow: number;
  exposure: number;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
}

const PRESETS: Record<PhaseIndex, AtmospherePreset> = {
  0: {
    skyTop: new THREE.Color('#39487a'),
    skyHorizon: new THREE.Color('#f7a97c'),
    fogColor: new THREE.Color('#eab08e'),
    fogDensity: 0.0085,
    sunColor: new THREE.Color('#ffb87a'),
    sunIntensity: 2.1,
    sunPosition: new THREE.Vector3(42, 16, -24),
    hemiSky: new THREE.Color('#f9c6a3'),
    hemiGround: new THREE.Color('#5a4236'),
    hemiIntensity: 1.05,
    nightGlow: 0.35,
    exposure: 1.08,
    bloomStrength: 0.48,
    bloomRadius: 0.65,
    bloomThreshold: 0.82,
  },
  1: {
    skyTop: new THREE.Color('#1a6ed8'),
    skyHorizon: new THREE.Color('#bce3fa'),
    fogColor: new THREE.Color('#d2ebfa'),
    fogDensity: 0.0042,
    sunColor: new THREE.Color('#fff5d6'),
    sunIntensity: 2.95,
    sunPosition: new THREE.Vector3(-12, 52, 10),
    hemiSky: new THREE.Color('#cbeaff'),
    hemiGround: new THREE.Color('#8c6a46'),
    hemiIntensity: 1.3,
    nightGlow: 0.0,
    exposure: 1.12,
    bloomStrength: 0.34,
    bloomRadius: 0.55,
    bloomThreshold: 0.88,
  },
  2: {
    skyTop: new THREE.Color('#2c2454'),
    skyHorizon: new THREE.Color('#e0684b'),
    fogColor: new THREE.Color('#8b4e4c'),
    fogDensity: 0.0072,
    sunColor: new THREE.Color('#ff8e47'),
    sunIntensity: 1.65,
    sunPosition: new THREE.Vector3(-44, 11, 22),
    hemiSky: new THREE.Color('#b57d9a'),
    hemiGround: new THREE.Color('#4a2d22'),
    hemiIntensity: 0.85,
    nightGlow: 0.7,
    exposure: 1.02,
    bloomStrength: 0.56,
    bloomRadius: 0.72,
    bloomThreshold: 0.78,
  },
  3: {
    skyTop: new THREE.Color('#070b1f'),
    skyHorizon: new THREE.Color('#1b2147'),
    fogColor: new THREE.Color('#121633'),
    fogDensity: 0.0085,
    sunColor: new THREE.Color('#9ab4ff'),
    sunIntensity: 0.65,
    sunPosition: new THREE.Vector3(24, 38, -28),
    hemiSky: new THREE.Color('#283466'),
    hemiGround: new THREE.Color('#241712'),
    hemiIntensity: 0.55,
    nightGlow: 1.0,
    exposure: 0.96,
    bloomStrength: 0.82,
    bloomRadius: 0.85,
    bloomThreshold: 0.72,
  },
};

export type PhaseChangeListener = (newPhase: PhaseIndex, prevPhase: PhaseIndex) => void;

/**
 * Drives skybox, directional/hemisphere lighting, fog, bloom parameters,
 * and broadcasts phase transition events to subscribed systems & NPC schedules.
 */
export class TimeOfDayManager {
  public readonly skyMesh: THREE.Mesh;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly sunDisc: THREE.Mesh;

  public currentPhase: PhaseIndex = 0;
  public nightGlow = PRESETS[0].nightGlow;
  public exposure = PRESETS[0].exposure;
  public bloomStrength = PRESETS[0].bloomStrength;
  public bloomRadius = PRESETS[0].bloomRadius;
  public bloomThreshold = PRESETS[0].bloomThreshold;

  private readonly scene: THREE.Scene;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly currentPreset: AtmospherePreset;
  private readonly listeners = new Set<PhaseChangeListener>();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const p0 = PRESETS[0];
    this.currentPreset = {
      skyTop: p0.skyTop.clone(),
      skyHorizon: p0.skyHorizon.clone(),
      fogColor: p0.fogColor.clone(),
      fogDensity: p0.fogDensity,
      sunColor: p0.sunColor.clone(),
      sunIntensity: p0.sunIntensity,
      sunPosition: p0.sunPosition.clone(),
      hemiSky: p0.hemiSky.clone(),
      hemiGround: p0.hemiGround.clone(),
      hemiIntensity: p0.hemiIntensity,
      nightGlow: p0.nightGlow,
      exposure: p0.exposure,
      bloomStrength: p0.bloomStrength,
      bloomRadius: p0.bloomRadius,
      bloomThreshold: p0.bloomThreshold,
    };

    scene.fog = new THREE.FogExp2(p0.fogColor.getHex(), p0.fogDensity);

    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: this.currentPreset.skyTop.clone() },
        bottomColor: { value: this.currentPreset.skyHorizon.clone() },
        nightFactor: { value: this.currentPreset.nightGlow },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float nightFactor;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition).y;
          float t = pow(max(h, 0.0), 0.55);
          vec3 col = mix(bottomColor, topColor, t);
          if (nightFactor > 0.45 && h > 0.15) {
            vec3 p = floor(normalize(vWorldPosition) * 190.0);
            float n = fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            if (n > 0.9965) {
              col += vec3(0.9, 0.93, 1.0) * (nightFactor - 0.45) * 1.4;
            }
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 20), this.skyMaterial);
    scene.add(this.skyMesh);

    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(4.5, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xffdf9e })
    );
    scene.add(this.sunDisc);

    this.hemiLight = new THREE.HemisphereLight(
      p0.hemiSky.getHex(),
      p0.hemiGround.getHex(),
      p0.hemiIntensity
    );
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(p0.sunColor.getHex(), p0.sunIntensity);
    this.sunLight.position.copy(p0.sunPosition);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    const d = 46;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);
  }

  public onPhaseChange(listener: PhaseChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public setPhase(phase: PhaseIndex): void {
    const prev = this.currentPhase;
    this.currentPhase = phase;
    for (const cb of this.listeners) {
      cb(phase, prev);
    }
  }

  public update(dt: number): void {
    const target = PRESETS[this.currentPhase];
    const lerpRate = Math.min(1, dt * 1.6);

    this.currentPreset.skyTop.lerp(target.skyTop, lerpRate);
    this.currentPreset.skyHorizon.lerp(target.skyHorizon, lerpRate);
    this.currentPreset.fogColor.lerp(target.fogColor, lerpRate);
    this.currentPreset.fogDensity += (target.fogDensity - this.currentPreset.fogDensity) * lerpRate;
    this.currentPreset.sunColor.lerp(target.sunColor, lerpRate);
    this.currentPreset.sunIntensity += (target.sunIntensity - this.currentPreset.sunIntensity) * lerpRate;
    this.currentPreset.sunPosition.lerp(target.sunPosition, lerpRate);
    this.currentPreset.hemiSky.lerp(target.hemiSky, lerpRate);
    this.currentPreset.hemiGround.lerp(target.hemiGround, lerpRate);
    this.currentPreset.hemiIntensity += (target.hemiIntensity - this.currentPreset.hemiIntensity) * lerpRate;
    this.currentPreset.nightGlow += (target.nightGlow - this.currentPreset.nightGlow) * lerpRate;
    this.currentPreset.exposure += (target.exposure - this.currentPreset.exposure) * lerpRate;
    this.currentPreset.bloomStrength += (target.bloomStrength - this.currentPreset.bloomStrength) * lerpRate;
    this.currentPreset.bloomRadius += (target.bloomRadius - this.currentPreset.bloomRadius) * lerpRate;
    this.currentPreset.bloomThreshold += (target.bloomThreshold - this.currentPreset.bloomThreshold) * lerpRate;

    this.nightGlow = this.currentPreset.nightGlow;
    this.exposure = this.currentPreset.exposure;
    this.bloomStrength = this.currentPreset.bloomStrength;
    this.bloomRadius = this.currentPreset.bloomRadius;
    this.bloomThreshold = this.currentPreset.bloomThreshold;

    this.skyMaterial.uniforms.topColor.value.copy(this.currentPreset.skyTop);
    this.skyMaterial.uniforms.bottomColor.value.copy(this.currentPreset.skyHorizon);
    this.skyMaterial.uniforms.nightFactor.value = this.currentPreset.nightGlow;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.currentPreset.fogColor);
      this.scene.fog.density = this.currentPreset.fogDensity;
    }

    this.sunLight.color.copy(this.currentPreset.sunColor);
    this.sunLight.intensity = this.currentPreset.sunIntensity;
    this.sunLight.position.copy(this.currentPreset.sunPosition);

    this.sunDisc.position
      .copy(this.currentPreset.sunPosition)
      .normalize()
      .multiplyScalar(170);
    (this.sunDisc.material as THREE.MeshBasicMaterial).color.copy(this.currentPreset.sunColor);

    this.hemiLight.color.copy(this.currentPreset.hemiSky);
    this.hemiLight.groundColor.copy(this.currentPreset.hemiGround);
    this.hemiLight.intensity = this.currentPreset.hemiIntensity;
  }
}
