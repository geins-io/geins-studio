import type {
  PasswordRestoreRequest,
  PasswordRestoreWithCode,
  User,
  UserProfileUpdate,
  UserProfileApiOptions,
  UserCreate,
  UserUpdate,
} from '#shared/types';
import { buildQueryObject } from '#shared/utils/api-query';
import { ENTITIES } from '#shared/utils/entities';
import type { RepoFetchOptions } from './entity-base';
import type { NitroFetchRequest, $Fetch } from 'nitropack';

const BASE_ENDPOINT = ENTITIES.user.endpoint;

/**
 * Repository for managing user operations.
 *
 * Extends base entity CRUD with profile-specific endpoints:
 * - `me.get()` / `me.update()` — current user profile
 * - `me.password.update()` — password change
 *
 * @param fetch - Authenticated $fetch instance ($geinsApi)
 */
export function userRepo(fetch: $Fetch<unknown, NitroFetchRequest>) {
  const userRepo = repo.entity<User, UserCreate, UserUpdate>(
    ENTITIES.user,
    fetch,
  );

  return {
    ...userRepo,
    me: {
      async get(options?: UserProfileApiOptions): Promise<User> {
        return await fetch<User>(`${BASE_ENDPOINT}/me`, {
          method: 'GET',
          query: buildQueryObject(options),
        });
      },
      async update(
        _id: string,
        data: UserProfileUpdate,
        options?: UserProfileApiOptions,
      ): Promise<User> {
        return await fetch<User>(`${BASE_ENDPOINT}/me`, {
          method: 'PUT',
          body: data,
          query: buildQueryObject(options),
        });
      },
      password: {
        async update(
          currentPassword: string,
          newPassword: string,
        ): Promise<void> {
          await fetch<undefined>(`${BASE_ENDPOINT}/me/password`, {
            method: 'POST',
            body: { currentPassword, newPassword },
          });
        },
      },
    },
    password: {
      /**
       * Emails the user a code. Pass the `requestId` of an earlier answer to
       * send a new code for it; the codes in both emails then work.
       */
      beginRestore: async (
        email: string,
        requestId?: string,
        fetchOptions?: RepoFetchOptions,
      ): Promise<PasswordRestoreRequest> => {
        return await fetch<PasswordRestoreRequest>(
          `${BASE_ENDPOINT}/password/restore`,
          {
            method: 'POST',
            body: { username: email, requestId },
            ...fetchOptions,
          },
        );
      },
      restoreWithCode: async (
        data: PasswordRestoreWithCode,
        fetchOptions?: RepoFetchOptions,
      ): Promise<void> => {
        await fetch(`${BASE_ENDPOINT}/password`, {
          method: 'POST',
          body: data,
          ...fetchOptions,
        });
      },
      /** Completes a reset from an emailed link. */
      restore: async (
        token: string,
        password: string,
        fetchOptions?: RepoFetchOptions,
      ): Promise<void> => {
        await fetch(`${BASE_ENDPOINT}/password`, {
          method: 'POST',
          body: { token, newPassword: password },
          ...fetchOptions,
        });
      },
    },
  };
}
