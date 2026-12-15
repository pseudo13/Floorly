import { Component, input, effect, viewChild, ElementRef } from '@angular/core';

/** Renders a building footprint polygon as a simple SVG (centered + measurement lines). */
@Component({
  selector: 'app-footprint-svg',
  standalone: true,
  imports: [],
  template: `
    <div class="footprint-section">
      <h4 class="section-title-float">&#x1f5FA;&#xFE0F; Grundriss</h4>
      @if (hasFootprint) {
        <svg #svgEl style="width: 100%; max-height: 200px; display: block;"></svg>
      } @else if (this.buildingAreaM2() > 0) {
        <!-- Fallback square when we have area but no footprint coords -->
        <div class="footprint-fallback" [style.width.px]="fallbackSize">
          <span>{{ formatArea(this.buildingAreaM2()) }}</span>
        </div>
      } @else {
        <p class="footprint-placeholder">Kein Grundriss verf&#252;gbar.</p>
      }
    </div>
  `,
})
export class FootprintSvgComponent {
  coordinates = input.required<number[][]>();
  buildingAreaM2 = input.required<number>();

  svgEl = viewChild<ElementRef<SVGSVGElement>>('svgEl');

  get hasFootprint(): boolean {
    return this.coordinates().length > 2;
  }
  get fallbackSize(): number {
    return Math.max(80, Math.min(160, Math.sqrt(Math.max(0, this.buildingAreaM2())) * 3));
  }

  constructor() {
    // Track the coordinates input signal — re-draws whenever coords change.
    effect(() => {
      const coords = this.coordinates();
      if (coords.length >= 2) {
        requestAnimationFrame(() => this.draw());
      }
    });
  }

  formatArea(n: number): string {
    return n.toFixed(0) + ' m²';
  }

  private lastKey = '';

  private draw(): void {
    const svg = this.svgEl()?.nativeElement;
    const coords = this.coordinates();

    if (!svg || coords.length < 3) return;

    // Remove duplicate closing coordinate.
    const pts = coords.slice();

    if (
      pts.length > 3 &&
      pts[0][0] === pts[pts.length - 1][0] &&
      pts[0][1] === pts[pts.length - 1][1]
    ) {
      pts.pop();
    }

    if (pts.length < 3 || pts.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return;

    // Local geographic projection: longitude/latitude -> metres.
    const R = 6371000;
    const rad = Math.PI / 180;
    const centerLat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const centerLon = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cosLat = Math.cos(centerLat * rad);

    const meters = pts.map(([lon, lat]) => ({
      x: R * (lon - centerLon) * rad * cosLat,
      y: -R * (lat - centerLat) * rad,
    }));

    // Bounding box.
    const xs = meters.map((p) => p.x);
    const ys = meters.map((p) => p.y);

    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const geoW = maxX - minX;
    const geoH = maxY - minY;

    if (geoW < 0.01 || geoH < 0.01) return;

    // SVG layout.
    const W = 340;
    const H = 240;
    const PAD = 55;

    const scale = Math.min((W - PAD * 2) / geoW, (H - PAD * 2) / geoH);

    const offsetX = (W - geoW * scale) / 2;
    const offsetY = (H - geoH * scale) / 2;

    const screen = meters.map((p) => ({
      x: offsetX + (p.x - minX) * scale,
      y: offsetY + (p.y - minY) * scale,
    }));

    // Polygon centroid using the shoelace formula.
    let area2 = 0;
    let centroidX = 0;
    let centroidY = 0;

    for (let i = 0; i < screen.length; i++) {
      const a = screen[i];
      const b = screen[(i + 1) % screen.length];
      const cross = a.x * b.y - b.x * a.y;

      area2 += cross;
      centroidX += (a.x + b.x) * cross;
      centroidY += (a.y + b.y) * cross;
    }

    const centroid =
      Math.abs(area2) > 1e-8
        ? {
            x: centroidX / (3 * area2),
            y: centroidY / (3 * area2),
          }
        : {
            x: screen.reduce((s, p) => s + p.x, 0) / screen.length,
            y: screen.reduce((s, p) => s + p.y, 0) / screen.length,
          };

    const NS = 'http://www.w3.org/2000/svg';
    const create = (tag: string, attrs: Record<string, string>) => this.el(NS, tag, attrs);

    const frag = document.createDocumentFragment();

    // Background.
    frag.appendChild(
      create('rect', {
        width: `${W}`,
        height: `${H}`,
        fill: '#161b22',
        rx: '8',
      }),
    );

    // Building footprint.
    frag.appendChild(
      create('polygon', {
        points: screen.map((p) => `${p.x},${p.y}`).join(' '),
        fill: '#4d96ff30',
        stroke: '#4d96ff',
        'stroke-width': '2.5',
        'stroke-linejoin': 'round',
      }),
    );

    // Edge measurements.
    for (let i = 0; i < screen.length; i++) {
      const a = screen[i];
      const b = screen[(i + 1) % screen.length];

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lengthPx = Math.hypot(dx, dy);

      if (lengthPx < 1) continue;

      const realA = meters[i];
      const realB = meters[(i + 1) % meters.length];

      const lengthM = Math.hypot(realB.x - realA.x, realB.y - realA.y);

      // Unit normal.
      const nx = -dy / lengthPx;
      const ny = dx / lengthPx;

      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;

      // Determine outward direction using centroid.
      const direction = nx * (centroid.x - midX) + ny * (centroid.y - midY) > 0 ? -1 : 1;

      const gap = 14;
      const ox = nx * gap * direction;
      const oy = ny * gap * direction;

      // Dimension line.
      frag.appendChild(
        create('line', {
          x1: `${a.x + ox}`,
          y1: `${a.y + oy}`,
          x2: `${b.x + ox}`,
          y2: `${b.y + oy}`,
          stroke: '#58a6ff',
          'stroke-width': '1.2',
        }),
      );

      // End ticks.
      for (const p of [a, b]) {
        frag.appendChild(
          create('line', {
            x1: `${p.x + ox - nx * 3}`,
            y1: `${p.y + oy - ny * 3}`,
            x2: `${p.x + ox + nx * 3}`,
            y2: `${p.y + oy + ny * 3}`,
            stroke: '#58a6ff',
            'stroke-width': '1.2',
          }),
        );
      }

      // Measurement label.
      const label = create('text', {
        x: `${midX + ox * 1.8}`,
        y: `${midY + oy * 1.8 + 4}`,
        fill: '#ffd93d',
        'font-size': '11',
        'font-weight': '600',
        'text-anchor': 'middle',
        stroke: '#161b22',
        'stroke-width': '3',
        'paint-order': 'stroke',
      });

      label.textContent = `${lengthM.toFixed(2)} m`;
      frag.appendChild(label);
    }

    // Total area.
    if (this.buildingAreaM2() > 0) {
      const label = create('text', {
        x: `${W / 2}`,
        y: `${H - 12}`,
        fill: '#e6edf3',
        'font-size': '12',
        'font-weight': '700',
        'text-anchor': 'middle',
      });

      label.textContent = `${this.buildingAreaM2().toFixed(0)} m²`;
      frag.appendChild(label);
    }

    // Atomic SVG update.
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.replaceChildren(frag);
  }

  private el(ns: string, tag: string, attrs: Record<string, string>): SVGElement {
    const e = document.createElementNS(ns, tag) as SVGElement;
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  }
}
