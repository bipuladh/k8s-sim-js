import { Injectable } from '@nestjs/common';

/** Minimal stub — HAR replay removed; controllers use static fallbacks. */
@Injectable()
export class HarConsoleService {
  getRecordedResponse(
    _method: string,
    _path: string,
    _query?: string,
  ): { body?: unknown } | null {
    return null;
  }

  getRecordedByPathPrefix(_method: string, _pathPrefix: string): { body?: unknown } | null {
    return null;
  }
}
