import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Observable, tap } from 'rxjs';

/**
 * Emits `dashboard.changed` whenever any mutating HTTP request succeeds so
 * open dashboards refresh immediately over SSE.
 */
@Injectable()
export class DashboardMutationInterceptor implements NestInterceptor {
  constructor(private readonly events: EventEmitter2) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{
      method?: string;
      path?: string;
      user?: { tenant_id?: string };
    }>();

    const method = (req?.method ?? '').toUpperCase();
    const isMutation =
      method === 'POST' ||
      method === 'PUT' ||
      method === 'PATCH' ||
      method === 'DELETE';
    const path = req?.path ?? '';

    if (!isMutation || path.startsWith('/api/auth/')) {
      return next.handle();
    }

    return next.handle().pipe(
      tap(() => {
        this.events.emit('dashboard.changed', {
          tenantId: req.user?.tenant_id ?? null,
          path,
        });
      }),
    );
  }
}
