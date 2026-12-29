import type { WorldManager } from '../world/worldManager';

export interface DrivingInput {
  throttle: number; // 0..1
  brake: number; // 0..1 (also reverse when stopped)
  steer: number; // -1 (left) .. +1 (right)
  handbrake: boolean;
}

export interface VehicleTelemetry {
  x: number;
  z: number;
  heading: number; // Radians: 0 = North (-Z), +PI/2 = West, -PI/2 = East
  speedMps: number;
  speedKmh: number;
  steerAngle: number;
  gear: 'D' | 'R' | 'N';
  isBraking: boolean;
  isDrifting: boolean;
  accelRate: number;
}

export class DrivingPhysics {
  public x = 0;
  public z = 0;
  public heading = -Math.PI / 2; // Facing East along Quezon Ave
  public vx = 0;
  public vz = 0;
  public speedMps = 0;
  public steerAngle = 0;

  private readonly maxForwardSpeed = 21.5; // ~77 km/h realistic modern e-jeepney top speed
  private readonly maxReverseSpeed = 6.8; // ~24 km/h
  private readonly evAccel = 11.8; // Snappy EV torque
  private readonly brakeDecel = 19.0;
  private readonly drag = 0.65;
  private readonly collisionRadius = 1.65;

  teleport(x: number, z: number, headingDeg: number): void {
    this.x = x;
    this.z = z;
    // headingDeg: 0 = North (-Z), 90 = East (+X), 180 = South (+Z)
    this.heading = -(headingDeg * Math.PI) / 180;
    this.vx = 0;
    this.vz = 0;
    this.speedMps = 0;
    this.steerAngle = 0;
  }

  step(dt: number, input: DrivingInput, world: WorldManager): VehicleTelemetry {
    const clampedDt = Math.min(dt, 0.05);

    // Forward unit vector (0 heading = -Z)
    const fx = -Math.sin(this.heading);
    const fz = -Math.cos(this.heading);
    // Right unit vector
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);

    // Decompose current velocity into forward & lateral components
    let forwardSpeed = this.vx * fx + this.vz * fz;
    let lateralSpeed = this.vx * rx + this.vz * rz;

    const prevForward = forwardSpeed;

    // Determine acceleration / braking / reverse
    let isBraking = false;
    if (input.throttle > 0.02) {
      if (forwardSpeed < -0.5) {
        // Braking from reverse
        forwardSpeed += this.brakeDecel * input.throttle * clampedDt;
        isBraking = true;
      } else {
        const speedRatio = Math.max(0, forwardSpeed / this.maxForwardSpeed);
        const torqueFactor = 1.0 - 0.55 * speedRatio * speedRatio;
        forwardSpeed += this.evAccel * torqueFactor * input.throttle * clampedDt;
      }
    }

    if (input.brake > 0.02) {
      if (forwardSpeed > 0.6) {
        forwardSpeed -= this.brakeDecel * input.brake * clampedDt;
        isBraking = true;
      } else {
        forwardSpeed -= this.evAccel * 0.65 * input.brake * clampedDt;
      }
    }

    if (input.handbrake) {
      isBraking = true;
      const hbSign = Math.sign(forwardSpeed);
      forwardSpeed -= hbSign * Math.min(Math.abs(forwardSpeed), 12.0 * clampedDt);
    }

    // Natural rolling resistance + air drag
    if (input.throttle <= 0.02 && input.brake <= 0.02) {
      const friction = (2.2 + Math.abs(forwardSpeed) * this.drag) * clampedDt;
      if (Math.abs(forwardSpeed) <= friction) {
        forwardSpeed = 0;
      } else {
        forwardSpeed -= Math.sign(forwardSpeed) * friction;
      }
    }

    // Clamp forward & reverse speed
    forwardSpeed = Math.max(-this.maxReverseSpeed, Math.min(this.maxForwardSpeed, forwardSpeed));

    // Smooth speed-sensitive steering
    const maxSteer = 0.52 / (1 + Math.abs(forwardSpeed) * 0.032);
    const targetSteer = -input.steer * maxSteer;
    const steerLerp = input.steer === 0 ? 11.0 : 8.5;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, clampedDt * steerLerp);

    // Apply angular turn based on bicycle model (wheelbase ~3.6m)
    const turnDir = forwardSpeed >= -0.05 ? 1 : -1;
    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 1.8);
    const driftBoost = input.handbrake ? 1.45 : 1.0;
    const angularVel = (forwardSpeed / 3.6) * Math.tan(this.steerAngle) * driftBoost;
    if (speedFactor > 0.02) {
      this.heading += angularVel * clampedDt * (turnDir === -1 ? 0.95 : 1.0);
    }

    // Lateral tire grip (tight normal driving, playful slide on handbrake)
    const grip = input.handbrake ? 2.4 : 9.5;
    lateralSpeed *= Math.max(0, 1 - grip * clampedDt);

    // Recompute world velocity from new heading
    const nfx = -Math.sin(this.heading);
    const nfz = -Math.cos(this.heading);
    const nrx = Math.cos(this.heading);
    const nrz = -Math.sin(this.heading);

    this.vx = nfx * forwardSpeed + nrx * lateralSpeed;
    this.vz = nfz * forwardSpeed + nrz * lateralSpeed;

    // Integrate position
    const nextX = this.x + this.vx * clampedDt;
    const nextZ = this.z + this.vz * clampedDt;

    // Resolve building collisions
    const res = world.resolveCollision(nextX, nextZ, this.collisionRadius);
    this.x = res.x;
    this.z = res.z;

    if (res.collided) {
      // Dampen speed on wall bump so it feels physical without getting stuck
      this.vx *= 0.45;
      this.vz *= 0.45;
      forwardSpeed *= 0.45;
    }

    this.speedMps = forwardSpeed;
    const speedKmh = Math.abs(forwardSpeed) * 3.6;
    const gear: 'D' | 'R' | 'N' =
      forwardSpeed > 0.25 ? 'D' : forwardSpeed < -0.25 ? 'R' : 'N';
    const isDrifting =
      (input.handbrake && speedKmh > 14) || Math.abs(lateralSpeed) > 3.2;

    return {
      x: this.x,
      z: this.z,
      heading: this.heading,
      speedMps: forwardSpeed,
      speedKmh,
      steerAngle: this.steerAngle,
      gear,
      isBraking,
      isDrifting,
      accelRate: (forwardSpeed - prevForward) / Math.max(clampedDt, 0.001),
    };
  }
}
