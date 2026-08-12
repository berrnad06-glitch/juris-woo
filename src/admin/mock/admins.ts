export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'admin';
}

// Shared password for all seeded demo admin accounts.
export const ADMIN_PASSWORD = 'Password@123';

export const mockAdminUsers: AdminUser[] = [
  { id: 'adm_001', name: 'JurisWoo Admin', email: 'admin@juriswoo.com', role: 'admin' },
];
