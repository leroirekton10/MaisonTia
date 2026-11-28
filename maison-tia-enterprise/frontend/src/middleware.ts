/**
 * Maison Tia — Client & Route Middleware (middleware.ts)
 * 
 * Responsabilités :
 * 1. Interception de chaque navigation et requête.
 * 2. Vérification de l'état d'authentification admin.
 * 3. Règle : Non connecté => Redirection vers /login.
 */

export interface MiddlewareResult {
  allowed: boolean;
  redirectTo?: string;
  statusCode?: number;
  message?: string;
}

/**
 * Vérifie si une session ou un token JWT est valide
 */
export function verifyJwtToken(_token: string | null): { isValid: boolean; payload?: any; reason?: string } {
  // Le navigateur ne peut pas valider une session : toute route protégée est refusée
  // côté client. L'autorisation réelle doit être faite par le serveur.
  return { isValid: false, reason: 'Authentification serveur requise' };
}

/**
 * Liste des routes publiques autorisées sans authentification
 */
const PUBLIC_ROUTES = ['/', '/collections', '/contact'];

export function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_ROUTES.includes(pathname)) return true;
  if (pathname.startsWith('/product/')) return true;
  return false;
}

/**
 * MIDDLEWARE PRINCIPAL
 */
export function middleware(pathname: string): MiddlewareResult {
  // 1. Route publique => Accès autorisé
  if (isPublicRoute(pathname)) {
    return { allowed: true };
  }

  // 2. Route protégée => Vérification de la session
  const token = typeof window !== 'undefined' ? (localStorage.getItem('adminToken') || localStorage.getItem('token')) : null;
  const authVerification = verifyJwtToken(token);

  if (!authVerification.isValid) {
    return {
      allowed: false,
      redirectTo: '/login',
      statusCode: 401,
      message: 'Accès restreint. Veuillez vous connecter.',
    };
  }

  return { allowed: true };
}

export default middleware;
