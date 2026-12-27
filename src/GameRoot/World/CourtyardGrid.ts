import * as THREE from 'three';
import {
  POWDER_HEX,
  type CourtyardPad,
  type InventoryState,
  type MugguEvaluation,
  type PowderColor,
} from '../Core/types';

interface CourtyardGridCallbacks {
  onComplete: (courtyard: CourtyardPad, evalResult: MugguEvaluation, dataUrl: string) => void;
  onExit: () => void;
  onToast: (msg: string) => void;
  onInventoryChange: () => void;
}

const POWDER_RGB: Record<PowderColor, [number, number, number]> = {
  white: [248, 244, 232],
  yellow: [244, 180, 26],
  red: [217, 56, 41],
  green: [58, 166, 85],
  blue: [43, 89, 195],
};

/**
 * Projects 2D freehand & radial-symmetry (4/6/8-way) player drawings
 * onto 3D courtyard ground decals + 3D rice powder mounds, and evaluates
 * symmetry balance, color variety, and canvas coverage for Blessing Buffs.
 */
export class CourtyardGrid {
  public active = false;
  public currentCourtyard: CourtyardPad | null = null;

  private readonly camera: THREE.PerspectiveCamera;
  private readonly domCanvas: HTMLCanvasElement;
  private readonly inventory: InventoryState;
  private readonly callbacks: CourtyardGridCallbacks;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private readonly paintCanvas: HTMLCanvasElement;
  private readonly paintCtx: CanvasRenderingContext2D;
  private readonly evalCanvas: HTMLCanvasElement;
  private readonly evalCtx: CanvasRenderingContext2D;

  private undoStack: ImageData[] = [];
  private selectedColor: PowderColor = 'white';
  private brushSize = 10;
  private showPulliGrid = true;
  private symmetryMode: 1 | 4 | 6 | 8 = 1;
  private isPainting = false;
  private lastPoint: { x: number; y: number } | null = null;
  private strokeDistanceAccum = 0;
  private last3DPuffPoint: { x: number; y: number } | null = null;

  private savedPowdersPerCourtyard = new Map<string, ImageData>();

  private readonly studioEl = document.getElementById('muggu-studio')!;
  private readonly courtyardNameEl = document.getElementById('muggu-courtyard-name')!;
  private readonly symmetryEl = document.getElementById('metric-symmetry')!;
  private readonly colorsEl = document.getElementById('metric-colors')!;
  private readonly coverageEl = document.getElementById('metric-coverage')!;
  private readonly rankEl = document.getElementById('metric-rank')!;
  private readonly brushSizeInput = document.getElementById('brush-size') as HTMLInputElement;
  private readonly toggleGridBtn = document.getElementById('toggle-grid-btn')!;
  private readonly toggleMirrorBtn = document.getElementById('toggle-mirror-btn')!;
  private readonly undoBtn = document.getElementById('undo-stroke-btn')!;
  private readonly clearBtn = document.getElementById('clear-muggu-btn')!;
  private readonly exitBtn = document.getElementById('exit-muggu-btn')!;
  private readonly completeBtn = document.getElementById('complete-muggu-btn')!;
  private readonly colorBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#powder-palette .color-btn'));

  constructor(
    camera: THREE.PerspectiveCamera,
    domCanvas: HTMLCanvasElement,
    inventory: InventoryState,
    callbacks: CourtyardGridCallbacks
  ) {
    this.camera = camera;
    this.domCanvas = domCanvas;
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.paintCanvas = document.createElement('canvas');
    this.paintCanvas.width = 512;
    this.paintCanvas.height = 512;
    this.paintCtx = this.paintCanvas.getContext('2d', { willReadFrequently: true })!;

    this.evalCanvas = document.createElement('canvas');
    this.evalCanvas.width = 48;
    this.evalCanvas.height = 48;
    this.evalCtx = this.evalCanvas.getContext('2d', { willReadFrequently: true })!;

    this.bindUI();
    this.bindPointer();
  }

  public restoreSavedDecal(courtyard: CourtyardPad, dataUrl: string, evaluation: MugguEvaluation | null): void {
    const img = new Image();
    img.onload = () => {
      const tmpCanvas = document.createElement('canvas');
      tmpCanvas.width = 512;
      tmpCanvas.height = 512;
      const tCtx = tmpCanvas.getContext('2d')!;
      tCtx.drawImage(img, 0, 0, 512, 512);
      const imageData = tCtx.getImageData(0, 0, 512, 512);
      this.savedPowdersPerCourtyard.set(courtyard.id, imageData);

      const ctx = courtyard.canvas.getContext('2d')!;
      ctx.fillStyle = '#3f352f';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(248, 244, 232, 0.22)';
      ctx.lineWidth = 6;
      ctx.strokeRect(18, 18, 476, 476);
      ctx.drawImage(tmpCanvas, 0, 0);
      courtyard.texture.needsUpdate = true;
      courtyard.completed = true;
      courtyard.evaluation = evaluation;
    };
    img.src = dataUrl;
  }

  private bindUI(): void {
    for (const btn of this.colorBtns) {
      btn.addEventListener('click', () => {
        const color = btn.dataset.color as PowderColor;
        if (color !== 'white' && this.inventory.powders[color] <= 0) {
          this.callbacks.onToast(`Gather ${color} powder from fields & platforms first!`);
          return;
        }
        this.selectedColor = color;
        this.refreshPaletteUI();
      });
    }

    this.brushSizeInput.addEventListener('input', () => {
      this.brushSize = Number(this.brushSizeInput.value);
    });

    this.toggleGridBtn.addEventListener('click', () => {
      this.showPulliGrid = !this.showPulliGrid;
      this.toggleGridBtn.textContent = `Pulli Dots: ${this.showPulliGrid ? 'On' : 'Off'}`;
      this.toggleGridBtn.classList.toggle('active', this.showPulliGrid);
      this.compositeToCourtyard(true);
    });

    this.toggleMirrorBtn.addEventListener('click', () => {
      const order: (1 | 4 | 6 | 8)[] = [1, 4, 6, 8];
      const next = order[(order.indexOf(this.symmetryMode) + 1) % order.length];
      this.symmetryMode = next;
      this.toggleMirrorBtn.textContent = next === 1 ? 'Symmetry: Freehand' : `Symmetry: ${next}-Way`;
      this.toggleMirrorBtn.classList.toggle('active', next !== 1);
      this.compositeToCourtyard(true);
    });

    this.undoBtn.addEventListener('click', () => this.undo());
    this.clearBtn.addEventListener('click', () => this.clearCanvas());
    this.exitBtn.addEventListener('click', () => this.close(false));
    this.completeBtn.addEventListener('click', () => this.finishCourtyard());
  }

  private bindPointer(): void {
    const getCanvasUV = (clientX: number, clientY: number): { x: number; y: number } | null => {
      if (!this.currentCourtyard) return null;
      const rect = this.domCanvas.getBoundingClientRect();
      this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObject(this.currentCourtyard.mesh, false);
      if (hits.length === 0 || !hits[0].uv) return null;
      const uv = hits[0].uv;
      return { x: uv.x * 512, y: (1 - uv.y) * 512 };
    };

    this.domCanvas.addEventListener('pointerdown', (e) => {
      if (!this.active || e.button !== 0) return;
      const pt = getCanvasUV(e.clientX, e.clientY);
      if (!pt) return;

      if (this.selectedColor !== 'white' && this.inventory.powders[this.selectedColor] <= 0) {
        this.callbacks.onToast(`Out of ${this.selectedColor} powder! Switch colors or gather more.`);
        return;
      }

      this.undoStack.push(this.paintCtx.getImageData(0, 0, 512, 512));
      if (this.undoStack.length > 25) this.undoStack.shift();

      this.isPainting = true;
      this.lastPoint = pt;
      this.last3DPuffPoint = pt;
      this.strokeDistanceAccum = 0;
      this.drawStrokeSegment(pt, pt);
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.active || !this.isPainting) return;
      const pt = getCanvasUV(e.clientX, e.clientY);
      if (!pt || !this.lastPoint) return;

      if (this.selectedColor !== 'white' && this.inventory.powders[this.selectedColor] <= 0) {
        this.isPainting = false;
        this.lastPoint = null;
        this.callbacks.onToast(`Out of ${this.selectedColor} powder!`);
        return;
      }

      this.drawStrokeSegment(this.lastPoint, pt);
      this.lastPoint = pt;
    });

    window.addEventListener('pointerup', () => {
      if (!this.active) return;
      if (this.isPainting) {
        this.isPainting = false;
        this.lastPoint = null;
        this.updateMetricsUI();
      }
    });
  }

  public open(courtyard: CourtyardPad): void {
    this.active = true;
    this.currentCourtyard = courtyard;
    this.domCanvas.classList.add('drawing-mode');
    this.studioEl.classList.remove('hidden');
    this.courtyardNameEl.textContent = `${courtyard.houseName} — Muggu Studio`;

    this.paintCtx.clearRect(0, 0, 512, 512);
    const saved = this.savedPowdersPerCourtyard.get(courtyard.id);
    if (saved) this.paintCtx.putImageData(saved, 0, 0);
    this.undoStack = [];

    this.refreshPaletteUI();
    this.compositeToCourtyard(true);
    this.updateMetricsUI();
  }

  public close(keepChanges: boolean): void {
    if (!this.active) return;
    if (!keepChanges && this.currentCourtyard) {
      const saved = this.savedPowdersPerCourtyard.get(this.currentCourtyard.id);
      this.paintCtx.clearRect(0, 0, 512, 512);
      if (saved) this.paintCtx.putImageData(saved, 0, 0);
      this.compositeToCourtyard(false);
    }
    this.active = false;
    this.isPainting = false;
    this.lastPoint = null;
    this.currentCourtyard = null;
    this.domCanvas.classList.remove('drawing-mode');
    this.studioEl.classList.add('hidden');
    this.callbacks.onExit();
  }

  public updateCamera(dt: number): void {
    if (!this.active || !this.currentCourtyard) return;
    const c = this.currentCourtyard.center;
    const desired = new THREE.Vector3(c.x, c.y + 5.65, c.z + 0.02);
    this.camera.position.lerp(desired, Math.min(1, dt * 8));
    this.camera.lookAt(c.x, c.y, c.z);
  }

  public refreshPaletteUI(): void {
    for (const btn of this.colorBtns) {
      const color = btn.dataset.color as PowderColor;
      btn.classList.toggle('active', color === this.selectedColor);
      const countEl = document.getElementById(`brush-count-${color}`)!;
      if (color === 'white') {
        countEl.textContent = '∞';
        btn.disabled = false;
      } else {
        const amt = this.inventory.powders[color];
        countEl.textContent = String(amt);
        btn.disabled = amt <= 0;
      }
    }
  }

  private drawStrokeSegment(a: { x: number; y: number }, b: { x: number; y: number }): void {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);

    if (this.selectedColor !== 'white') {
      this.strokeDistanceAccum += Math.max(4, dist);
      if (this.strokeDistanceAccum >= 260) {
        this.strokeDistanceAccum -= 260;
        if (this.inventory.powders[this.selectedColor] > 0) {
          this.inventory.powders[this.selectedColor] -= 1;
          this.refreshPaletteUI();
          this.callbacks.onInventoryChange();
        }
      }
    }

    const colorHex = POWDER_HEX[this.selectedColor];
    const pointsToDraw: [{ x: number; y: number }, { x: number; y: number }][] = [];
    const cx = 256;
    const cy = 256;
    const dax = a.x - cx;
    const day = a.y - cy;
    const dbx = b.x - cx;
    const dby = b.y - cy;

    if (this.symmetryMode === 1) {
      pointsToDraw.push([a, b]);
    } else if (this.symmetryMode === 4) {
      for (const sx of [1, -1]) {
        for (const sy of [1, -1]) {
          pointsToDraw.push([
            { x: cx + dax * sx, y: cy + day * sy },
            { x: cx + dbx * sx, y: cy + dby * sy },
          ]);
        }
      }
    } else if (this.symmetryMode === 6) {
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI * 2) / 6;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        pointsToDraw.push([
          { x: cx + dax * c - day * s, y: cy + dax * s + day * c },
          { x: cx + dbx * c - dby * s, y: cy + dbx * s + dby * c },
        ]);
      }
    } else {
      for (const sx of [1, -1]) {
        for (const sy of [1, -1]) {
          pointsToDraw.push(
            [
              { x: cx + dax * sx, y: cy + day * sy },
              { x: cx + dbx * sx, y: cy + dby * sy },
            ],
            [
              { x: cx + day * sx, y: cy + dax * sy },
              { x: cx + dby * sx, y: cy + dbx * sy },
            ]
          );
        }
      }
    }

    this.paintCtx.save();
    this.paintCtx.lineCap = 'round';
    this.paintCtx.lineJoin = 'round';
    this.paintCtx.strokeStyle = colorHex;
    this.paintCtx.fillStyle = colorHex;
    this.paintCtx.lineWidth = this.brushSize;

    for (const [p1, p2] of pointsToDraw) {
      this.paintCtx.beginPath();
      this.paintCtx.moveTo(p1.x, p1.y);
      this.paintCtx.lineTo(p2.x, p2.y);
      this.paintCtx.stroke();

      for (let g = 0; g < 2; g++) {
        const jx = (Math.random() - 0.5) * this.brushSize * 1.15;
        const jy = (Math.random() - 0.5) * this.brushSize * 1.15;
        this.paintCtx.fillRect(p2.x + jx, p2.y + jy, 2, 2);
      }
    }
    this.paintCtx.restore();

    if (this.currentCourtyard && this.last3DPuffPoint) {
      const puffDist = Math.hypot(b.x - this.last3DPuffPoint.x, b.y - this.last3DPuffPoint.y);
      if (puffDist > 22) {
        this.last3DPuffPoint = b;
        for (const [, p2] of pointsToDraw) {
          this.spawn3DPowderDot(this.currentCourtyard, p2.x, p2.y, colorHex);
        }
      }
    }

    this.compositeToCourtyard(true);
    this.updateMetricsUI();
  }

  private spawn3DPowderDot(courtyard: CourtyardPad, px: number, py: number, colorHex: string): void {
    if (courtyard.powderGroup.children.length > 450) return;
    const wx = (px / 512 - 0.5) * courtyard.size;
    const wz = (py / 512 - 0.5) * courtyard.size;
    const bead = new THREE.Mesh(
      new THREE.ConeGeometry(0.032 + this.brushSize * 0.0012, 0.025, 6),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.75 })
    );
    bead.position.set(wx, 0.005, wz);
    courtyard.powderGroup.add(bead);
  }

  private compositeToCourtyard(includeGrid: boolean): void {
    if (!this.currentCourtyard) return;
    const ctx = this.currentCourtyard.canvas.getContext('2d')!;

    ctx.fillStyle = '#3f352f';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(248, 244, 232, 0.22)';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, 476, 476);

    if (includeGrid && this.showPulliGrid) {
      ctx.fillStyle = 'rgba(255, 240, 200, 0.26)';
      const margin = 72;
      const step = (512 - margin * 2) / 6;
      for (let gx = 0; gx <= 6; gx++) {
        for (let gy = 0; gy <= 6; gy++) {
          ctx.beginPath();
          ctx.arc(margin + gx * step, margin + gy * step, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const spokes = this.symmetryMode === 1 ? 4 : this.symmetryMode;
      ctx.strokeStyle = 'rgba(244, 180, 26, 0.16)';
      ctx.lineWidth = 1.5;
      for (let s = 0; s < spokes; s++) {
        const ang = (s * Math.PI * 2) / spokes;
        ctx.beginPath();
        ctx.moveTo(256, 256);
        ctx.lineTo(256 + Math.cos(ang) * 220, 256 + Math.sin(ang) * 220);
        ctx.stroke();
      }
    }

    ctx.drawImage(this.paintCanvas, 0, 0);
    this.currentCourtyard.texture.needsUpdate = true;
  }

  private undo(): void {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.paintCtx.putImageData(prev, 0, 0);
    this.compositeToCourtyard(true);
    this.updateMetricsUI();
  }

  private clearCanvas(): void {
    if (!this.currentCourtyard) return;
    this.undoStack.push(this.paintCtx.getImageData(0, 0, 512, 512));
    this.paintCtx.clearRect(0, 0, 512, 512);
    while (this.currentCourtyard.powderGroup.children.length > 0) {
      const ch = this.currentCourtyard.powderGroup.children[0] as THREE.Mesh;
      this.currentCourtyard.powderGroup.remove(ch);
      ch.geometry.dispose();
      (ch.material as THREE.Material).dispose();
    }
    this.compositeToCourtyard(true);
    this.updateMetricsUI();
  }

  public evaluateCurrentPattern(): MugguEvaluation {
    const N = 48;
    this.evalCtx.clearRect(0, 0, N, N);
    this.evalCtx.drawImage(this.paintCanvas, 0, 0, N, N);
    const data = this.evalCtx.getImageData(0, 0, N, N).data;

    const occupied = new Uint8Array(N * N);
    const colorsUsed = new Set<PowderColor>();
    let paintedCells = 0;

    const classifyColor = (r: number, g: number, b: number): PowderColor => {
      let best: PowderColor = 'white';
      let bestDist = Infinity;
      (Object.keys(POWDER_RGB) as PowderColor[]).forEach((key) => {
        const [pr, pg, pb] = POWDER_RGB[key];
        const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
        if (d < bestDist) {
          bestDist = d;
          best = key;
        }
      });
      return best;
    };

    for (let i = 0; i < N * N; i++) {
      if (data[i * 4 + 3] > 24) {
        occupied[i] = 1;
        paintedCells++;
        colorsUsed.add(classifyColor(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]));
      }
    }

    const coverageScore = Math.min(100, Math.round((paintedCells / (N * N * 0.28)) * 100));
    const colorCount = colorsUsed.size;

    if (paintedCells < 16) {
      return {
        symmetryScore: 0,
        colorCount,
        coverageScore,
        rankLabel: 'Draw More',
        speedBonusPct: 0,
        jumpBonusPct: 0,
        stringBonusPct: 0,
        spiritReward: 0,
      };
    }

    const matchInNeighborhood = (sx: number, sy: number, tx: number, ty: number): number => {
      const srcIdx = (sy * N + sx) * 4;
      let best = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nx = tx + ox;
          const ny = ty + oy;
          if (nx < 0 || nx >= N || ny < 0 || ny >= N) continue;
          const nIdx = ny * N + nx;
          if (occupied[nIdx] === 1) {
            const pIdx = nIdx * 4;
            const colorDiff =
              Math.abs(data[srcIdx] - data[pIdx]) +
              Math.abs(data[srcIdx + 1] - data[pIdx + 1]) +
              Math.abs(data[srcIdx + 2] - data[pIdx + 2]);
            const colorScore = Math.max(0.35, 1 - colorDiff / 360);
            const distPenalty = ox === 0 && oy === 0 ? 1.0 : 0.86;
            best = Math.max(best, colorScore * distPenalty);
          }
        }
      }
      return best;
    };

    const scoreTransform = (fn: (x: number, y: number) => [number, number]): number => {
      let sum = 0;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          if (occupied[y * N + x] === 1) {
            const [tx, ty] = fn(x, y);
            sum += matchInNeighborhood(x, y, tx, ty);
          }
        }
      }
      return sum / paintedCells;
    };

    const hSym = scoreTransform((x, y) => [N - 1 - x, y]);
    const vSym = scoreTransform((x, y) => [x, N - 1 - y]);
    const r90Sym = scoreTransform((x, y) => [N - 1 - y, x]);
    const r180Sym = scoreTransform((x, y) => [N - 1 - x, N - 1 - y]);

    const bilateralBest = Math.max(hSym, vSym);
    const fourFoldAvg = (hSym + vSym + r90Sym + r180Sym) / 4;
    const rawSymmetry = Math.max(bilateralBest * 0.86, fourFoldAvg * 1.05);
    const symmetryScore = Math.min(100, Math.round(rawSymmetry * 100));

    const detailFactor = Math.min(1, coverageScore / 30);
    const quality = (symmetryScore / 100) * 0.68 + (colorCount / 5) * 0.32;
    const effective = quality * detailFactor;

    let rankLabel = 'Simple Chalk';
    if (symmetryScore >= 82 && colorCount >= 4 && coverageScore >= 25) {
      rankLabel = 'Grand Mandala';
    } else if (symmetryScore >= 68 && colorCount >= 3 && coverageScore >= 20) {
      rankLabel = 'Blessed Lotus';
    } else if (symmetryScore >= 50 && colorCount >= 2 && coverageScore >= 15) {
      rankLabel = 'Festive Muggu';
    }

    return {
      symmetryScore,
      colorCount,
      coverageScore,
      rankLabel,
      speedBonusPct: Math.round(8 + effective * 37),
      jumpBonusPct: Math.round(5 + effective * 23),
      stringBonusPct: Math.round(12 + effective * 73),
      spiritReward: Math.round(22 + effective * 26),
    };
  }

  private updateMetricsUI(): void {
    const ev = this.evaluateCurrentPattern();
    this.symmetryEl.textContent = `${ev.symmetryScore}%`;
    this.colorsEl.textContent = `${ev.colorCount} / 5`;
    this.coverageEl.textContent = `${ev.coverageScore}%`;
    this.rankEl.textContent = ev.rankLabel;
  }

  private finishCourtyard(): void {
    if (!this.currentCourtyard) return;
    const ev = this.evaluateCurrentPattern();
    if (ev.coverageScore < 8) {
      this.callbacks.onToast('Draw a bit more Muggu pattern before blessing the courtyard!');
      return;
    }

    const snapshot = this.paintCtx.getImageData(0, 0, 512, 512);
    this.savedPowdersPerCourtyard.set(this.currentCourtyard.id, snapshot);
    this.compositeToCourtyard(false);

    const dataUrl = this.paintCanvas.toDataURL('image/png');
    const finishedPad = this.currentCourtyard;
    this.close(true);
    this.callbacks.onComplete(finishedPad, ev, dataUrl);
  }
}
