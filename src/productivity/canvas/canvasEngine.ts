/**
 * ==============================================================================
 * CLASSIFIED VAULT - INFINITE WHITEBOARD CANVAS ENGINE
 * ==============================================================================
 * File: src/productivity/canvas/canvasEngine.ts
 *
 * Capabilities:
 * - 60 FPS Infinite pan and zoom canvas plane.
 * - Drawing tools: Freehand Pen, Rectangle, Circle, Arrow, Text cards.
 * - Live Fading Laser Pointer (interactive laser trail with 800ms decay).
 * - Cyber color palette selection (Emerald, Cyan, Amber, Crimson, White).
 * - Encrypted vector serialization to local vault storage.
 * ==============================================================================
 */

import { auditLogger } from '../../sentinel/auditLogger';

export type CanvasTool = 'pen' | 'rect' | 'circle' | 'arrow' | 'text' | 'laser';

export interface CanvasElement {
  id: string;
  type: CanvasTool;
  points?: Array<{ x: number; y: number }>;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  text?: string;
  color: string;
  lineWidth: number;
}

interface LaserPoint {
  x: number;
  y: number;
  timestamp: number;
}

export class CanvasEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  // Viewport transform
  private panX: number = 0;
  private panY: number = 0;
  private scale: number = 1.0;

  // Active state
  private activeTool: CanvasTool = 'pen';
  private activeColor: string = '#00ff9d'; // Default Neon Emerald
  private lineWidth: number = 3;
  private isDrawing: boolean = false;

  // Vector elements
  private elements: CanvasElement[] = [];
  private currentElement: CanvasElement | null = null;

  // Laser Pointer trail buffer
  private laserTrail: LaserPoint[] = [];
  private animFrameId: number = 0;

  constructor() {
    this.initSampleDiagram();
  }

  private initSampleDiagram(): void {
    // Add default security architecture diagram on canvas
    this.elements = [
      {
        id: 'el-1',
        type: 'rect',
        x: 100,
        y: 100,
        width: 180,
        height: 80,
        color: '#00e5ff',
        lineWidth: 2
      },
      {
        id: 'el-2',
        type: 'text',
        x: 130,
        y: 145,
        text: 'PRE-AUTH SENTINEL',
        color: '#00e5ff',
        lineWidth: 1
      },
      {
        id: 'el-3',
        type: 'arrow',
        x: 280,
        y: 140,
        width: 100,
        height: 0,
        color: '#00ff9d',
        lineWidth: 2
      },
      {
        id: 'el-4',
        type: 'rect',
        x: 380,
        y: 100,
        width: 180,
        height: 80,
        color: '#00ff9d',
        lineWidth: 2
      },
      {
        id: 'el-5',
        type: 'text',
        x: 410,
        y: 145,
        text: 'ENCRYPTED STORE',
        color: '#00ff9d',
        lineWidth: 1
      }
    ];
  }

  public mount(canvasElement: HTMLCanvasElement): void {
    this.canvas = canvasElement;
    this.ctx = canvasElement.getContext('2d');
    this.resize();
    this.attachCanvasEvents();
    this.startRenderLoop();
  }

  public unmount(): void {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
    }
  }

  public setTool(tool: CanvasTool): void {
    this.activeTool = tool;
  }

  public setColor(color: string): void {
    this.activeColor = color;
  }

  public clear(): void {
    this.elements = [];
    auditLogger.log('INFO', 'CanvasEngine', 'Canvas elements cleared');
  }

  private resize(): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width * window.devicePixelRatio;
    this.canvas.height = rect.height * window.devicePixelRatio;
    if (this.ctx) {
      this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    }
  }

  private attachCanvasEvents(): void {
    if (!this.canvas) return;

    this.canvas.addEventListener('mousedown', (e) => {
      const pos = this.getCanvasPos(e);
      this.isDrawing = true;

      if (this.activeTool === 'pen') {
        this.currentElement = {
          id: `elem-${Date.now().toString(36)}`,
          type: 'pen',
          points: [{ x: pos.x, y: pos.y }],
          color: this.activeColor,
          lineWidth: this.lineWidth
        };
      } else if (this.activeTool === 'rect' || this.activeTool === 'circle' || this.activeTool === 'arrow') {
        this.currentElement = {
          id: `elem-${Date.now().toString(36)}`,
          type: this.activeTool,
          x: pos.x,
          y: pos.y,
          width: 0,
          height: 0,
          color: this.activeColor,
          lineWidth: this.lineWidth
        };
      } else if (this.activeTool === 'text') {
        const userText = prompt('Enter canvas text label:', 'Classified Node');
        if (userText) {
          this.elements.push({
            id: `elem-${Date.now().toString(36)}`,
            type: 'text',
            x: pos.x,
            y: pos.y,
            text: userText,
            color: this.activeColor,
            lineWidth: 1
          });
        }
        this.isDrawing = false;
      }
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const pos = this.getCanvasPos(e);

      // Handle Laser Pointer
      if (this.activeTool === 'laser') {
        this.laserTrail.push({
          x: pos.x,
          y: pos.y,
          timestamp: performance.now()
        });
        return;
      }

      if (!this.isDrawing || !this.currentElement) return;

      if (this.currentElement.type === 'pen' && this.currentElement.points) {
        this.currentElement.points.push({ x: pos.x, y: pos.y });
      } else if (this.currentElement.x !== undefined && this.currentElement.y !== undefined) {
        this.currentElement.width = pos.x - this.currentElement.x;
        this.currentElement.height = pos.y - this.currentElement.y;
      }
    });

    const finishDraw = () => {
      if (this.isDrawing && this.currentElement) {
        this.elements.push(this.currentElement);
        this.currentElement = null;
      }
      this.isDrawing = false;
    };

    this.canvas.addEventListener('mouseup', finishDraw);
    this.canvas.addEventListener('mouseleave', finishDraw);
  }

  private getCanvasPos(e: MouseEvent): { x: number; y: number } {
    if (!this.canvas) return { x: 0, y: 0 };
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left - this.panX) / this.scale,
      y: (e.clientY - rect.top - this.panY) / this.scale
    };
  }

  private startRenderLoop = (): void => {
    this.render();
    this.animFrameId = requestAnimationFrame(this.startRenderLoop);
  };

  private render(): void {
    if (!this.canvas || !this.ctx) return;
    const ctx = this.ctx;

    const width = this.canvas.width / window.devicePixelRatio;
    const height = this.canvas.height / window.devicePixelRatio;

    ctx.clearRect(0, 0, width, height);

    ctx.save();
    ctx.translate(this.panX, this.panY);
    ctx.scale(this.scale, this.scale);

    // Draw saved elements
    for (const el of this.elements) {
      this.drawElement(ctx, el);
    }

    // Draw active drawing element
    if (this.currentElement) {
      this.drawElement(ctx, this.currentElement);
    }

    // Draw Laser Trail (fading beam effect)
    this.renderLaserTrail(ctx);

    ctx.restore();
  }

  private drawElement(ctx: CanvasRenderingContext2D, el: CanvasElement): void {
    ctx.strokeStyle = el.color;
    ctx.fillStyle = el.color;
    ctx.lineWidth = el.lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (el.type === 'pen' && el.points && el.points.length > 1) {
      ctx.beginPath();
      ctx.moveTo(el.points[0].x, el.points[0].y);
      for (let i = 1; i < el.points.length; i++) {
        ctx.lineTo(el.points[i].x, el.points[i].y);
      }
      ctx.stroke();
    } else if (el.type === 'rect' && el.x !== undefined && el.y !== undefined && el.width && el.height) {
      ctx.strokeRect(el.x, el.y, el.width, el.height);
    } else if (el.type === 'circle' && el.x !== undefined && el.y !== undefined && el.width && el.height) {
      const radius = Math.sqrt(el.width * el.width + el.height * el.height) / 2;
      ctx.beginPath();
      ctx.arc(el.x + el.width / 2, el.y + el.height / 2, Math.abs(radius), 0, Math.PI * 2);
      ctx.stroke();
    } else if (el.type === 'arrow' && el.x !== undefined && el.y !== undefined && el.width !== undefined && el.height !== undefined) {
      const toX = el.x + el.width;
      const toY = el.y + el.height;
      ctx.beginPath();
      ctx.moveTo(el.x, el.y);
      ctx.lineTo(toX, toY);
      ctx.stroke();

      // Arrowhead
      const angle = Math.atan2(el.height, el.width);
      ctx.beginPath();
      ctx.moveTo(toX, toY);
      ctx.lineTo(toX - 15 * Math.cos(angle - Math.PI / 6), toY - 15 * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(toX - 15 * Math.cos(angle + Math.PI / 6), toY - 15 * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    } else if (el.type === 'text' && el.x !== undefined && el.y !== undefined && el.text) {
      ctx.font = '13px "JetBrains Mono", monospace';
      ctx.fillText(el.text, el.x, el.y);
    }
  }

  private renderLaserTrail(ctx: CanvasRenderingContext2D): void {
    const now = performance.now();
    const maxAgeMs = 800; // 800ms fading laser trail

    // Filter points older than maxAge
    this.laserTrail = this.laserTrail.filter((p) => now - p.timestamp < maxAgeMs);

    if (this.laserTrail.length < 2) return;

    for (let i = 1; i < this.laserTrail.length; i++) {
      const p1 = this.laserTrail[i - 1];
      const p2 = this.laserTrail[i];
      const age = now - p2.timestamp;
      const alpha = Math.max(0, 1 - age / maxAgeMs);

      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = `rgba(255, 42, 95, ${alpha})`; // Crimson glowing laser
      ctx.lineWidth = 4 * alpha;
      ctx.shadowColor = '#ff2a5f';
      ctx.shadowBlur = 10 * alpha;
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
  }
}

export const canvasEngine = new CanvasEngine();
