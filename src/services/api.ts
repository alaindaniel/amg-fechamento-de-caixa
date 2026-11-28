const DEFAULT_API_URL =
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:3333/api';

const SESSION_KEYS = {
  STORE_ACCESS: 'amg_store_access_token',
  STORE_REFRESH: 'amg_store_refresh_token',
  ADMIN_ACCESS: 'amg_admin_access_token',
  ADMIN_REFRESH: 'amg_admin_refresh_token',
};

export function getApiBaseUrl(): string {
  return DEFAULT_API_URL.replace(/\/+$/, '');
}

export function getStoreTokens() {
  return {
    accessToken: sessionStorage.getItem(SESSION_KEYS.STORE_ACCESS) || localStorage.getItem(SESSION_KEYS.STORE_ACCESS),
    refreshToken: localStorage.getItem(SESSION_KEYS.STORE_REFRESH),
  };
}

export function saveStoreTokens(
  accessToken: string,
  refreshToken?: string | null,
  isImpersonation = false,
) {
  if (isImpersonation) {
    sessionStorage.setItem(SESSION_KEYS.STORE_ACCESS, accessToken);
  } else {
    sessionStorage.removeItem(SESSION_KEYS.STORE_ACCESS);
    localStorage.setItem(SESSION_KEYS.STORE_ACCESS, accessToken);
    if (refreshToken) {
      localStorage.setItem(SESSION_KEYS.STORE_REFRESH, refreshToken);
    }
  }
}

export function clearStoreTokens(onlyImpersonation = false) {
  sessionStorage.removeItem(SESSION_KEYS.STORE_ACCESS);
  if (!onlyImpersonation) {
    localStorage.removeItem(SESSION_KEYS.STORE_ACCESS);
    localStorage.removeItem(SESSION_KEYS.STORE_REFRESH);
  }
}

export function getAdminTokens() {
  return {
    accessToken: localStorage.getItem(SESSION_KEYS.ADMIN_ACCESS),
    refreshToken: localStorage.getItem(SESSION_KEYS.ADMIN_REFRESH),
  };
}

export function saveAdminTokens(accessToken: string, refreshToken?: string | null) {
  localStorage.setItem(SESSION_KEYS.ADMIN_ACCESS, accessToken);
  if (refreshToken) {
    localStorage.setItem(SESSION_KEYS.ADMIN_REFRESH, refreshToken);
  }
}

export function clearAdminTokens() {
  localStorage.removeItem(SESSION_KEYS.ADMIN_ACCESS);
  localStorage.removeItem(SESSION_KEYS.ADMIN_REFRESH);
}

export class ApiError extends Error {
  status: number;
  code?: string;
  isNetworkError: boolean;

  constructor(
    message: string,
    status = 500,
    code?: string,
    isNetworkError = false,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.isNetworkError = isNetworkError;
  }
}

async function tryRefreshToken(scope: 'STORE' | 'ADMIN'): Promise<string | null> {
  const refreshToken =
    scope === 'ADMIN'
      ? getAdminTokens().refreshToken
      : getStoreTokens().refreshToken;
  if (!refreshToken) return null;

  const endpoint =
    scope === 'ADMIN' ? '/admin/auth/refresh' : '/auth/refresh';
  try {
    const res = await fetch(`${getApiBaseUrl()}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (scope === 'ADMIN') {
      saveAdminTokens(data.accessToken, data.refreshToken);
    } else {
      saveStoreTokens(data.accessToken, data.refreshToken);
    }
    return data.accessToken;
  } catch {
    return null;
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: string;
    body?: any;
    scope?: 'STORE' | 'ADMIN' | 'PUBLIC';
    customToken?: string;
  } = {},
): Promise<T> {
  const scope = options.scope || 'STORE';
  let token =
    options.customToken ||
    (scope === 'ADMIN'
      ? getAdminTokens().accessToken
      : scope === 'STORE'
        ? getStoreTokens().accessToken
        : null);

  const doFetch = async (bearer: string | null) => {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (bearer) {
      headers['Authorization'] = `Bearer ${bearer}`;
    }
    return fetch(`${getApiBaseUrl()}${path}`, {
      method: options.method || 'GET',
      headers,
      body:
        options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  };

  let res: Response;
  try {
    res = await doFetch(token);
  } catch {
    throw new ApiError(
      'Sem conexão com a internet ou servidor indisponível no momento.',
      0,
      'NETWORK_OFFLINE',
      true,
    );
  }

  if (
    res.status === 401 &&
    (scope === 'STORE' || scope === 'ADMIN') &&
    !options.customToken
  ) {
    const newAccess = await tryRefreshToken(scope);
    if (newAccess) {
      res = await doFetch(newAccess);
    }
  }

  if (!res.ok) {
    let errBody: any = null;
    try {
      errBody = await res.json();
    } catch {
      // ignore
    }
    const msgRaw = errBody?.message;
    const friendlyMsg = Array.isArray(msgRaw)
      ? msgRaw.join(' ')
      : msgRaw || 'Não foi possível concluir a operação. Tente novamente.';
    throw new ApiError(friendlyMsg, res.status, errBody?.code, false);
  }

  return res.json();
}

export async function downloadAuthenticatedFile(
  path: string,
  fallbackFileName: string,
  scope: 'STORE' | 'ADMIN' = 'STORE',
): Promise<void> {
  const token =
    scope === 'ADMIN'
      ? getAdminTokens().accessToken
      : getStoreTokens().accessToken;
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new ApiError('Não foi possível baixar o arquivo.', res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackFileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
