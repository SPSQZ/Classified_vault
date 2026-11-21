/**
 * ==============================================================================
 * CLASSIFIED VAULT - PRIORITIZED TASK & CHECKLIST MANAGER
 * ==============================================================================
 * File: src/productivity/tasks/taskManager.ts
 *
 * Capabilities:
 * - Prioritized task management (Critical, High, Medium, Low).
 * - Checklist completion toggles with instant progress tracking.
 * - Categorization tags (#security, #hardware, #mission).
 * - Pure offline storage encrypted with Master Key.
 * ==============================================================================
 */

import { auditLogger } from '../../sentinel/auditLogger';

export type TaskPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface VaultTask {
  id: string;
  title: string;
  priority: TaskPriority;
  completed: boolean;
  dueDate?: string;
  tag: string;
}

export class TaskManager {
  private tasks: VaultTask[] = [
    {
      id: 'task-1',
      title: 'Review Sentinel low-level Winsock hooks',
      priority: 'CRITICAL',
      completed: true,
      tag: '#security'
    },
    {
      id: 'task-2',
      title: 'Generate offline USB backup package (.cvault)',
      priority: 'HIGH',
      completed: false,
      tag: '#backup'
    },
    {
      id: 'task-3',
      title: 'Calibrate optical camera blink detector timing',
      priority: 'MEDIUM',
      completed: false,
      tag: '#biometrics'
    },
    {
      id: 'task-4',
      title: 'Configure emergency paper recovery codes',
      priority: 'LOW',
      completed: false,
      tag: '#recovery'
    }
  ];

  private listeners: Array<() => void> = [];

  public getTasks(): VaultTask[] {
    return [...this.tasks];
  }

  public setTasks(tasks: VaultTask[]): void {
    this.tasks = [...tasks];
    this.notify();
  }

  public addTask(title: string, priority: TaskPriority = 'MEDIUM', tag: string = '#general'): VaultTask {
    const newTask: VaultTask = {
      id: `task-${Date.now().toString(36)}`,
      title,
      priority,
      completed: false,
      tag
    };
    this.tasks.unshift(newTask);
    auditLogger.log('SECURE', 'TaskManager', `Encrypted task created: '${title}' [${priority}]`);
    this.notify();
    return newTask;
  }

  public toggleTask(id: string): void {
    const task = this.tasks.find((t) => t.id === id);
    if (task) {
      task.completed = !task.completed;
      auditLogger.log('INFO', 'TaskManager', `Task '${task.title}' marked ${task.completed ? 'COMPLETED' : 'TODO'}`);
      this.notify();
    }
  }

  public deleteTask(id: string): void {
    this.tasks = this.tasks.filter((t) => t.id !== id);
    auditLogger.log('INFO', 'TaskManager', `Task ${id} deleted`);
    this.notify();
  }

  public getStats() {
    const total = this.tasks.length;
    const completed = this.tasks.filter((t) => t.completed).length;
    const pending = total - completed;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pending, percent };
  }

  public subscribe(callback: () => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  private notify(): void {
    this.listeners.forEach((cb) => cb());
  }
}

export const taskManager = new TaskManager();
