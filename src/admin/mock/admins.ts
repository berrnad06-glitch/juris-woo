export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'admin';
}

export const mockAdminUsers: AdminUser[] = [
  { id: 'adm_001', name: 'JurisWoo Admin', email: 'admin@juriswoo.com', role: 'admin' },
];
