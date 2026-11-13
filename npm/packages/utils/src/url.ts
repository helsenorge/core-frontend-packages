/**
 * Forsøker å lage en URL-objekt fra en streng, og returnerer undefined dersom strengen ikke er en gyldig URL
 * @param url En gyldig URL, f.eks. https://www.helsenorge.no/sykdom/
 * @returns URL-objekt dersom strengen er en gyldig URL, ellers undefined
 */
export const tryCreateUrl = (url: string): URL | undefined => {
  try {
    const urlObject = new URL(url);

    return urlObject;
  } catch {
    return;
  }
};

/**
 * Hent hostname fra en URL
 * @param url En gyldig URL, f.eks. https://www.helsenorge.no/sykdom/
 * @returns hostname, f.eks. www.helsenorge.no
 */
export const getUrlHostname = (url: string): string | undefined => {
  const urlObject = tryCreateUrl(url);

  return urlObject?.hostname;
};

/**
 * Fjerner query string og hash fra en URL
 * @param url En gyldig URL, f.eks. https://www.google.com/search?q=helsenorge
 * @returns URL uten query string og hash, f.eks. https://www.google.com/search, eller undefined dersom URLen er ugyldig
 */
export const removeQueryFromUrl = (url: string): string | undefined => {
  const urlObject = tryCreateUrl(url);

  return urlObject ? urlObject.origin + urlObject.pathname : undefined;
};

/**
 * Sjekk om URL bruker https eller ikke
 * @returns true dersom protokollen er https
 */
export const isHttps = (): boolean => window.location.protocol === 'https:';

/**
 * Sørger for at en path alltid starter med / og aldri slutter på /
 * @param path Path som skal normaliseres (uten query string eller domene)
 * @returns Normalisert path
 */
export const normalizePath = (...parts: (string | undefined)[]): string => {
  const joined = parts
    .filter((p): p is string => !!p)
    .flatMap(p => p.split('/'))
    .filter(Boolean)
    .join('/');

  return `/${joined}`;
};

/**
 * Sørger for at en query string starter med ?, og ikke slutter med &
 * @param query Query string som skal normaliseres (uten path eller domene)
 * @returns Normalisert query
 */
export const normalizeQuery = (query: string): string => {
  // Query skal starte med ?, og skal ikke slutte med &
  if (query && !query.startsWith('?')) {
    query = '?' + query;
  }
  if (query && query.endsWith('&')) {
    query = query.slice(0, -1);
  }

  return query;
};

/**
 * Sjekker om en URL går til en annen nettside.
 */
export const isExternalHttpUrl = (url: string): boolean => {
  try {
    const { protocol, origin } = new URL(url, window.location.origin);
    return (protocol === 'https:' || protocol === 'http:') && origin !== window.location.origin;
  } catch {
    return false;
  }
};
