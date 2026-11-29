import { MOCK_PRODUCTS, type Product } from "@/data/mockProducts";

/**
 * Accès aux données du site.
 *
 * Le catalogue est statique (src/data/mockProducts.ts) tant qu'aucun CMS n'est en place :
 * il n'y a pas d'API produits en production. Ces contenus sont des exemples et doivent être
 * remplacés par les vraies pièces validées par Maison Tia.
 */
export const apiClient = {
  getProducts: async (): Promise<Product[]> => MOCK_PRODUCTS,

  getProductById: async (id: string | number): Promise<Product | undefined> => {
    if (id === undefined || id === null || id === '') return undefined;
    return MOCK_PRODUCTS.find((p) => p.id === String(id));
  },

  /**
   * Envoie une demande de consultation à /api/contact.
   * Lève une erreur si le serveur ne confirme pas l'envoi : aucun faux succès.
   */
  submitPublicRequest: async (requestData: {
    customerName: string;
    email: string;
    phone?: string;
    message: string;
    requestedService?: string;
    website?: string;
    startedAt: number;
  }): Promise<{ ok: true }> => {
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: requestData.customerName,
        email: requestData.email,
        phone: requestData.phone,
        service: requestData.requestedService,
        message: requestData.message,
        website: requestData.website ?? '',
        startedAt: requestData.startedAt,
      }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || data.ok !== true) {
      throw new Error(`contact_failed_${response.status}`);
    }
    return { ok: true };
  },
};
