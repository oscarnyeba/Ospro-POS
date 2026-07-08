import type { AuthUser } from '../middleware/auth.js';
import { AppError } from './errors.js';

export function canAccessAllStores(user: AuthUser): boolean {
  return (
    user.roleName === 'System Administrator' ||
    user.permissions.includes('stores.manage')
  );
}

export function getStoreFilter(user: AuthUser): { id?: { in: string[] } } {
  if (canAccessAllStores(user)) return {};
  return { id: { in: user.storeIds } };
}

export function assertStoreAccess(user: AuthUser, storeId: string) {
  if (canAccessAllStores(user)) return;
  if (!user.storeIds.includes(storeId)) {
    throw new AppError(403, 'Access denied for this store');
  }
}

export function resolveStoreId(
  user: AuthUser,
  requestedStoreId?: string
): string {
  if (requestedStoreId) {
    assertStoreAccess(user, requestedStoreId);
    return requestedStoreId;
  }
  if (user.storeIds.length === 1) return user.storeIds[0];
  if (canAccessAllStores(user) && user.storeIds.length > 0) {
    return user.storeIds[0];
  }
  throw new AppError(400, 'storeId is required');
}
