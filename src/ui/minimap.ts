import { LUCBAN_LANDMARKS, latLonToWorld } from '../geo/projection';
import type { OsmRoad } from '../osm/types';

export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly landmarkPoints: Array<{ x: number; z: number; name: string }>;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.landmarkPoints = LUCBAN_LANDMARKS.map((lm) => {
      const pt = latLonToWorld(lm.lat, lm.lon);
      return { x: pt.x, z: pt.z, name: lm.name };
    });
  }

  render(playerX: number, playerZ: number, heading: number, roads: OsmRoad[]): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = Math.min(cx, cy) - 4;
    const scale = 0.36; // meters -> pixels (~260m radius visible)

    ctx.clearRect(0, 0, w, h);

    ctx.save();
    // Circular GTA-style radar clip
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Radar background
    ctx.fillStyle = '#142029';
    ctx.fillRect(0, 0, w, h);

    // Rotate map so vehicle's forward heading always points UP on minimap
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(heading);

    // Draw OSM roads
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      if (r.points.length < 2) continue;

      ctx.beginPath();
      for (let j = 0; j < r.points.length; j++) {
        const rx = (r.points[j].x - playerX) * scale;
        const ry = (r.points[j].z - playerZ) * scale;
        if (j === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }

      if (r.roadClass === 'primary') {
        ctx.strokeStyle = '#f5c542';
        ctx.lineWidth = 4.2;
      } else if (r.roadClass === 'secondary' || r.roadClass === 'tertiary') {
        ctx.strokeStyle = '#d4e2ec';
        ctx.lineWidth = 3.0;
      } else {
        ctx.strokeStyle = 'rgba(180, 204, 222, 0.55)';
        ctx.lineWidth = 1.9;
      }
      ctx.stroke();
    }

    // Draw Lucban landmark pins
    for (const lm of this.landmarkPoints) {
      const lx = (lm.x - playerX) * scale;
      const ly = (lm.z - playerZ) * scale;
      if (lx * lx + ly * ly > (radius + 10) * (radius + 10)) continue;
      ctx.fillStyle = '#2dd4bf';
      ctx.beginPath();
      ctx.arc(lx, ly, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0c1820';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();

    // North indicator on radar rim
    const northAngle = heading - Math.PI / 2;
    const nx = cx + Math.cos(northAngle) * (radius - 13);
    const ny = cy + Math.sin(northAngle) * (radius - 13);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(nx, ny, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);

    // Player E-Jeepney chevron in center
    ctx.fillStyle = '#f4b936';
    ctx.strokeStyle = '#0d141a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9);
    ctx.lineTo(cx + 6.5, cy + 7);
    ctx.lineTo(cx, cy + 3.5);
    ctx.lineTo(cx - 6.5, cy + 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
