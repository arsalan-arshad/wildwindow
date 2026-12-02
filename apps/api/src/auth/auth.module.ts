import { Global, Module } from '@nestjs/common';

import { API_ENV, type ApiEnv } from '../config/api-env.js';
import { AccountService } from '../me/account.service.js';
import {
  APPLE_REVOKE_CLIENT,
  appleRevokeConfigFromEnv,
  createAppleRevokeClient,
} from '../me/apple-revoke.js';
import { MeController } from '../me/me.controller.js';
import { WatchlistController } from '../me/watchlist.controller.js';
import { WatchlistService } from '../me/watchlist.service.js';
import { UploadsModule } from '../uploads/uploads.module.js';

import { AdminOrReviewerGuard } from './admin-or-reviewer.guard.js';
import { AdminRoleGuard } from './admin-role.guard.js';
import { FirebaseAdminTokenVerifier } from './firebase-admin.verifier.js';
import { FirebaseAuthGuard } from './firebase-auth.guard.js';
import { FIREBASE_TOKEN_VERIFIER } from './token-verifier.js';
import { UsersService } from './users.service.js';

@Global()
@Module({
  imports: [UploadsModule],
  controllers: [MeController, WatchlistController],
  providers: [
    UsersService,
    WatchlistService,
    AccountService,
    FirebaseAuthGuard,
    AdminRoleGuard,
    AdminOrReviewerGuard,
    {
      provide: FIREBASE_TOKEN_VERIFIER,
      useClass: FirebaseAdminTokenVerifier,
    },
    {
      provide: APPLE_REVOKE_CLIENT,
      inject: [API_ENV],
      useFactory: (env: ApiEnv) => {
        const config = appleRevokeConfigFromEnv(env);
        return config === null ? null : createAppleRevokeClient({ config });
      },
    },
  ],
  exports: [
    UsersService,
    WatchlistService,
    AccountService,
    FirebaseAuthGuard,
    AdminRoleGuard,
    AdminOrReviewerGuard,
    FIREBASE_TOKEN_VERIFIER,
    APPLE_REVOKE_CLIENT,
  ],
})
export class AuthModule {}
