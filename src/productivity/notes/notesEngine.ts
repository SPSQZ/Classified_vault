/**
 * ==============================================================================
 * CLASSIFIED VAULT - MARKDOWN NOTES ENGINE
 * ==============================================================================
 * File: src/productivity/notes/notesEngine.ts
 *
 * Capabilities:
 * - Distraction-free encrypted Markdown (.md) notes.
 * - Zero third-party dependency Markdown parser.
 * - Bidirectional inter-note links: [[Note Title]].
 * - Checklist support: - [ ] and - [x].
 * - Encrypted persistence inside the opaque vault blob store.
 * ==============================================================================
 */

import { auditLogger } from '../../sentinel/auditLogger';

export interface NoteDoc {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
  tags: string[];
}

export class NotesEngine {
  private notes: NoteDoc[] = [
    {
      id: 'note-welcome',
      title: 'Classified Directive 01.md',
      content: `# CLASSIFIED SOVEREIGN DIRECTIVE\n\nWelcome to your encrypted local workspace.\n\n## Security Protocols\n- [x] Zero-trust memory zeroing on lock\n- [x] Air-Gap network monitoring engaged\n- [ ] Export emergency backup to USB\n\n## Reference Notes\nRefer to [[Operation Chronos]] for project timeline.\n\n\`\`\`bash\n# Air-gap verification status\n$ vault sentinel status --all\n\`\`\``,
      updatedAt: new Date().toISOString(),
      tags: ['briefing', 'protocol']
    },
    {
      id: 'note-chronos',
      title: 'Operation Chronos.md',
      content: `# Operation Chronos\n\nConfidential milestone schedule for local device bridge.\n\n## Objectives\n- Local LAN QR pairing without third-party cloud.\n- 100MB/s peer-to-peer encrypted throughput.`,
      updatedAt: new Date().toISOString(),
      tags: ['mission', 'p2p']
    }
  ];

  private activeNoteId: string = 'note-welcome';
  private listeners: Array<() => void> = [];

  public getNotes(): NoteDoc[] {
    return [...this.notes];
  }

  public setNotes(notes: NoteDoc[]): void {
    this.notes = [...notes];
    if (this.notes.length > 0 && !this.notes.some(n => n.id === this.activeNoteId)) {
      this.activeNoteId = this.notes[0].id;
    }
    this.notify();
  }

  public getActiveNote(): NoteDoc {
    return this.notes.find((n) => n.id === this.activeNoteId) || this.notes[0];
  }

  public setActiveNote(id: string): void {
    this.activeNoteId = id;
    this.notify();
  }

  public createNote(title: string = 'Untitled Note.md'): NoteDoc {
    const newNote: NoteDoc = {
      id: `note-${Date.now().toString(36)}`,
      title,
      content: `# ${title.replace('.md', '')}\n\nStart writing confidential notes...`,
      updatedAt: new Date().toISOString(),
      tags: ['personal']
    };
    this.notes.unshift(newNote);
    this.activeNoteId = newNote.id;
    auditLogger.log('SECURE', 'NotesEngine', `New encrypted note created: '${title}'`);
    this.notify();
    return newNote;
  }

  public updateActiveContent(content: string): void {
    const note = this.getActiveNote();
    if (note) {
      note.content = content;
      note.updatedAt = new Date().toISOString();
      this.notify();
    }
  }

  public deleteNote(id: string): void {
    this.notes = this.notes.filter((n) => n.id !== id);
    if (this.notes.length > 0) {
      this.activeNoteId = this.notes[0].id;
    }
    auditLogger.log('SECURE', 'NotesEngine', `Encrypted note shredded: ${id}`);
    this.notify();
  }

  /**
   * Lightweight, zero-dependency Markdown parser.
   * Converts markdown syntax to clean HTML with bidirectional link support.
   */
  public renderMarkdownToHtml(markdown: string): string {
    let html = markdown
      // Escape HTML
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Code blocks ```code```
    html = html.replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>');

    // Inline code `code`
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Headers (#, ##, ###)
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

    // Bold **text**
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

    // Italic *text*
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

    // Checkboxes
    html = html.replace(
      /^- \[x\] (.*$)/gim,
      '<div style="display:flex;align-items:center;gap:6px;"><input type="checkbox" checked disabled /> <span>$1</span></div>'
    );
    html = html.replace(
      /^- \[ \] (.*$)/gim,
      '<div style="display:flex;align-items:center;gap:6px;"><input type="checkbox" disabled /> <span>$1</span></div>'
    );

    // Bidirectional links [[Title]]
    html = html.replace(
      /\[\[(.*?)\]\]/g,
      '<span class="badge badge-radar" style="cursor:pointer;" title="Linked Note">🔗 $1</span>'
    );

    // Line breaks
    html = html.replace(/\n/g, '<br />');

    return html;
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

export const notesEngine = new NotesEngine();
