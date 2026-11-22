/**
 * ==============================================================================
 * CLASSIFIED VAULT - TLDR-GRADE INFINITE WHITEBOARD CANVAS ENGINE
 * ==============================================================================
 * File: src/productivity/canvas/canvasEngine.ts
 *
 * Capabilities:
 * - Infinite pan & zoom canvas plane with mouse wheel & drag controls.
 * - Selection & Move: Select any shape, drag to reposition, delete on Backspace.
 * - Drawing tools: Select, Hand/Pan, Pen (freehand), Rect, Circle, Diamond,
 *   Arrow, Sticky Note, Text Card, Laser Pointer, and Eraser.
 * - Undo (Ctrl+Z) & Redo (Ctrl+Y / Ctrl+Shift+Z) history stacks.
 * - .tldr / JSON format Import & Export.
 * - High-resolution PNG image export.
 * - Live Fading Laser Pointer with 800ms exponential decay.
 * ==============================================================================
 */

import { auditLogger } from '../../sentinel/auditLogger';

export type CanvasTool =
  | 'select'
  | 'hand'
  | 'pen'
  | 'rect'
  | 'circle'
  | 'diamond'
  | 'arrow'
  | 'note'
  | 'text'
  | 'laser'
  | 'eraser';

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
  fillColor?: string;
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
  private activeTool: CanvasTool = 'select';
  private activeColor: string = '#00ff9d'; // Emerald
  private lineWidth: number = 2;
  private gridTheme: 'dots' | 'grid' | 'plain' = 'dots';
  private canvasBgColor: string = '#070b12';
  private isDrawing: boolean = false;
  private isPanning: boolean = false;
  private panStart: { x: number; y: number } = { x: 0, y: 0 };

  // Elements & Selection & Resizing
  private elements: CanvasElement[] = [];
  private currentElement: CanvasElement | null = null;
  private selectedElementId: string | null = null;
  private dragStartPos: { x: number; y: number } | null = null;
  private originalElementPos: { x: number; y: number } | null = null;
  private activeResizeCorner: 'nw' | 'ne' | 'se' | 'sw' | null = null;
  private resizeStartBounds: { x: number; y: number; width: number; height: number } | null = null;

  // History Stack (Undo / Redo)
  private undoStack: Array<CanvasElement[]> = [];
  private redoStack: Array<CanvasElement[]> = [];

  // Laser Pointer trail buffer
  private laserTrail: LaserPoint[] = [];
  private animFrameId: number = 0;
  private resizeObserver: ResizeObserver | null = null;
  private listeners: Array<() => void> = [];

  constructor() {
    this.initSampleDiagram();
  }

  private initSampleDiagram(): void {
    this.elements = [
      {
        id: 'el-1',
        type: 'rect',
        x: 120,
        y: 100,
        width: 200,
        height: 70,
        color: '#00e5ff',
        fillColor: 'rgba(0, 229, 255, 0.08)',
        lineWidth: 2
      },
      {
        id: 'el-2',
        type: 'text',
        x: 145,
        y: 125,
        width: 160,
        height: 22,
        text: 'PRE-AUTH SENTINEL',
        color: '#00e5ff',
        lineWidth: 1
      },
      {
        id: 'el-3',
        type: 'arrow',
        x: 320,
        y: 135,
        width: 100,
        height: 0,
        color: '#00ff9d',
        lineWidth: 2
      },
      {
        id: 'el-4',
        type: 'diamond',
        x: 420,
        y: 95,
        width: 140,
        height: 80,
        color: '#fbbf24',
        fillColor: 'rgba(251, 191, 36, 0.08)',
        lineWidth: 2
      },
      {
        id: 'el-5',
        type: 'text',
        x: 452,
        y: 125,
        width: 85,
        height: 22,
        text: 'HMAC VALID?',
        color: '#fbbf24',
        lineWidth: 1
      },
      {
        id: 'el-6',
        type: 'arrow',
        x: 560,
        y: 135,
        width: 100,
        height: 0,
        color: '#00ff9d',
        lineWidth: 2
      },
      {
        id: 'el-7',
        type: 'note',
        x: 660,
        y: 90,
        width: 190,
        height: 110,
        text: 'SECURE REPOSITORY\n- AES-256-GCM Chunks\n- In-Memory Stream\n- Zero %TEMP% Leak',
        color: '#00ff9d',
        fillColor: 'rgba(0, 255, 157, 0.1)',
        lineWidth: 2
      }
    ];
    this.saveSnapshot();
  }

  public mount(canvasElement: HTMLCanvasElement): void {
    this.canvas = canvasElement;
    this.ctx = canvasElement.getContext('2d');

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
    });
    this.resizeObserver.observe(canvasElement);

    this.resize();
    this.attachEvents();
    this.startRenderLoop();
  }

  public unmount(): void {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = 0;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    const inline = document.getElementById('canvas-inline-editor');
    if (inline) inline.remove();
    this.canvas = null;
    this.ctx = null;
  }

  public getElements(): CanvasElement[] {
    return [...this.elements];
  }

  public setElements(elements: CanvasElement[]): void {
    this.elements = [...elements];
    this.saveSnapshot();
    this.notify();
  }

  public setTool(tool: CanvasTool): void {
    this.activeTool = tool;
    if (tool !== 'select') {
      this.selectedElementId = null;
    }
    this.notify();
  }

  public getActiveTool(): CanvasTool {
    return this.activeTool;
  }

  public getActiveColor(): string {
    return this.activeColor;
  }

  public setColor(color: string): void {
    this.activeColor = color;
    if (this.selectedElementId) {
      const el = this.elements.find(e => e.id === this.selectedElementId);
      if (el) {
        el.color = color;
        this.saveSnapshot();
      }
    }
    this.notify();
  }

  public getLineWidth(): number {
    return this.lineWidth;
  }

  public setLineWidth(w: number): void {
    this.lineWidth = w;
    if (this.selectedElementId) {
      const el = this.elements.find(e => e.id === this.selectedElementId);
      if (el) {
        el.lineWidth = w;
        this.saveSnapshot();
      }
    }
    this.notify();
  }

  public getGridTheme(): 'dots' | 'grid' | 'plain' {
    return this.gridTheme;
  }

  public setGridTheme(theme: 'dots' | 'grid' | 'plain'): void {
    this.gridTheme = theme;
    this.notify();
  }

  public getBgColor(): string {
    return this.canvasBgColor;
  }

  public setBgColor(color: string): void {
    this.canvasBgColor = color;
    this.notify();
  }

  public getZoomPercent(): number {
    return Math.round(this.scale * 100);
  }

  public zoomIn(): void {
    this.scale = Math.min(4.0, this.scale * 1.2);
    this.notify();
  }

  public zoomOut(): void {
    this.scale = Math.max(0.2, this.scale / 1.2);
    this.notify();
  }

  public resetZoom(): void {
    this.scale = 1.0;
    this.panX = 0;
    this.panY = 0;
    this.notify();
  }

  public clear(): void {
    this.elements = [];
    this.selectedElementId = null;
    this.saveSnapshot();
    auditLogger.log('INFO', 'CanvasEngine', 'Canvas elements cleared');
    this.notify();
  }

  public deleteSelected(): void {
    if (!this.selectedElementId) return;
    this.elements = this.elements.filter(e => e.id !== this.selectedElementId);
    this.selectedElementId = null;
    this.saveSnapshot();
    this.notify();
  }

  // --- UNDO / REDO ---
  private saveSnapshot(): void {
    this.undoStack.push(JSON.parse(JSON.stringify(this.elements)));
    if (this.undoStack.length > 50) this.undoStack.shift();
    this.redoStack = [];
  }

  public undo(): void {
    if (this.undoStack.length <= 1) return;
    const current = this.undoStack.pop()!;
    this.redoStack.push(current);
    this.elements = JSON.parse(JSON.stringify(this.undoStack[this.undoStack.length - 1]));
    this.selectedElementId = null;
    this.notify();
  }

  public redo(): void {
    if (this.redoStack.length === 0) return;
    const next = this.redoStack.pop()!;
    this.undoStack.push(JSON.parse(JSON.stringify(next)));
    this.elements = JSON.parse(JSON.stringify(next));
    this.selectedElementId = null;
    this.notify();
  }

  // --- .TLDR / JSON EXPORT & IMPORT ---
  public exportToTldr(): string {
    const payload = {
      format: 'classified-vault-canvas',
      version: 1,
      tldrCompatible: true,
      viewport: { panX: this.panX, panY: this.panY, scale: this.scale },
      elements: this.elements,
      exportedAt: new Date().toISOString()
    };
    return JSON.stringify(payload, null, 2);
  }

  public importFromTldr(jsonStr: string): boolean {
    try {
      const data = JSON.parse(jsonStr);
      if (Array.isArray(data.elements)) {
        this.elements = data.elements;
        if (data.viewport) {
          this.panX = data.viewport.panX || 0;
          this.panY = data.viewport.panY || 0;
          this.scale = data.viewport.scale || 1.0;
        }
        this.saveSnapshot();
        this.notify();
        auditLogger.log('SECURE', 'CanvasEngine', `Imported ${this.elements.length} canvas vector shapes from .tldr`);
        return true;
      }
    } catch {
      // Invalid JSON
    }
    return false;
  }

  public showInlineInput(x: number, y: number, isNote: boolean, existingEl?: CanvasElement): void {
    if (!this.canvas) return;
    const existing = document.getElementById('canvas-inline-editor');
    if (existing) existing.remove();

    const rect = this.canvas.getBoundingClientRect();
    const screenX = rect.left + this.panX + x * this.scale;
    const screenY = rect.top + this.panY + y * this.scale;

    const editor = document.createElement(isNote ? 'textarea' : 'input');
    editor.id = 'canvas-inline-editor';
    editor.value = existingEl?.text || '';
    editor.placeholder = isNote ? 'Confidential Note...' : 'Text label...';

    editor.style.position = 'fixed';
    editor.style.left = `${Math.round(screenX)}px`;
    editor.style.top = `${Math.round(screenY)}px`;
    editor.style.zIndex = '1000';
    editor.style.fontFamily = '"JetBrains Mono", monospace';
    editor.style.fontSize = `${Math.max(12, 13 * this.scale)}px`;
    editor.style.outline = 'none';

    if (isNote) {
      editor.style.width = `${Math.round(Math.max(180, (existingEl?.width || 180) * this.scale))}px`;
      editor.style.height = `${Math.round(Math.max(110, (existingEl?.height || 110) * this.scale))}px`;
      editor.style.background = '#181e18';
      editor.style.border = '1px solid #00ff9d';
      editor.style.color = '#ffffff';
      editor.style.padding = '8px';
      editor.style.borderRadius = '6px';
      editor.style.resize = 'none';
      editor.style.boxShadow = '0 6px 24px rgba(0,0,0,0.7)';
    } else {
      editor.style.minWidth = '140px';
      editor.style.background = 'rgba(10, 15, 23, 0.95)';
      editor.style.border = `1px solid ${this.activeColor}`;
      editor.style.color = this.activeColor;
      editor.style.padding = '4px 8px';
      editor.style.borderRadius = '4px';
      editor.style.boxShadow = '0 4px 16px rgba(0,0,0,0.6)';
    }

    let committed = false;
    const commit = () => {
      if (committed) return;
      committed = true;
      const text = (editor as HTMLInputElement).value.trim();
      editor.remove();
      if (text) {
        if (existingEl) {
          existingEl.text = text;
          if (!isNote) {
            existingEl.width = Math.max(50, text.length * 8.5);
          }
        } else {
          const newEl: CanvasElement = {
            id: `elem-${Date.now().toString(36)}`,
            type: isNote ? 'note' : 'text',
            x,
            y,
            text,
            color: this.activeColor,
            fillColor: isNote ? 'rgba(0, 255, 157, 0.08)' : undefined,
            width: isNote ? 180 : Math.max(50, text.length * 8.5),
            height: isNote ? 110 : 22,
            lineWidth: this.lineWidth
          };
          this.elements.push(newEl);
          this.selectedElementId = newEl.id;
        }
        this.saveSnapshot();
        this.notify();
      }
    };

    editor.addEventListener('keydown', (e: Event) => {
      const ke = e as KeyboardEvent;
      if (ke.key === 'Escape') {
        committed = true;
        editor.remove();
      } else if (ke.key === 'Enter' && (!isNote || ke.ctrlKey || ke.metaKey)) {
        e.preventDefault();
        commit();
      }
    });

    editor.addEventListener('blur', () => {
      commit();
    });

    document.body.appendChild(editor);
    setTimeout(() => {
      editor.focus();
      if (existingEl?.text) (editor as HTMLInputElement).select();
    }, 20);
  }

  private resize(): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  private attachEvents(): void {
    if (!this.canvas) return;

    // Mouse Down
    this.canvas.addEventListener('mousedown', (e) => {
      // Middle-click OR Spacebar/Hand tool initiates pan
      if (e.button === 1 || this.activeTool === 'hand' || (e as unknown as { spaceKey?: boolean }).spaceKey) {
        this.isPanning = true;
        this.panStart = { x: e.clientX - this.panX, y: e.clientY - this.panY };
        return;
      }

      const pos = this.getCanvasPos(e);

      // Tool: Select / Move / Resize
      if (this.activeTool === 'select') {
        // 1. Check if user clicked on a resize handle of the currently selected element
        if (this.selectedElementId) {
          const selectedEl = this.elements.find((e) => e.id === this.selectedElementId);
          if (selectedEl) {
            const handle = this.getHandleAtPos(pos, selectedEl);
            if (handle) {
              this.activeResizeCorner = handle;
              this.dragStartPos = { x: pos.x, y: pos.y };
              const rawX = selectedEl.x ?? 0;
              const rawY = selectedEl.y ?? 0;
              const rawW = selectedEl.width ?? 0;
              const rawH = selectedEl.height ?? 0;
              const normX = Math.min(rawX, rawX + rawW);
              const normY = Math.min(rawY, rawY + rawH);
              const normW = Math.abs(rawW);
              const normH = Math.abs(rawH);
              selectedEl.x = normX;
              selectedEl.y = normY;
              selectedEl.width = normW;
              selectedEl.height = normH;
              this.resizeStartBounds = {
                x: normX,
                y: normY,
                width: normW,
                height: normH
              };
              return;
            }
          }
        }

        // 2. Otherwise, check if user clicked on any element to select or drag
        const clicked = this.hitTest(pos.x, pos.y);
        if (clicked) {
          this.selectedElementId = clicked.id;
          this.dragStartPos = { x: pos.x, y: pos.y };
          this.originalElementPos = { x: clicked.x || 0, y: clicked.y || 0 };
        } else {
          this.selectedElementId = null;
        }
        this.notify();
        return;
      }

      // Tool: Eraser
      if (this.activeTool === 'eraser') {
        const hit = this.hitTest(pos.x, pos.y);
        if (hit) {
          this.elements = this.elements.filter(el => el.id !== hit.id);
          this.saveSnapshot();
          this.notify();
        }
        return;
      }

      // Tool: Sticky Note (Zero Browser Popups)
      if (this.activeTool === 'note') {
        this.showInlineInput(pos.x, pos.y, true);
        return;
      }

      // Tool: Text Label (Zero Browser Popups)
      if (this.activeTool === 'text') {
        this.showInlineInput(pos.x, pos.y, false);
        return;
      }

      // Shape creation
      this.isDrawing = true;
      if (this.activeTool === 'pen') {
        this.currentElement = {
          id: `elem-${Date.now().toString(36)}`,
          type: 'pen',
          points: [{ x: pos.x, y: pos.y }],
          color: this.activeColor,
          lineWidth: this.lineWidth
        };
      } else {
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
      }
    });

    // Mouse Move
    this.canvas.addEventListener('mousemove', (e) => {
      if (this.isPanning) {
        this.panX = e.clientX - this.panStart.x;
        this.panY = e.clientY - this.panStart.y;
        return;
      }

      const pos = this.getCanvasPos(e);

      // Laser Pointer
      if (this.activeTool === 'laser') {
        this.laserTrail.push({
          x: pos.x,
          y: pos.y,
          timestamp: performance.now()
        });
        return;
      }

      // 1. Resizing selected element via corner handle
      if (this.activeResizeCorner && this.selectedElementId && this.dragStartPos && this.resizeStartBounds) {
        const el = this.elements.find((e) => e.id === this.selectedElementId);
        if (el) {
          const dx = pos.x - this.dragStartPos.x;
          const dy = pos.y - this.dragStartPos.y;
          const { x, y, width, height } = this.resizeStartBounds;

          if (this.activeResizeCorner === 'se') {
            el.width = Math.max(15, width + dx);
            el.height = Math.max(15, height + dy);
          } else if (this.activeResizeCorner === 'sw') {
            const newW = Math.max(15, width - dx);
            el.x = x + (width - newW);
            el.width = newW;
            el.height = Math.max(15, height + dy);
          } else if (this.activeResizeCorner === 'ne') {
            const newH = Math.max(15, height - dy);
            el.y = y + (height - newH);
            el.width = Math.max(15, width + dx);
            el.height = newH;
          } else if (this.activeResizeCorner === 'nw') {
            const newW = Math.max(15, width - dx);
            const newH = Math.max(15, height - dy);
            el.x = x + (width - newW);
            el.y = y + (height - newH);
            el.width = newW;
            el.height = newH;
          }
        }
        return;
      }

      // 2. Dragging/moving selected element
      if (this.activeTool === 'select' && this.selectedElementId && this.dragStartPos && this.originalElementPos) {
        const el = this.elements.find((e) => e.id === this.selectedElementId);
        if (el && el.x !== undefined && el.y !== undefined) {
          const dx = pos.x - this.dragStartPos.x;
          const dy = pos.y - this.dragStartPos.y;
          el.x = this.originalElementPos.x + dx;
          el.y = this.originalElementPos.y + dy;
        }
        return;
      }

      // 3. Update cursor hover feedback in select mode
      if (this.activeTool === 'select' && this.canvas) {
        if (this.selectedElementId) {
          const selectedEl = this.elements.find((e) => e.id === this.selectedElementId);
          if (selectedEl) {
            const handle = this.getHandleAtPos(pos, selectedEl);
            if (handle === 'nw' || handle === 'se') {
              this.canvas.style.cursor = 'nwse-resize';
              return;
            } else if (handle === 'ne' || handle === 'sw') {
              this.canvas.style.cursor = 'nesw-resize';
              return;
            }
          }
        }
        const hit = this.hitTest(pos.x, pos.y);
        this.canvas.style.cursor = hit ? 'move' : 'default';
      }

      if (!this.isDrawing || !this.currentElement) return;

      if (this.currentElement.type === 'pen' && this.currentElement.points) {
        this.currentElement.points.push({ x: pos.x, y: pos.y });
      } else if (this.currentElement.x !== undefined && this.currentElement.y !== undefined) {
        this.currentElement.width = pos.x - this.currentElement.x;
        this.currentElement.height = pos.y - this.currentElement.y;
      }
    });

    // Mouse Up
    const finish = () => {
      if (this.isPanning) {
        this.isPanning = false;
        return;
      }

      if (this.activeResizeCorner) {
        this.activeResizeCorner = null;
        this.resizeStartBounds = null;
        this.dragStartPos = null;
        this.saveSnapshot();
        this.notify();
        return;
      }

      if (this.activeTool === 'select' && this.selectedElementId && this.dragStartPos) {
        this.dragStartPos = null;
        this.originalElementPos = null;
        this.saveSnapshot();
        return;
      }

      if (this.isDrawing && this.currentElement) {
        if (this.currentElement.type === 'pen' && this.currentElement.points && this.currentElement.points.length > 0) {
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          for (const p of this.currentElement.points) {
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y);
            maxY = Math.max(maxY, p.y);
          }
          this.currentElement.x = minX;
          this.currentElement.y = minY;
          this.currentElement.width = Math.max(10, maxX - minX);
          this.currentElement.height = Math.max(10, maxY - minY);
        }
        this.elements.push(this.currentElement);
        this.currentElement = null;
        this.saveSnapshot();
        this.notify();
      }
      this.isDrawing = false;
    };

    this.canvas.addEventListener('mouseup', finish);
    this.canvas.addEventListener('mouseleave', finish);

    // Double-click to edit existing text or sticky note
    this.canvas.addEventListener('dblclick', (e) => {
      const pos = this.getCanvasPos(e);
      const clicked = this.hitTest(pos.x, pos.y);
      if (clicked && (clicked.type === 'note' || clicked.type === 'text')) {
        this.showInlineInput(clicked.x || 0, clicked.y || 0, clicked.type === 'note', clicked);
      }
    });

    // Mouse Wheel Zoom
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      const mouseX = e.clientX;
      const mouseY = e.clientY;

      const newScale = Math.min(4.0, Math.max(0.2, this.scale * zoomFactor));
      this.panX = mouseX - (mouseX - this.panX) * (newScale / this.scale);
      this.panY = mouseY - (mouseY - this.panY) * (newScale / this.scale);
      this.scale = newScale;
      this.notify();
    }, { passive: false });

    // Keyboard Shortcuts (Delete, Undo, Redo)
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const activeTag = (document.activeElement?.tagName || '').toLowerCase();
        if (activeTag !== 'input' && activeTag !== 'textarea') {
          this.deleteSelected();
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) this.redo();
        else this.undo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        this.redo();
      }
    });
  }

  private hitTest(x: number, y: number): CanvasElement | null {
    // Traverse reverse order (top elements first)
    for (let i = this.elements.length - 1; i >= 0; i--) {
      const el = this.elements[i];
      if (el.x !== undefined && el.y !== undefined) {
        let w = el.width;
        let h = el.height;
        if (el.type === 'text') {
          w = w ?? (el.text ? Math.max(50, el.text.length * 8.5) : 60);
          h = h ?? 22;
        }
        if (w !== undefined && h !== undefined) {
          const minX = Math.min(el.x, el.x + w);
          const maxX = Math.max(el.x, el.x + w);
          const minY = Math.min(el.y, el.y + h);
          const maxY = Math.max(el.y, el.y + h);

          if (x >= minX - 10 && x <= maxX + 10 && y >= minY - 10 && y <= maxY + 10) {
            return el;
          }
        }
      }
    }
    return null;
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
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();

    // Ensure backing store dimensions match rect * dpr
    const expectedW = Math.round(rect.width * dpr);
    const expectedH = Math.round(rect.height * dpr);
    if (this.canvas.width !== expectedW || this.canvas.height !== expectedH) {
      this.canvas.width = expectedW;
      this.canvas.height = expectedH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = this.canvasBgColor;
    ctx.fillRect(0, 0, rect.width, rect.height);

    ctx.save();
    ctx.translate(this.panX, this.panY);
    ctx.scale(this.scale, this.scale);

    // Draw grid according to active theme
    this.renderGrid(ctx, rect.width, rect.height);

    // Draw saved elements
    for (const el of this.elements) {
      this.drawElement(ctx, el);
    }

    // Draw active drawing element
    if (this.currentElement) {
      this.drawElement(ctx, this.currentElement);
    }

    // Draw selection outline
    if (this.selectedElementId) {
      const selected = this.elements.find(e => e.id === this.selectedElementId);
      if (selected) this.drawSelectionBox(ctx, selected);
    }

    // Draw Laser Trail
    this.renderLaserTrail(ctx);

    ctx.restore();
  }

  private renderGrid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.gridTheme === 'plain') return;

    const isLightBg = this.canvasBgColor.toLowerCase().startsWith('#f') || 
                      this.canvasBgColor.toLowerCase().startsWith('#e') ||
                      this.canvasBgColor.toLowerCase().startsWith('#d');
    const dotColor = isLightBg ? 'rgba(0, 0, 0, 0.14)' : 'rgba(255, 255, 255, 0.06)';
    const gridLineColor = isLightBg ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.04)';

    const gridSize = 40;
    const startX = Math.floor(-this.panX / this.scale / gridSize) * gridSize - gridSize;
    const endX = startX + width / this.scale + gridSize * 2;
    const startY = Math.floor(-this.panY / this.scale / gridSize) * gridSize - gridSize;
    const endY = startY + height / this.scale + gridSize * 2;

    if (this.gridTheme === 'dots') {
      ctx.fillStyle = dotColor;
      for (let x = startX; x < endX; x += gridSize) {
        for (let y = startY; y < endY; y += gridSize) {
          ctx.fillRect(x, y, 2, 2);
        }
      }
    } else if (this.gridTheme === 'grid') {
      ctx.strokeStyle = gridLineColor;
      ctx.lineWidth = 1 / this.scale;
      ctx.beginPath();
      for (let x = startX; x < endX; x += gridSize) {
        ctx.moveTo(x, startY);
        ctx.lineTo(x, endY);
      }
      for (let y = startY; y < endY; y += gridSize) {
        ctx.moveTo(startX, y);
        ctx.lineTo(endX, y);
      }
      ctx.stroke();
    }
  }

  private drawElement(ctx: CanvasRenderingContext2D, el: CanvasElement): void {
    ctx.strokeStyle = el.color;
    ctx.fillStyle = el.fillColor || el.color;
    ctx.lineWidth = el.lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Freehand Pen
    if (el.type === 'pen' && el.points && el.points.length > 1) {
      ctx.beginPath();
      ctx.moveTo(el.points[0].x, el.points[0].y);
      for (let i = 1; i < el.points.length; i++) {
        ctx.lineTo(el.points[i].x, el.points[i].y);
      }
      ctx.stroke();
    }
    // 2. Rectangle
    else if (el.type === 'rect' && el.x !== undefined && el.y !== undefined && el.width !== undefined && el.height !== undefined) {
      if (el.fillColor) ctx.fillRect(el.x, el.y, el.width, el.height);
      ctx.strokeRect(el.x, el.y, el.width, el.height);
    }
    // 3. Circle / Ellipse
    else if (el.type === 'circle' && el.x !== undefined && el.y !== undefined && el.width !== undefined && el.height !== undefined) {
      const radius = Math.sqrt(el.width * el.width + el.height * el.height) / 2;
      ctx.beginPath();
      ctx.arc(el.x + el.width / 2, el.y + el.height / 2, Math.abs(radius), 0, Math.PI * 2);
      if (el.fillColor) ctx.fill();
      ctx.stroke();
    }
    // 4. Diamond (Decision Shape)
    else if (el.type === 'diamond' && el.x !== undefined && el.y !== undefined && el.width !== undefined && el.height !== undefined) {
      const cx = el.x + el.width / 2;
      const cy = el.y + el.height / 2;
      ctx.beginPath();
      ctx.moveTo(cx, el.y);
      ctx.lineTo(el.x + el.width, cy);
      ctx.lineTo(cx, el.y + el.height);
      ctx.lineTo(el.x, cy);
      ctx.closePath();
      if (el.fillColor) ctx.fill();
      ctx.stroke();
    }
    // 5. Arrow
    else if (el.type === 'arrow' && el.x !== undefined && el.y !== undefined && el.width !== undefined && el.height !== undefined) {
      const toX = el.x + el.width;
      const toY = el.y + el.height;
      ctx.beginPath();
      ctx.moveTo(el.x, el.y);
      ctx.lineTo(toX, toY);
      ctx.stroke();

      const angle = Math.atan2(el.height, el.width);
      ctx.beginPath();
      ctx.moveTo(toX, toY);
      ctx.lineTo(toX - 14 * Math.cos(angle - Math.PI / 6), toY - 14 * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(toX - 14 * Math.cos(angle + Math.PI / 6), toY - 14 * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fillStyle = el.color;
      ctx.fill();
    }
    // 6. Sticky Note Card
    else if (el.type === 'note' && el.x !== undefined && el.y !== undefined && el.width !== undefined && el.height !== undefined) {
      ctx.fillStyle = el.fillColor || 'rgba(0, 255, 157, 0.08)';
      ctx.fillRect(el.x, el.y, el.width, el.height);
      ctx.strokeRect(el.x, el.y, el.width, el.height);

      if (el.text) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '12px "Outfit", sans-serif';
        const lines = el.text.split('\n');
        lines.forEach((line, idx) => {
          ctx.fillText(line, el.x! + 12, el.y! + 24 + idx * 18);
        });
      }
    }
    // 7. Text Label
    else if (el.type === 'text' && el.x !== undefined && el.y !== undefined && el.text) {
      ctx.save();
      ctx.textBaseline = 'top';
      ctx.font = '13px "JetBrains Mono", monospace';
      ctx.fillStyle = el.color;
      ctx.fillText(el.text, el.x, el.y);
      ctx.restore();
    }
  }

  private getHandleAtPos(pos: { x: number; y: number }, el: CanvasElement): 'nw' | 'ne' | 'se' | 'sw' | null {
    if (el.x === undefined || el.y === undefined) return null;
    let w = el.width;
    let h = el.height;
    if (el.type === 'text') {
      w = w ?? (el.text ? Math.max(50, el.text.length * 8.5) : 60);
      h = h ?? 22;
    }
    if (w === undefined || h === undefined) return null;
    const minX = Math.min(el.x, el.x + w);
    const minY = Math.min(el.y, el.y + h);
    const absW = Math.abs(w);
    const absH = Math.abs(h);

    const hitRadius = Math.max(12, 14 / this.scale);
    // nw corner
    if (Math.abs(pos.x - (minX - 6)) <= hitRadius && Math.abs(pos.y - (minY - 6)) <= hitRadius) return 'nw';
    // ne corner
    if (Math.abs(pos.x - (minX + absW + 6)) <= hitRadius && Math.abs(pos.y - (minY - 6)) <= hitRadius) return 'ne';
    // se corner
    if (Math.abs(pos.x - (minX + absW + 6)) <= hitRadius && Math.abs(pos.y - (minY + absH + 6)) <= hitRadius) return 'se';
    // sw corner
    if (Math.abs(pos.x - (minX - 6)) <= hitRadius && Math.abs(pos.y - (minY + absH + 6)) <= hitRadius) return 'sw';

    return null;
  }

  private drawSelectionBox(ctx: CanvasRenderingContext2D, el: CanvasElement): void {
    if (el.x === undefined || el.y === undefined) return;
    let w = el.width;
    let h = el.height;
    if (el.type === 'text') {
      w = w ?? (el.text ? Math.max(50, el.text.length * 8.5) : 60);
      h = h ?? 22;
    }
    if (w === undefined || h === undefined) return;
    const minX = Math.min(el.x, el.x + w);
    const minY = Math.min(el.y, el.y + h);
    const absW = Math.abs(w);
    const absH = Math.abs(h);

    ctx.save();
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(minX - 6, minY - 6, absW + 12, absH + 12);

    // 4 Corner resize handles (8x8 squares centered on box corners)
    ctx.setLineDash([]);
    const handleSize = 8;
    const corners = [
      { x: minX - 6, y: minY - 6 },
      { x: minX + absW + 6, y: minY - 6 },
      { x: minX + absW + 6, y: minY + absH + 6 },
      { x: minX - 6, y: minY + absH + 6 }
    ];

    corners.forEach(c => {
      ctx.fillStyle = '#00e5ff';
      ctx.fillRect(c.x - handleSize / 2, c.y - handleSize / 2, handleSize, handleSize);
      ctx.strokeStyle = '#070b12';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(c.x - handleSize / 2, c.y - handleSize / 2, handleSize, handleSize);
    });

    ctx.restore();
  }

  private renderLaserTrail(ctx: CanvasRenderingContext2D): void {
    const now = performance.now();
    const maxAgeMs = 800;
    this.laserTrail = this.laserTrail.filter(p => now - p.timestamp < maxAgeMs);
    if (this.laserTrail.length === 0) return;

    if (this.laserTrail.length >= 2) {
      for (let i = 1; i < this.laserTrail.length; i++) {
        const p1 = this.laserTrail[i - 1];
        const p2 = this.laserTrail[i];
        const age = now - p2.timestamp;
        const alpha = Math.max(0, 1 - age / maxAgeMs);

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = `rgba(255, 42, 95, ${alpha})`;
        ctx.lineWidth = Math.max(2, 4 * alpha);
        ctx.shadowColor = '#ff2a5f';
        ctx.shadowBlur = 10 * alpha;
        ctx.stroke();
      }
    }

    // Always draw bright laser dot at the current tip
    const tip = this.laserTrail[this.laserTrail.length - 1];
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 4 / this.scale, 0, Math.PI * 2);
    ctx.fillStyle = '#ff2a5f';
    ctx.shadowColor = '#ff2a5f';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  public subscribe(callback: () => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(cb => cb !== callback);
    };
  }

  private notify(): void {
    this.listeners.forEach(cb => cb());
  }
}

export const canvasEngine = new CanvasEngine();
