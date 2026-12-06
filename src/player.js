// First-person player: walking, sprinting, jumping, flying, and AABB collision
// against the voxel grid. Feet-based position, camera at eye height.
import * as THREE from '../public/vendor/three.module.js';
import { SPAWN } from './world.js';

const EYE = 1.62;
const BODY = 1.8;
const RADIUS = 0.3;
const GRAVITY = 30;
const JUMP = 8.6;

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = SPAWN.clone();
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI * 0.08;
    this.pitch = -0.08;
    this.onGround = false;
    this.flying = false;
    this.bobPhase = 0;
    this.bob = 0;
    this.baseFov = 74;
    this.fov = 74;
    this._prevJump = false;
    this.stepLag = 0;
    this.autoStep = true;
    this.spawn = SPAWN.clone();
  }

  get eyeY() { return this.pos.y + EYE; }

  collides(px, py, pz) {
    const minX = Math.floor(px - RADIUS + 1e-5);
    const maxX = Math.floor(px + RADIUS - 1e-5);
    const minY = Math.floor(py + 1e-5);
    const maxY = Math.floor(py + BODY - 1e-5);
    const minZ = Math.floor(pz - RADIUS + 1e-5);
    const maxZ = Math.floor(pz + RADIUS - 1e-5);
    for (let y = minY; y <= maxY; y++)
      for (let z = minZ; z <= maxZ; z++)
        for (let x = minX; x <= maxX; x++)
          if (this.world.isSolid(x, y, z)) return true;
    return false;
  }

  moveAxis(axis, delta) {
    if (!delta) return false;
    const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.18));
    const inc = delta / steps;
    for (let i = 0; i < steps; i++) {
      this.pos[axis] += inc;
      if (!this.collides(this.pos.x, this.pos.y, this.pos.z)) continue;

      this.pos[axis] -= inc;

      // Auto-step: if the obstacle is exactly one block high and there is
      // headroom, lift the player onto it and keep walking.
      if (this.autoStep && !this.flying && this.onGround && axis !== 'y') {
        const oldY = this.pos.y;
        this.pos.y += 1.0;
        this.pos[axis] += inc;
        if (!this.collides(this.pos.x, this.pos.y, this.pos.z)) {
          this.stepLag = 1.0; // ease the camera up instead of snapping it
          return false;
        }
        this.pos[axis] -= inc;
        this.pos.y = oldY;
      }
      return true;
    }
    return false;
  }

  respawn() {
    this.pos.copy(this.spawn);
    // If the spawn point has been built over, rise to the first free space.
    let guard = 0;
    while (this.collides(this.pos.x, this.pos.y, this.pos.z) && guard++ < 24) this.pos.y += 1;
    this.vel.set(0, 0, 0);
    this.onGround = false;
    this.bob = 0;
    this.stepLag = 0;
  }

  look(dx, dy, sensitivity) {
    this.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    const lim = Math.PI * 0.495;
    this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
  }

  // Right-stick look: x/y are -1..1, rate is radians per second.
  lookStick(x, y, dt) {
    this.yaw -= x * 2.6 * dt;
    this.pitch -= y * 2.1 * dt;
    const lim = Math.PI * 0.495;
    this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
  }

  update(dt, input) {
    const flying = this.flying;
    const sneak = !!input.sneak;
    const sprint = !!input.sprint && !sneak;
    const inWater = !flying && (
      this.world.isWater(this.pos.x, this.pos.y + 0.4, this.pos.z) ||
      this.world.isWater(this.pos.x, this.pos.y + 1.2, this.pos.z)
    );
    const speed = flying ? (sprint ? 16 : 10.5) : inWater ? 3.1 : sneak ? 2.1 : sprint ? 6.5 : 4.4;

    // Desired horizontal velocity.
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let wx = -sin * input.forward + cos * input.strafe;
    let wz = -cos * input.forward - sin * input.strafe;
    const len = Math.hypot(wx, wz);
    if (len > 1) { wx /= len; wz /= len; }
    const targetX = wx * speed;
    const targetZ = wz * speed;
    const response = flying ? 9 : inWater ? 8 : this.onGround ? (sneak ? 16 : 13) : 3.5;
    const k = 1 - Math.exp(-response * dt);
    this.vel.x += (targetX - this.vel.x) * k;
    this.vel.z += (targetZ - this.vel.z) * k;

    // Vertical.
    if (flying) {
      const up = (input.jump ? 1 : 0) - (input.sneak ? 1 : 0);
      const targetY = up * speed * 0.9;
      this.vel.y += (targetY - this.vel.y) * (1 - Math.exp(-12 * dt));
      this.onGround = false;
    } else if (inWater) {
      // Swim: jump rises, sneak sinks, no input floats near the surface.
      const headInWater = this.world.isWater(this.pos.x, this.pos.y + 1.55, this.pos.z);
      const vertical = (input.jump ? 1 : 0) - (input.sneak ? 1 : 0);
      if (vertical > 0) {
        this.vel.y += 16 * dt;
      } else if (vertical < 0) {
        this.vel.y -= 12 * dt;
      } else {
        this.vel.y *= Math.exp(-5 * dt);
        if (headInWater) this.vel.y += 1.1 * dt;
      }
      this.vel.y = Math.max(-3.5, Math.min(4.2, this.vel.y));
      this.onGround = false;
    } else {
      // Holding jump keeps hopping as soon as the feet touch the ground.
      if (input.jump && this.onGround) {
        this.vel.y = JUMP;
        this.onGround = false;
      }
      this.vel.y -= GRAVITY * dt;
      if (this.vel.y < -60) this.vel.y = -60;
    }
    this._prevJump = !!input.jump;

    // Integrate with collision, one axis at a time.
    const hitX = this.moveAxis('x', this.vel.x * dt);
    if (hitX) this.vel.x = 0;
    const hitZ = this.moveAxis('z', this.vel.z * dt);
    if (hitZ) this.vel.z = 0;

    const fallSpeed = this.vel.y;
    const hitY = this.moveAxis('y', this.vel.y * dt);
    if (hitY) {
      if (fallSpeed < 0) this.onGround = true;
      this.vel.y = 0;
    } else if (!flying) {
      this.onGround = false;
    }

    if (this.pos.y < -24) this.respawn();

    // Head bob and FOV feel.
    const horiz = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && horiz > 0.4) this.bobPhase += dt * horiz * 1.9;
    const targetBob = this.onGround && horiz > 0.4 ? Math.sin(this.bobPhase * Math.PI) * 0.032 * Math.min(1, horiz / 4.4) : 0;
    this.bob += (targetBob - this.bob) * (1 - Math.exp(-14 * dt));
    this.stepLag *= Math.exp(-14 * dt);
    if (this.stepLag < 0.002) this.stepLag = 0;
    const targetFov = this.baseFov + (sprint && horiz > 2 ? 5 : 0) + (flying ? 4 : 0);
    this.fov += (targetFov - this.fov) * (1 - Math.exp(-7 * dt));
  }

  applyCamera(camera) {
    camera.position.set(this.pos.x, this.eyeY + this.bob - this.stepLag, this.pos.z);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    if (Math.abs(camera.fov - this.fov) > 0.01) {
      camera.fov = this.fov;
      camera.updateProjectionMatrix();
    }
  }
}
