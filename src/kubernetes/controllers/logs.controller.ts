import { Controller, Get, Delete, Query, Param } from '@nestjs/common';
import { LogService, LogEntry } from '../services/log.service';

@Controller('logs')
export class LogsController {
  constructor(private readonly logService: LogService) {}

  @Get('sources')
  listSources() {
    return {
      sources: this.logService.getAllSources(),
    };
  }

  @Get('stats')
  getStats() {
    return {
      stats: this.logService.getStats(),
    };
  }

  @Get(':source')
  getLogs(
    @Param('source') source: string,
    @Query('tail') tail?: string,
    @Query('level') level?: LogEntry['level'],
  ) {
    const tailNum = tail ? parseInt(tail, 10) : undefined;
    const logs = this.logService.getLogs(source, tailNum, level);
    
    return {
      source,
      count: logs.length,
      logs,
    };
  }

  @Get()
  getAllLogs(@Query('tail') tail?: string) {
    const tailNum = tail ? parseInt(tail, 10) : undefined;
    const allLogs = this.logService.getAllLogs(tailNum);
    
    const result: any = {};
    for (const [source, logs] of allLogs.entries()) {
      result[source] = logs;
    }
    
    return result;
  }

  @Delete(':source')
  clearLogs(@Param('source') source: string) {
    this.logService.clearLogs(source);
    return {
      status: 'Success',
      message: `Logs cleared for ${source}`,
    };
  }

  @Delete()
  clearAllLogs() {
    this.logService.clearLogs();
    return {
      status: 'Success',
      message: 'All logs cleared',
    };
  }
}
