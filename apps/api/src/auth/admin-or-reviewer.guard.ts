import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

import { type RequestWithOptionalUser } from '../geoprivacy/owner-location.js';
import { forbiddenError, unauthorizedError } from '../http/api-error.js';

/**
 * Allows `admin` or `reviewer` from the database (not Firebase claims).
 * Pair with {@link FirebaseAuthGuard}. Region limits for reviewers are enforced
 * in the handler/service, not here.
 */
@Injectable()
export class AdminOrReviewerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequestWithOptionalUser>();
    const user = req.user;
    if (user === undefined) {
      throw unauthorizedError();
    }
    if (user.role !== 'admin' && user.role !== 'reviewer') {
      throw forbiddenError('Admin or reviewer role required');
    }
    return true;
  }
}
