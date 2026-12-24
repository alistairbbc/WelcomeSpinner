interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  vr: number
  size: number
  color: string
  life: number
}

const COLORS = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ffffff', '#ff9f1c']
const MAX_PARTICLES = 250

/** Falling confetti. Spawns only while `active` is true; existing particles finish falling. */
export class Confetti {
  private particles: Particle[] = []
  active = false
  private spawnCarry = 0

  update(dt: number, width: number, height: number, rng: () => number = Math.random): void {
    if (this.active) {
      this.spawnCarry += dt * 120
      while (this.spawnCarry >= 1 && this.particles.length < MAX_PARTICLES) {
        this.spawnCarry -= 1
        this.particles.push({
          x: rng() * width,
          y: -20,
          vx: (rng() - 0.5) * 120,
          vy: 120 + rng() * 180,
          rot: rng() * Math.PI * 2,
          vr: (rng() - 0.5) * 10,
          size: 8 + rng() * 10,
          color: COLORS[Math.floor(rng() * COLORS.length)],
          life: 0,
        })
      }
      this.spawnCarry = Math.min(this.spawnCarry, 1)
    }
    for (const p of this.particles) {
      p.life += dt
      p.vx += Math.sin(p.life * 3 + p.rot) * 40 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt
    }
    this.particles = this.particles.filter((p) => p.y < height + 40)
  }

  clear(): void {
    this.particles = []
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.scale(1, Math.abs(Math.cos(p.life * 4 + p.rot)) * 0.8 + 0.2)
      ctx.fillStyle = p.color
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
      ctx.restore()
    }
  }
}
