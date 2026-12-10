const DEFAULT_SITE_URL = 'https://teesoulz.vercel.app';

function getConfiguredSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, '');
}

function getAllowedHosts(): Set<string> {
  const hosts = new Set<string>([
    'teesoulz.vercel.app',
    'teesoulz.com',
    'www.teesoulz.com',
    'localhost:3000',
    '127.0.0.1:3000',
  ]);

  const configured = getConfiguredSiteUrl();
  try {
    const parsed = new URL(configured);
    hosts.add(parsed.host.toLowerCase());
  } catch {
    // Ignore malformed env var
  }

  return hosts;
}

/**
 * Resolves a safe, allowlisted base URL for redirects and email links.
 * Prevents Host / X-Forwarded-Host / Origin header poisoning attacks.
 */
export function getTrustedSiteUrl(request: Request): string {
  const allowedHosts = getAllowedHosts();
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0].trim().toLowerCase();

  if (forwardedHost && allowedHosts.has(forwardedHost)) {
    const protocol = forwardedHost.startsWith('localhost') || forwardedHost.startsWith('127.0.0.1')
      ? 'http'
      : 'https';
    return `${protocol}://${forwardedHost}`;
  }

  try {
    const reqUrl = new URL(request.url);
    if (allowedHosts.has(reqUrl.host.toLowerCase())) {
      return reqUrl.origin;
    }
  } catch {
    // Fallback below
  }

  return getConfiguredSiteUrl();
}
