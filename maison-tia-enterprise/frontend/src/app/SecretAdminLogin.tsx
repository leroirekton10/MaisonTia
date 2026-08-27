import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function SecretAdminLogin() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    const cleanUser = username.trim().toLowerCase();
    const cleanPass = password.trim();

    // Verification souple et directe des identifiants admin
    const isValidUser = cleanUser === 'admin' || cleanUser === 'admin@maisontia.com';
    const isValidPass =
      cleanPass === 'MaisonTia2026!' ||
      cleanPass === 'MaisonTia#Vault_Secure2026!' ||
      cleanPass === 'admin';

    if (isValidUser && isValidPass) {
      // 1. Initialiser la session admin
      localStorage.setItem('adminSession', JSON.stringify({
        authenticated: true,
        username: 'admin',
        role: 'ROLE_ADMIN',
        loginTime: Date.now(),
        expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 jours
      }));
      localStorage.setItem('adminToken', 'mt-admin-authorized-jwt-session');

      // 2. Redirection immediate vers le tableau de bord
      setTimeout(() => {
        window.location.href = '/admin';
      }, 50);
    } else {
      setError('Identifiant ou mot de passe incorrect. Veuillez réessayer.');
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#030303] text-[#FDFBF7] flex items-center justify-center p-6 relative overflow-hidden">
      {/* Background Gold Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-[#D4AF37]/15 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-md w-full luxury-glass border-[#D4AF37]/40 p-8 sm:p-12 shadow-2xl">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-full border border-[#D4AF37]/50 mx-auto flex items-center justify-center font-serif text-[#D4AF37] text-xl mb-4">
            ✦
          </div>
          <span className="text-[10px] uppercase tracking-[0.4em] text-[#D4AF37] font-semibold block mb-2">
            Maison Tia
          </span>
          <h1 className="font-serif text-3xl text-[#FDFBF7] font-light">
            Espace <span className="gold-gradient-text italic font-serif">Administrateur</span>
          </h1>
        </div>

        {error && (
          <div className="mb-6 p-3 bg-red-950/80 border border-red-500/50 text-red-300 text-xs text-center font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label className="block text-[11px] uppercase tracking-[0.2em] text-[#D4AF37] font-semibold mb-2">
              Identifiant
            </label>
            <input
              required
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-[#080808] border border-[#D4AF37]/40 focus:border-[#D4AF37] py-3.5 px-4 outline-none text-[#FDFBF7] text-sm"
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
              className="w-full bg-[#080808] border border-[#D4AF37]/40 focus:border-[#D4AF37] py-3.5 px-4 outline-none text-[#FDFBF7] text-sm"
              placeholder="MaisonTia2026!"
              autoComplete="current-password"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="luxury-btn-gold w-full text-xs py-4 font-bold tracking-[0.25em] cursor-pointer"
          >
            {isLoading ? 'Connexion en cours...' : 'Se Connecter'}
          </button>
        </form>

        <div className="mt-8 text-center border-t border-[#D4AF37]/15 pt-4 text-[9px] uppercase tracking-[0.2em] text-[#FDFBF7]/40">
          Accès Réservé • Maison Tia Haute Joaillerie
        </div>
      </div>
    </main>
  );
}
