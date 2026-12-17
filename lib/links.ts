import type { ProfileLinkId, ProfileLinks } from './types';

export interface ProfileLinkField {
  id: ProfileLinkId;
  label: string;
  placeholder: string;
}

export const PROFILE_LINK_FIELDS: ProfileLinkField[] = [
  {
    id: 'linkedin',
    label: 'LinkedIn',
    placeholder: 'https://www.linkedin.com/in/your-name',
  },
  {
    id: 'github',
    label: 'GitHub',
    placeholder: 'https://github.com/your-name',
  },
  {
    id: 'portfolio',
    label: 'Portfolio',
    placeholder: 'https://your-name.dev',
  },
];

export function emptyProfileLinks(): ProfileLinks {
  return { linkedin: '', github: '', portfolio: '' };
}

function cleanLink(raw: string, label: string): { url: string; error: null } | { url: null; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { url: '', error: null };

  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { url: null, error: `${label} link is not a valid URL.` };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { url: null, error: `${label} link must start with http:// or https://.` };
  }
  return { url: parsed.toString(), error: null };
}

export function normalizeProfileLinks(value: unknown): ProfileLinks {
  const links = emptyProfileLinks();
  if (!value || typeof value !== 'object') return links;
  const raw = value as Partial<Record<ProfileLinkId, unknown>>;
  for (const field of PROFILE_LINK_FIELDS) {
    const stored = raw[field.id];
    if (typeof stored !== 'string') continue;
    const result = cleanLink(stored, field.label);
    if (result.url) links[field.id] = result.url;
  }
  return links;
}

export function validateProfileLinks(draft: ProfileLinks): {
  links: ProfileLinks;
  error: string | null;
} {
  const links = emptyProfileLinks();
  for (const field of PROFILE_LINK_FIELDS) {
    const result = cleanLink(draft[field.id] ?? '', field.label);
    if (result.url === null) return { links, error: result.error };
    links[field.id] = result.url;
  }
  return { links, error: null };
}
