import DOMPurify from "dompurify";

export interface ValidationResult<T = void> {
  isValid: boolean;
  errors: Record<string, string>;
  data?: T;
}

// -----------------------------------------------------------------------------
// 1. REGEX PATTERNS
// -----------------------------------------------------------------------------
export const PATTERNS = {
  EMAIL: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  PHONE: /^[+0-9\s().-]{6,30}$/,
  USERNAME: /^[a-zA-Z0-9._%+-@]{2,100}$/,
  PRICE: /^[0-9\s.,€$kK]+$/,
  URL: /^(https?:\/\/.+|\/assets\/.+|\/uploads\/.+|data:image\/.+)$/i,
};

// -----------------------------------------------------------------------------
// 2. SANITIZATION UTILITIES (DOMPurify + Strict Stripping)
// -----------------------------------------------------------------------------
export function sanitizeString(input: string | undefined | null): string {
  if (!input) return '';
  // 1. Run through DOMPurify to strip dangerous payloads
  const purified = typeof window !== 'undefined' ? DOMPurify.sanitize(input, { ALLOWED_TAGS: [] }) : input;
  // 2. Additional safety clean
  return purified
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/vbscript:/gi, '')
    .replace(/data:/gi, '')
    .trim();
}


// -----------------------------------------------------------------------------
// 3. FIELD-LEVEL VALIDATORS
// -----------------------------------------------------------------------------
export function validateEmail(email: string): string | null {
  const clean = sanitizeString(email);
  if (!clean) return "L'adresse email est obligatoire.";
  if (clean.length > 150) return "L'email ne doit pas dépasser 150 caractères.";
  if (!PATTERNS.EMAIL.test(clean)) return "Veuillez saisir une adresse email valide (ex: contact@domaine.com).";
  return null;
}

export function validatePhone(phone: string): string | null {
  const clean = sanitizeString(phone);
  if (!clean) return null; // Optional
  if (clean.length > 30) return "Le numéro de téléphone est trop long (max 30 caractères).";
  if (!PATTERNS.PHONE.test(clean)) return "Format de téléphone invalide (chiffres, +, espaces autorisés).";
  return null;
}

export function validateName(name: string, fieldLabel = "Le nom"): string | null {
  const clean = sanitizeString(name);
  if (!clean) return `${fieldLabel} est obligatoire.`;
  if (clean.length < 2) return `${fieldLabel} doit contenir au moins 2 caractères.`;
  if (clean.length > 100) return `${fieldLabel} ne peut pas dépasser 100 caractères.`;
  return null;
}

export function validateMessage(message: string): string | null {
  const clean = sanitizeString(message);
  if (!clean) return "Votre message ou description de projet est obligatoire.";
  if (clean.length < 10) return "Veuillez fournir un minimum de 10 caractères pour nous décrire votre demande.";
  if (clean.length > 3000) return "Votre message ne peut pas dépasser 3000 caractères.";
  return null;
}

// -----------------------------------------------------------------------------
// 4. FORM-LEVEL VALIDATORS
// -----------------------------------------------------------------------------
export interface ContactFormData {
  name: string;
  email: string;
  phone?: string;
  service: string;
  message: string;
}

export function validateContactForm(data: ContactFormData): ValidationResult<ContactFormData> {
  const errors: Record<string, string> = {};

  const nameError = validateName(data.name, "Le nom complet");
  if (nameError) errors.name = nameError;

  const emailError = validateEmail(data.email);
  if (emailError) errors.email = emailError;

  if (data.phone) {
    const phoneError = validatePhone(data.phone);
    if (phoneError) errors.phone = phoneError;
  }

  const messageError = validateMessage(data.message);
  if (messageError) errors.message = messageError;

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: {
      name: sanitizeString(data.name),
      email: sanitizeString(data.email).toLowerCase(),
      phone: data.phone ? sanitizeString(data.phone) : undefined,
      service: sanitizeString(data.service) || 'Conseil & Essayage Général',
      message: sanitizeString(data.message),
    }
  };
}
