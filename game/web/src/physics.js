// 2D arcade flight model (x = distance, y = altitude). Rendering adds the third dimension.
import { stats } from './upgrades.js';

export const G = 9.8;
export const RAMP = { angle: (24 * Math.PI) / 180, len: 13, endX: 0, endY: 7.2 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Flight {
  constructor(levels, opts = {}) {
    this.s = stats(levels);
    this.x = RAMP.endX;
    this.y = RAMP.endY;
    this.v = this.s.launchSpeed;
    this.g = RAMP.angle; // flight path angle (rad)
    this.cl = 0.35;
    this.fuel = this.s.fuel;
    this.turboT = 0;
    this.turboLeft = this.s.turboCharges;
    this.infFuel = !!opts.infFuel;
    this.skips = 0;
    this.done = false;
    this.time = 0;
    this.engineOn = false;
    this.maxY = this.y;
    this.maxV = this.v;
  }

  turbo() {
    if (this.done || this.turboLeft <= 0 || this.turboT > 0) return false;
    this.turboLeft--;
    this.turboT = this.s.turboTime;
    this.v += 6;
    return true;
  }

  boost(dv) {
    this.v += dv;
    if (this.g < 0.05) this.g = Math.min(0.25, this.g + 0.25);
  }

  // Returns event string or null.
  step(dt, hold) {
    if (this.done) return null;
    const s = this.s;
    this.time += dt;
    const rho = Math.exp(-Math.max(0, this.y) / 350); // thinner air up high: less lift and thrust
    const v2 = this.v * this.v;
    // Arcade control: holding steers towards a climb angle, releasing towards a dive angle.
    // The wings decide how much lift (turning force) is available.
    const target = hold ? 0.6 : -0.32;
    const lMax = s.liftK * 1.25 * v2 * rho;
    const lReq = G * Math.cos(this.g) + this.v * 2.6 * (target - this.g);
    const lift = Math.max(0, Math.min(lMax, lReq));
    const cl = lift / Math.max(1e-6, s.liftK * v2 * rho);
    this.cl += (cl - this.cl) * Math.min(1, dt * 8);
    const drag = s.cd0 * v2 + s.liftK * s.kInd * cl * cl * v2 * rho;

    let thrust = 0;
    this.engineOn = hold && s.thrust > 0 && (this.fuel > 0 || this.infFuel);
    if (this.engineOn) {
      thrust += s.thrust * (0.25 + 0.75 * rho);
      if (!this.infFuel) this.fuel = Math.max(0, this.fuel - dt);
    }
    if (this.turboT > 0) {
      thrust += s.turboPower * (0.4 + 0.6 * rho);
      this.turboT -= dt;
    }

    this.v += (thrust - drag - G * Math.sin(this.g)) * dt;
    if (this.v < 1) this.v = 1;
    this.g += ((lift - G * Math.cos(this.g)) / Math.max(this.v, 4)) * dt;
    this.g = clamp(this.g, -1.45, 1.2);
    this.x += this.v * Math.cos(this.g) * dt;
    this.y += this.v * Math.sin(this.g) * dt;
    if (this.y > this.maxY) this.maxY = this.y;
    if (this.v > this.maxV) this.maxV = this.v;

    if (this.y <= 0) {
      this.y = 0;
      if (this.g > -0.45 && this.v > 16 && this.skips < 6) {
        this.g = Math.min(0.45, -this.g * 0.55 + 0.06);
        this.v *= 0.7;
        this.skips++;
        return 'skip';
      }
      this.done = true;
      return 'splash';
    }
    return null;
  }
}
