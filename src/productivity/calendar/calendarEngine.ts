/**
 * ==============================================================================
 * CLASSIFIED VAULT - EVENT CALENDAR & OFFLINE ALARMS
 * ==============================================================================
 * File: src/productivity/calendar/calendarEngine.ts
 *
 * Capabilities:
 * - Month and Day calendar with marked event indicators.
 * - Local desktop notification alarms using pure OS timers (zero cloud push).
 * - Event categorization (Security Audits, System Maintenance, Key Rotation).
 * ==============================================================================
 */

import { auditLogger } from '../../sentinel/auditLogger';

export interface CalendarEventItem {
  id: string;
  title: string;
  dateStr: string; // 'YYYY-MM-DD'
  timeStr: string; // 'HH:MM'
  category: 'AUDIT' | 'MAINTENANCE' | 'OPERATION' | 'PERSONAL';
  alertTriggered: boolean;
}

export class CalendarEngine {
  private events: CalendarEventItem[] = [
    {
      id: 'evt-1',
      title: 'Quarterly Key Rotation & Passphrase Re-Salt',
      dateStr: '2026-10-15',
      timeStr: '09:00',
      category: 'AUDIT',
      alertTriggered: false
    },
    {
      id: 'evt-2',
      title: 'Offline Air-Gap USB Snapshot Synchronization',
      dateStr: '2026-10-06', // Today
      timeStr: '18:00',
      category: 'MAINTENANCE',
      alertTriggered: false
    },
    {
      id: 'evt-3',
      title: 'Operation Chronos Field Verification',
      dateStr: '2026-10-24',
      timeStr: '14:30',
      category: 'OPERATION',
      alertTriggered: false
    }
  ];

  private currentYear: number = new Date().getFullYear();
  private currentMonth: number = new Date().getMonth();
  private listeners: Array<() => void> = [];

  constructor() {
    this.startOfflineAlarmChecker();
  }

  public getEvents(): CalendarEventItem[] {
    return [...this.events];
  }

  public setEvents(events: CalendarEventItem[]): void {
    this.events = [...events];
    this.notify();
  }

  public nextMonth(): void {
    this.currentMonth++;
    if (this.currentMonth > 11) {
      this.currentMonth = 0;
      this.currentYear++;
    }
    this.notify();
  }

  public prevMonth(): void {
    this.currentMonth--;
    if (this.currentMonth < 0) {
      this.currentMonth = 11;
      this.currentYear--;
    }
    this.notify();
  }

  public goToToday(): void {
    this.currentYear = new Date().getFullYear();
    this.currentMonth = new Date().getMonth();
    this.notify();
  }

  public getEventsForDate(dateStr: string): CalendarEventItem[] {
    return this.events.filter((e) => e.dateStr === dateStr);
  }

  public addEvent(
    title: string,
    dateStr: string,
    timeStr: string = '12:00',
    category: CalendarEventItem['category'] = 'OPERATION'
  ): CalendarEventItem {
    const newEvent: CalendarEventItem = {
      id: `evt-${Date.now().toString(36)}`,
      title,
      dateStr,
      timeStr,
      category,
      alertTriggered: false
    };
    this.events.push(newEvent);
    auditLogger.log('SECURE', 'CalendarEngine', `Encrypted event scheduled: '${title}' on ${dateStr}`);
    this.notify();
    return newEvent;
  }

  public deleteEvent(id: string): void {
    this.events = this.events.filter((e) => e.id !== id);
    auditLogger.log('INFO', 'CalendarEngine', `Calendar event removed: ${id}`);
    this.notify();
  }

  public getMonthData() {
    const firstDay = new Date(this.currentYear, this.currentMonth, 1).getDay();
    const daysInMonth = new Date(this.currentYear, this.currentMonth + 1, 0).getDate();
    const monthName = new Date(this.currentYear, this.currentMonth).toLocaleString('default', { month: 'long' });

    return {
      year: this.currentYear,
      monthIndex: this.currentMonth,
      monthName,
      firstDayOfWeek: firstDay,
      daysInMonth
    };
  }

  /**
   * Pure local timer checking for approaching scheduled events.
   * Dispatches local OS desktop notification without any internet connectivity.
   */
  private startOfflineAlarmChecker(): void {
    window.setInterval(() => {
      const now = new Date();
      const todayStr = now.toISOString().split('T')[0];

      for (const event of this.events) {
        if (event.dateStr === todayStr && !event.alertTriggered) {
          event.alertTriggered = true;
          auditLogger.log('WARNING', 'CalendarEngine', `OFFLINE ALARM: Event '${event.title}' scheduled for today!`);

          // Pure local desktop notification
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('Classified Vault Alert', {
              body: `Scheduled Event: ${event.title}`,
              icon: '/favicon.ico'
            });
          }
          this.notify();
        }
      }
    }, 60000);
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

export const calendarEngine = new CalendarEngine();
