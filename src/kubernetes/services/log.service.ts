import { Injectable } from '@nestjs/common';

export interface LogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  source: string;  // controller name, hook name, or system
  message: string;
}

/**
 * Service to capture and store logs from controllers and hooks
 * Makes logs queryable via API/CLI
 */
@Injectable()
export class LogService {
  private logs: Map<string, LogEntry[]> = new Map();
  private maxLogsPerSource = 1000; // Keep last 1000 logs per source

  log(source: string, level: LogEntry['level'], message: string): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      source,
      message,
    };

    if (!this.logs.has(source)) {
      this.logs.set(source, []);
    }

    const sourceLogs = this.logs.get(source)!;
    sourceLogs.push(entry);

    // Trim to max size
    if (sourceLogs.length > this.maxLogsPerSource) {
      sourceLogs.shift();
    }

    // Also output to console for docker logs
    const timestamp = new Date().toLocaleTimeString();
    const prefix = `[${timestamp}] [${source}]`;
    
    switch (level) {
      case 'error':
        console.error(`${prefix} ❌ ${message}`);
        break;
      case 'warn':
        console.warn(`${prefix} ⚠️  ${message}`);
        break;
      case 'debug':
        console.debug(`${prefix} 🔍 ${message}`);
        break;
      default:
        console.log(`${prefix} ${message}`);
    }
  }

  info(source: string, message: string): void {
    this.log(source, 'info', message);
  }

  warn(source: string, message: string): void {
    this.log(source, 'warn', message);
  }

  error(source: string, message: string): void {
    this.log(source, 'error', message);
  }

  debug(source: string, message: string): void {
    this.log(source, 'debug', message);
  }

  getLogs(source: string, tail?: number, level?: LogEntry['level']): LogEntry[] {
    const sourceLogs = this.logs.get(source) || [];
    
    let filtered = level 
      ? sourceLogs.filter(log => log.level === level)
      : sourceLogs;

    if (tail && tail > 0) {
      filtered = filtered.slice(-tail);
    }

    return filtered;
  }

  getAllSources(): string[] {
    return Array.from(this.logs.keys()).sort();
  }

  getAllLogs(tail?: number): Map<string, LogEntry[]> {
    const result = new Map<string, LogEntry[]>();
    
    for (const [source, logs] of this.logs.entries()) {
      const sourceLogs = tail && tail > 0 ? logs.slice(-tail) : logs;
      result.set(source, sourceLogs);
    }
    
    return result;
  }

  clearLogs(source?: string): void {
    if (source) {
      this.logs.delete(source);
      console.log(`🗑️  Cleared logs for ${source}`);
    } else {
      this.logs.clear();
      console.log('🗑️  Cleared all logs');
    }
  }

  getStats(): { source: string; count: number; lastLog?: string }[] {
    const stats: { source: string; count: number; lastLog?: string }[] = [];
    
    for (const [source, logs] of this.logs.entries()) {
      stats.push({
        source,
        count: logs.length,
        lastLog: logs.length > 0 ? logs[logs.length - 1].timestamp : undefined,
      });
    }
    
    return stats.sort((a, b) => b.count - a.count);
  }
}
