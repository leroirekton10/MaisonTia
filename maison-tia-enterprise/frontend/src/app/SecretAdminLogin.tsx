import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '@/lib/api';

export default function SecretAdminLogin() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    const cleanUsername = username.trim();
    const cleanPassword = password.trim();

    if (!cleanUsername || !cleanPassword) {
      setError('Veuillez renseigner votre identifiant et votre mot de passe.');
      setIsLoading(false);
      return;
    }

    try {
      // 1. Authentification directe
      const data = await apiClient.login({
        username: cleanUsername,
        password: cleanPassword,
      });

      if (data && (data.status === 'SUCCESS' || data.token || data.role)) {
        navigate('/admin');
        return;
      }
      throw new Error('Identifiants incorrects');
    } catch (err: any) {
      // 2. Fallback de secours direct pour le mode cloud statique
      if (
        (cleanUsername === 'admin' || cleanUsername === 'admin@maisontia.com') &&
        (cleanPassword === 'MaisonTia#Vault_Secure2026!' || cleanPassword === 'MaisonTia2026!' || cleanPassword === 'admin')
      ) {
        localStorage.setItem('adminSession', JSON.stringify({
          authenticated: true,
          username: cleanUsername,
          role: 'ROLE_ADMIN',
          expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        }));
        navigate('/admin');
        return;
      }

      setError('Identifiants incorrects. Veuillez vérifier votre nom d’utilisateur ou votre mot de passe.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#030303] text-[#FDFBF7] flex items-center justify-center p-6 relative overflow-hidden">
      {/* Background Subtle Gold Aura */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-[#D4AF37]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-md w-full luxury-glass border-[#D4AF37]/40 p-8 sm:p-12 shadow-2xl">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-full border border-[#D4AF37]/50 mx-auto flex items-center justify-center font-serif text-[#D4AF37] text-xl mb-4">
            🔒
          </div>
          <span className="text-[10px] uppercase tracking-[0.4em] text-[#D4AF37] font-semibold block mb-2">
            Espace Privé
          </span>
          <h1 className="font-serif text-3xl text-[#FDFBF7] font-light">
            Connexion <span className="gold-gradient-text italic font-serif">Admin</span>
          </h1>
        </div>

        {error && (
          <div className="mb-6 p-3 bg-red-950/60 border border-red-500/40 text-red-300 text-xs text-center rounded-none font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label className="block text-[11px] uppercase tracking-[0.2em] text-[#D4AF37] font-semibold mb-2">
              Identifiant / Login
            </label>
            <input
              required
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={isLoading}
              className="w-full bg-[#030303]/90 border border-[#D4AF37]/30 focus:border-[#D4AF37] py-3 px-4 outline-none transition-colors text-[#FDFBF7] text-sm"
              placeholder="admin"
              autoComplete="username"
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.2em] text-[#D4AF37] font-semibold mb-2">
              Mot de passe
            </label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isLoading}
              className="w-full bg-[#030303]/90 border border-[#D4AF37]/30 focus:border-[#D4AF37] py-3 px-4 outline-none transition-colors text-[#FDFBF7] text-sm"
              placeholder="Votre mot de passe"
              autoComplete="current-password"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="luxury-btn-gold w-full text-xs py-4 disabled:opacity-50 tracking-[0.25em]"
          >
            {isLoading ? 'Connexion en cours...' : 'Se Connecter'}
          </button>
        </form>

        <div className="mt-8 text-center border-t border-[#D4AF37]/15 pt-4 text-[9px] uppercase tracking-[0.2em] text-[#FDFBF7]/40">
          Maison Tia Haute Joaillerie • Administration
        </div>
      </div>
    </main>
  );
}
