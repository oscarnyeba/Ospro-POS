export type StoreRef = { id: string; name: string; code: string };

export type User = {
  id: string;
  fullName: string;
  username: string;
  email: string;
  phoneNumber?: string | null;
  role: { id: string; name: string };
  permissions: string[];
  stores: StoreRef[];
};

export type Role = {
  id: string;
  name: string;
  description?: string | null;
  userCount?: number;
  permissions: { id: string; code: string; name: string }[];
};

export type Store = {
  id: string;
  name: string;
  code: string;
  address?: string | null;
  contactNumber?: string | null;
  email?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  manager?: { id: string; fullName: string } | null;
};

export type AuditLog = {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  previousValue?: unknown;
  newValue?: unknown;
  createdAt: string;
  user?: { id: string; fullName: string; username: string } | null;
  store?: { id: string; name: string; code: string } | null;
};
