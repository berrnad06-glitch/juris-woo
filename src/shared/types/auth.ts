export type Role = 'client' | 'lawyer' | 'admin';

export function roleHomePath(role: Role): '/dashboard' | '/lawyer' | '/admin' {
  switch (role) {
    case 'client':
      return '/dashboard';
    case 'lawyer':
      return '/lawyer';
    case 'admin':
      return '/admin';
  }
}
