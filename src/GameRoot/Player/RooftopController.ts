import * as THREE from 'three';
import { dynamicSoundscape } from '../Audio/DynamicSoundscape';
import type { BlessingBuffs, GrappleAnchor, PlatformBox } from '../Core/types';

/**
 * Third-person rooftop traversal controller featuring stamina management,
 * agile ledge/obstacle vaulting, coyote-time platforming, and rooftop grappling (G).
 */
export class RooftopController {
  public readonly group: THREE.Group;
  public readonly position = new THREE.Vector3(0, 0, 5.2);
  public readonly velocity = new THREE.Vector3();
  public cameraYaw = Math.PI;
  public cameraPitch = 0.42;
  public cameraDistance = 8.2;
  public isGrounded = true;
  public stamina = 100;
  public readonly maxStamina = 100;

  private readonly keys = new Set<string>();
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private walkPhase = 0;
  private isDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private controlsLocked = false;

  // Grapple state
  private grappleTarget: THREE.Vector3 | null = null;
  private grappleTimer = 0;
  private readonly grappleLine: THREE.Line;

  private readonly leftArm: THREE.Mesh;
  private readonly rightArm: THREE.Mesh;
  private readonly leftLeg: THREE.Mesh;
  private readonly rightLeg: THREE.Mesh;

  private readonly staminaFillEl = document.getElementById('stamina-bar-fill');

  constructor(scene: THREE.Scene, canvas: HTMLCanvasElement) {
    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc58c5d, roughness: 0.75 });
    const kurtaMat = new THREE.MeshStandardMaterial({ color: 0xf4b41a, roughness: 0.7 });
    const dhotiMat = new THREE.MeshStandardMaterial({ color: 0xfaf3e3, roughness: 0.85 });
    const shawlMat = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.72 });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.72, 10), kurtaMat);
    torso.position.y = 0.96;
    torso.castShadow = true;
    this.group.add(torso);

    const shawl = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 16), shawlMat);
    shawl.rotation.x = Math.PI / 2.2;
    shawl.position.y = 1.24;
    this.group.add(shawl);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), skinMat);
    head.position.y = 1.54;
    head.castShadow = true;
    this.group.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0x1e1816, roughness: 0.9 })
    );
    hair.position.y = 1.57;
    this.group.add(hair);

    this.leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.52, 8), kurtaMat);
    this.leftArm.position.set(-0.36, 0.95, 0);
    this.leftArm.castShadow = true;
    this.group.add(this.leftArm);

    this.rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.52, 8), kurtaMat);
    this.rightArm.position.set(0.36, 0.95, 0);
    this.rightArm.castShadow = true;
    this.group.add(this.rightArm);

    this.leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.58, 8), dhotiMat);
    this.leftLeg.position.set(-0.14, 0.3, 0);
    this.leftLeg.castShadow = true;
    this.group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.58, 8), dhotiMat);
    this.rightLeg.position.set(0.14, 0.3, 0);
    this.rightLeg.castShadow = true;
    this.group.add(this.rightLeg);

    scene.add(this.group);

    // Rooftop grapple line visual
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.grappleLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xffd166 })
    );
    this.grappleLine.visible = false;
    scene.add(this.grappleLine);

    this.bindInput(canvas);
  }

  public setLocked(locked: boolean): void {
    this.controlsLocked = locked;
    if (locked) {
      this.keys.clear();
      this.isDragging = false;
      this.grappleTarget = null;
      this.grappleLine.visible = false;
    }
  }

  public tryGrapple(anchors: GrappleAnchor[]): string | null {
    if (this.controlsLocked || this.stamina < 18) return null;
    let best: GrappleAnchor | null = null;
    let bestDist = Infinity;
    for (const a of anchors) {
      const d = this.position.distanceTo(a.position);
      if (d > 3.5 && d < 26 && d < bestDist) {
        bestDist = d;
        best = a;
      }
    }
    if (!best) return null;

    this.stamina = Math.max(0, this.stamina - 20);
    this.grappleTarget = best.position.clone();
    this.grappleTimer = 0.48;
    this.isGrounded = false;
    this.grappleLine.visible = true;
    dynamicSoundscape.playGrappleHook();
    return best.label;
  }

  private bindInput(canvas: HTMLCanvasElement): void {
    window.addEventListener('keydown', (e) => {
      if (this.controlsLocked) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.jumpBufferTimer = 0.14;
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    canvas.addEventListener('mousedown', (e) => {
      if (this.controlsLocked) return;
      if (e.button === 0 || e.button === 2) {
        this.isDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isDragging || this.controlsLocked) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.cameraYaw -= dx * 0.0065;
      this.cameraPitch = Math.max(0.12, Math.min(1.15, this.cameraPitch + dy * 0.005));
    });

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.controlsLocked) return;
        this.cameraDistance = Math.max(5.5, Math.min(18, this.cameraDistance + e.deltaY * 0.008));
      },
      { passive: true }
    );
  }

  public update(dt: number, platforms: PlatformBox[], buffs: BlessingBuffs): void {
    if (this.controlsLocked) return;

    if (this.keys.has('KeyQ')) this.cameraYaw += dt * 1.9;
    if (this.keys.has('KeyR')) this.cameraYaw -= dt * 1.9;

    // Active Rooftop Grapple zip
    if (this.grappleTarget && this.grappleTimer > 0) {
      this.grappleTimer -= dt;
      const toAnchor = this.grappleTarget.clone().sub(this.position);
      const dist = toAnchor.length();
      if (dist < 1.6 || this.grappleTimer <= 0) {
        this.grappleTarget = null;
        this.grappleLine.visible = false;
        this.velocity.y = 4.5;
      } else {
        toAnchor.normalize();
        this.position.addScaledVector(toAnchor, dt * 26);
        this.velocity.set(0, 0, 0);
        const posAttr = this.grappleLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, this.position.x, this.position.y + 1.2, this.position.z);
        posAttr.setXYZ(1, this.grappleTarget.x, this.grappleTarget.y, this.grappleTarget.z);
        posAttr.needsUpdate = true;
      }
      this.group.position.copy(this.position);
      this.updateStaminaHUD();
      return;
    }

    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    const camForward = new THREE.Vector3(Math.sin(this.cameraYaw), 0, Math.cos(this.cameraYaw));
    const camRight = new THREE.Vector3(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw));

    const moveDir = new THREE.Vector3()
      .addScaledVector(camForward, forward)
      .addScaledVector(camRight, strafe);
    if (moveDir.lengthSq() > 0.001) moveDir.normalize();

    const wantsSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && moveDir.lengthSq() > 0.01;
    const sprinting = wantsSprint && this.stamina > 2;
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      const regen = 20 * buffs.moveSpeedMultiplier;
      this.stamina = Math.min(this.maxStamina, this.stamina + dt * regen);
    }

    const baseSpeed = sprinting ? 9.4 : 6.4;
    const targetSpeed = baseSpeed * buffs.moveSpeedMultiplier;

    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, moveDir.x * targetSpeed, Math.min(1, dt * 12));
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, moveDir.z * targetSpeed, Math.min(1, dt * 12));

    if (this.isGrounded) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.velocity.y = 8.9 * buffs.jumpMultiplier;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    this.velocity.y -= 22.5 * dt;

    const radius = 0.38;
    const prevY = this.position.y;

    this.position.x += this.velocity.x * dt;
    for (const p of platforms) {
      if (!p.solidSide) continue;
      if (this.position.y + 0.18 < p.maxY && this.position.y + 1.6 > p.minY) {
        if (
          this.position.x + radius > p.minX &&
          this.position.x - radius < p.maxX &&
          this.position.z + radius > p.minZ &&
          this.position.z - radius < p.maxZ
        ) {
          // Agile auto-vault onto low steps/ledges <= 1.25m above feet when jumping/moving
          if (p.maxY - this.position.y <= 1.25 && !this.isGrounded) {
            this.position.y = p.maxY + 0.02;
          } else {
            if (this.velocity.x > 0) this.position.x = p.minX - radius;
            else if (this.velocity.x < 0) this.position.x = p.maxX + radius;
            this.velocity.x = 0;
          }
        }
      }
    }

    this.position.z += this.velocity.z * dt;
    for (const p of platforms) {
      if (!p.solidSide) continue;
      if (this.position.y + 0.18 < p.maxY && this.position.y + 1.6 > p.minY) {
        if (
          this.position.x + radius > p.minX &&
          this.position.x - radius < p.maxX &&
          this.position.z + radius > p.minZ &&
          this.position.z - radius < p.maxZ
        ) {
          if (p.maxY - this.position.y <= 1.25 && !this.isGrounded) {
            this.position.y = p.maxY + 0.02;
          } else {
            if (this.velocity.z > 0) this.position.z = p.minZ - radius;
            else if (this.velocity.z < 0) this.position.z = p.maxZ + radius;
            this.velocity.z = 0;
          }
        }
      }
    }

    this.position.y += this.velocity.y * dt;
    let groundY = 0;
    for (const p of platforms) {
      if (
        this.position.x + radius * 0.7 > p.minX &&
        this.position.x - radius * 0.7 < p.maxX &&
        this.position.z + radius * 0.7 > p.minZ &&
        this.position.z - radius * 0.7 < p.maxZ
      ) {
        if (prevY >= p.maxY - 0.25 && this.position.y <= p.maxY) {
          groundY = Math.max(groundY, p.maxY);
        }
      }
    }

    if (this.position.y <= groundY) {
      this.position.y = groundY;
      this.velocity.y = 0;
      this.isGrounded = true;
    } else {
      this.isGrounded = false;
    }

    const maxR = 46;
    const distSq = this.position.x * this.position.x + this.position.z * this.position.z;
    if (distSq > maxR * maxR) {
      const len = Math.sqrt(distSq);
      this.position.x = (this.position.x / len) * maxR;
      this.position.z = (this.position.z / len) * maxR;
    }

    this.group.position.copy(this.position);

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (horizSpeed > 0.35) {
      const targetAngle = Math.atan2(this.velocity.x, this.velocity.z);
      let diff = targetAngle - this.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.group.rotation.y += diff * Math.min(1, dt * 12);

      this.walkPhase += dt * horizSpeed * 1.9;
      const swing = Math.sin(this.walkPhase) * 0.55;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.8;
      this.rightArm.rotation.x = swing * 0.8;
    } else {
      this.leftLeg.rotation.x *= 0.82;
      this.rightLeg.rotation.x *= 0.82;
      this.leftArm.rotation.x *= 0.82;
      this.rightArm.rotation.x *= 0.82;
    }

    this.updateStaminaHUD();
  }

  private updateStaminaHUD(): void {
    if (this.staminaFillEl) {
      this.staminaFillEl.style.width = `${Math.round((this.stamina / this.maxStamina) * 100)}%`;
    }
  }

  public updateFollowCamera(camera: THREE.PerspectiveCamera, dt: number): void {
    const targetLook = new THREE.Vector3(this.position.x, this.position.y + 1.45, this.position.z);
    const horizDist = Math.cos(this.cameraPitch) * this.cameraDistance;
    const vertDist = Math.sin(this.cameraPitch) * this.cameraDistance;

    const desiredPos = new THREE.Vector3(
      targetLook.x - Math.sin(this.cameraYaw) * horizDist,
      Math.max(0.8, targetLook.y + vertDist),
      targetLook.z - Math.cos(this.cameraYaw) * horizDist
    );

    camera.position.lerp(desiredPos, Math.min(1, dt * 9));
    camera.lookAt(targetLook);
  }
}
