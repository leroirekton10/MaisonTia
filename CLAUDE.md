# Maison Tia — instructions pour Claude

Site vitrine de joaillerie (or et diamants de laboratoire, argent Beldi). Production : https://www.maisontia.com (Vercel).

## Pile réelle (vérifiée le 2026-11-29)
- Frontend : `maison-tia-enterprise/frontend` — **Vite 8 + React 19** (pas Next.js), Tailwind 4, React Router 7, GSAP + ScrollTrigger, Lenis, Zustand.
- Backend : `maison-tia-enterprise/backend` — Spring Boot 3.3 / Java 21 / PostgreSQL. **Non déployé.** Ne pas le considérer comme sûr (cookie non `Secure`, CSRF désactivé, rate limit contournable).
- Fonction serverless `maison-tia-enterprise/frontend/api/contact.ts` (Vercel) : reçoit le formulaire de contact et l'envoie par e-mail via Resend. Variables : `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL` (noms dans `frontend/.env.example`, valeurs uniquement dans Vercel).
- Pas d'espace d'administration : l'ancien admin (authentification dans le navigateur) a été supprimé. Le catalogue est statique dans `src/data/mockProducts.ts` et contient des **exemples fictifs** à remplacer par de vraies pièces validées.

## Commandes (depuis `maison-tia-enterprise/frontend`)
- Installer : `npm ci`
- Dev : `npm run dev` (port 3000, proxy `/api` → `localhost:8080`)
- Build : `npm run build` (vérifie aussi les types)
- Lint : `npm run lint` (oxlint)
- Prévisualiser le build : `npm run preview`
- Tests unitaires : `npm test` (Vitest, `tests/unit`)
- Tests e2e : `npm run test:e2e` (Playwright, `tests/e2e`, construit puis sert le site sur le port 4173)
- Un formulaire ne doit jamais afficher de succès sans réponse 2xx du serveur : le test `tests/e2e/contact.spec.ts` le garantit.

## Déploiement
- Deux projets Vercel existent : `frontend` (relié à GitHub, déploie `main`) et `maison-tia` (lié au dossier local, déploiements CLI). Le domaine est probablement sur `maison-tia` : à confirmer avant tout déploiement.
- Ne jamais déployer, promouvoir, changer un domaine ou une variable d'environnement sans le message explicite « GO PRODUCTION » de Le.

## En-têtes et CSP
- `frontend/vercel.json` définit la CSP stricte (pas de `unsafe-inline`). Le script inline de `index.html` y est autorisé par son empreinte SHA-256 : si tu modifies ce script, recalcule l'empreinte, sinon il sera bloqué.
- Toute nouvelle origine externe (police, image, API) doit être ajoutée explicitement à la CSP.

## Médias
- Pas de vidéo, archive ou séquence brute dans Git : `Assets_Downloads/`, les `.mp4` à la racine et les `.tar` sont ignorés.

## Interdits
- Ne jamais lire, afficher, copier ni committer `.env` ou une valeur de secret. Ne jamais écrire un mot de passe, un token ou une clé dans le code frontend : tout ce qui est dans `src/` est public.
- Pas d'authentification ou d'autorisation côté navigateur (localStorage, middleware client) : uniquement côté serveur.
- Pas de `dangerouslySetInnerHTML`, pas de HTML libre venant d'un formulaire ou d'un CMS.
- Ne pas inventer de procédé de fabrication, matière, carat, prix ou provenance : tout contenu produit doit être fourni et validé par Maison Tia.
- Ne pas ajouter de dépendance sans justifier son besoin et vérifier `npm audit`.
- Ne pas committer de vidéos, archives ou séquences d'images brutes : les médias lourds vont dans un stockage d'assets.
- Ne pas réécrire l'historique Git ni pousser sur `main` sans accord.

## Priorités
SÉCURITÉ > INTÉGRITÉ DES DONNÉES > STABILITÉ > PERFORMANCE > ACCESSIBILITÉ > UX > DESIGN > ANIMATIONS > NOUVEAUTÉ.
Toute animation doit respecter `prefers-reduced-motion`. Écrire « NOT VERIFIED » pour ce qui n'a pas été vérifié.
