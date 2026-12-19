const sitesMedia = import.meta.env?.VITE_REEL_SITES_MEDIA === '1';

export const SITE_CONFIG = Object.freeze({
  r2BaseUrl: sitesMedia
    ? new URL('/reel-clips/', window.location.origin).href
    : import.meta.env?.VITE_REEL_MEDIA_BASE_URL || 'https://pub-a45ce3f33c7040d9b08abe06a8db39ef.r2.dev',
});
