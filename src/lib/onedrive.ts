import {
  PublicClientApplication,
  type AccountInfo,
  type Configuration,
} from '@azure/msal-browser';

const msalClientId = (import.meta.env.VITE_MSAL_CLIENT_ID as string | undefined)?.trim() ?? '';
const msalRedirectUri =
  (import.meta.env.VITE_MSAL_REDIRECT_URI as string | undefined)?.trim() ||
  (typeof window !== 'undefined' ? window.location.origin : '');
const msalAuthority =
  (import.meta.env.VITE_MSAL_AUTHORITY as string | undefined)?.trim() ||
  'https://login.microsoftonline.com/common';

/**
 * Scope Microsoft Graph API untuk OneDrive pribadi.
 * Gunakan 'Files.ReadWrite.AppFolder' jika ingin membatasi akses hanya ke folder aplikasi khusus.
 */
export const ONEDRIVE_SCOPES = ['User.Read', 'Files.ReadWrite'];

export const isMsalConfigured = Boolean(msalClientId);

let msalInstance: PublicClientApplication | null = null;
let initialized = false;

export async function getMsalInstance(): Promise<PublicClientApplication | null> {
  if (!isMsalConfigured) return null;
  if (!msalInstance) {
    const config: Configuration = {
      auth: {
        clientId: msalClientId,
        authority: msalAuthority,
        redirectUri: msalRedirectUri,
      },
      cache: {
        cacheLocation: 'localStorage',
      },
    };
    msalInstance = new PublicClientApplication(config);
  }
  if (!initialized) {
    await msalInstance.initialize();
    initialized = true;
  }
  return msalInstance;
}

export async function getConnectedOneDriveAccount(): Promise<AccountInfo | null> {
  const instance = await getMsalInstance();
  if (!instance) return null;
  const accounts = instance.getAllAccounts();
  return accounts[0] ?? null;
}

export async function connectOneDrive(): Promise<AccountInfo> {
  const instance = await getMsalInstance();
  if (!instance) {
    throw new Error(
      'Microsoft Entra ID belum dikonfigurasi. Isi VITE_MSAL_CLIENT_ID di file .env.'
    );
  }
  const result = await instance.loginPopup({
    scopes: ONEDRIVE_SCOPES,
    prompt: 'select_account',
  });
  return result.account;
}

export async function disconnectOneDrive(): Promise<void> {
  const instance = await getMsalInstance();
  if (!instance) return;
  const account = instance.getAllAccounts()[0];
  if (account) {
    await instance.logoutPopup({ account });
  }
}

async function acquireGraphToken(): Promise<string> {
  const instance = await getMsalInstance();
  if (!instance) {
    throw new Error('Microsoft Entra ID belum dikonfigurasi.');
  }
  const account = instance.getAllAccounts()[0];
  if (!account) {
    throw new Error('Akun OneDrive belum terhubung. Silakan sambungkan di Pengaturan.');
  }
  try {
    const silent = await instance.acquireTokenSilent({
      scopes: ONEDRIVE_SCOPES,
      account,
    });
    return silent.accessToken;
  } catch {
    const popup = await instance.acquireTokenPopup({
      scopes: ONEDRIVE_SCOPES,
      account,
    });
    return popup.accessToken;
  }
}

export interface OneDriveUploadResult {
  itemId: string;
  webUrl: string;
  onedrivePath: string;
  size: number;
  mimeType: string;
}

const FOUR_MB = 4 * 1024 * 1024;
const CHUNK_SIZE = 320 * 1024 * 10; // 3.2 MB (kelipatan 320 KiB sesuai spesifikasi Graph API)

function encodeGraphPath(path: string): string {
  return path
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

/**
 * Mengunggah file/blob ke OneDrive pribadi menggunakan Microsoft Graph API:
 * - File <= 4 MB: simple PUT .../content
 * - File > 4 MB: createUploadSession (chunked upload dengan progress bar)
 */
export async function uploadToOneDrive(params: {
  folderPath: string;
  fileName: string;
  file: Blob | File;
  mimeType?: string;
  onProgress?: (percent: number) => void;
}): Promise<OneDriveUploadResult> {
  const token = await acquireGraphToken();
  const fullPath = `${params.folderPath.replace(/\/+$/, '')}/${params.fileName}`;
  const encodedPath = encodeGraphPath(fullPath);
  const contentType =
    params.mimeType || params.file.type || 'application/octet-stream';

  if (params.file.size <= FOUR_MB) {
    params.onProgress?.(25);
    const res = await fetch(
      `https://graph.microsoft.com/v1.0/me/drive/root:/${encodedPath}:/content?@microsoft.graph.conflictBehavior=rename`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': contentType,
        },
        body: params.file,
      }
    );
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(`Gagal mengunggah ke OneDrive (${res.status}): ${msg}`);
    }
    const item = await res.json();
    params.onProgress?.(100);
    return {
      itemId: item.id,
      webUrl: item.webUrl,
      onedrivePath: fullPath,
      size: item.size ?? params.file.size,
      mimeType: contentType,
    };
  }

  // Chunked upload session (> 4 MB)
  const sessionRes = await fetch(
    `https://graph.microsoft.com/v1.0/me/drive/root:/${encodedPath}:/createUploadSession`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        item: {
          '@microsoft.graph.conflictBehavior': 'rename',
          name: params.fileName,
        },
      }),
    }
  );
  if (!sessionRes.ok) {
    const msg = await sessionRes.text();
    throw new Error(`Gagal membuat sesi unggah OneDrive (${sessionRes.status}): ${msg}`);
  }
  const session = await sessionRes.json();
  const uploadUrl: string = session.uploadUrl;

  const totalSize = params.file.size;
  let offset = 0;
  let lastPayload: { id?: string; webUrl?: string; size?: number } = {};

  while (offset < totalSize) {
    const end = Math.min(offset + CHUNK_SIZE, totalSize);
    const chunk = params.file.slice(offset, end);
    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Length': String(end - offset),
        'Content-Range': `bytes ${offset}-${end - 1}/${totalSize}`,
      },
      body: chunk,
    });
    if (!putRes.ok && putRes.status !== 202) {
      throw new Error(`Gagal mengunggah potongan file (${putRes.status}).`);
    }
    lastPayload = await putRes.json();
    offset = end;
    params.onProgress?.(Math.round((offset / totalSize) * 100));
  }

  return {
    itemId: lastPayload.id ?? '',
    webUrl: lastPayload.webUrl ?? '',
    onedrivePath: fullPath,
    size: lastPayload.size ?? totalSize,
    mimeType: contentType,
  };
}
