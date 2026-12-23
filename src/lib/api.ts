export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;

  constructor(status: number, message: string, code = 'API_ERROR', details: unknown = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getAuthHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = localStorage.getItem('bcp_token');
  const activeRole = localStorage.getItem('bcp_active_role');
  const activeSeatId = localStorage.getItem('bcp_active_seat_id');
  const activeTenantId = localStorage.getItem('bcp_active_tenant_id');
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (activeRole) headers['X-Active-Role'] = activeRole;
  if (activeSeatId) headers['X-Active-Seat'] = activeSeatId;
  if (activeRole === 'SUPER_ADMIN' && activeTenantId) {
    headers['X-Tenant-Id'] = activeTenantId;
  }
  return headers;
}

export async function downloadAuthenticatedBlob(
  path: string,
  fallbackFileName: string
): Promise<{ queued?: boolean; message?: string; job?: any; downloaded?: boolean; filename?: string }> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  const contentType = res.headers.get('content-type') || '';
  if (res.status === 202 || contentType.includes('application/json')) {
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new ApiError(
        res.status,
        data?.detail || data?.error?.message || `Download failed (${res.status})`,
        data?.code || data?.error?.code || 'DOWNLOAD_FAILED'
      );
    }
    if (data?.queued) {
      return { queued: true, message: data.message, job: data.job };
    }
  }
  if (!res.ok) {
    throw new ApiError(res.status, `Download failed (${res.status})`, 'DOWNLOAD_FAILED');
  }
  const blob = await res.blob();
  const disp = res.headers.get('content-disposition') || '';
  const match = disp.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFileName;
  if (typeof window !== 'undefined') {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return { downloaded: true, filename };
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const method = (options.method || 'GET').toUpperCase();
  const extraHeaders = (options.headers as Record<string, string>) || {};

  // Automatically supply Idempotency-Key on state-changing POST calls (SDD 6.1)
  const idempotencyHeader: Record<string, string> =
    method === 'POST' && !extraHeaders['Idempotency-Key'] && typeof crypto !== 'undefined'
      ? { 'Idempotency-Key': crypto.randomUUID() }
      : {};

  const headers: Record<string, string> = {
    ...getAuthHeaders(),
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...idempotencyHeader,
    ...extraHeaders,
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    // Support RFC 9457 application/problem+json as well as legacy error envelope
    const errObj = data?.error || {};
    throw new ApiError(
      res.status,
      data?.detail || errObj.message || `Request failed (${res.status})`,
      data?.code || errObj.code || 'API_ERROR',
      data?.details || errObj.details || null
    );
  }
  return data as T;
}

function inferMimeType(fileName: string, fallbackType?: string): string {
  if (fallbackType && fallbackType.trim()) return fallbackType;
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

/**
 * Resumable chunked evidence upload over weak branch connections.
 */
export async function uploadEvidenceResumable(params: {
  blob: Blob;
  fileName: string;
  branchId: string;
  recordId?: string;
  latitude?: number | null;
  longitude?: number | null;
  gpsAccuracyM?: number | null;
  capturedAt?: string;
  deviceInfo?: Record<string, unknown>;
  stampData?: Record<string, unknown>;
  onProgress?: (pct: number) => void;
}) {
  const { blob, fileName, branchId, onProgress } = params;
  const chunkSize = 256 * 1024;
  const totalChunks = Math.max(1, Math.ceil(blob.size / chunkSize));

  const initRes = await apiFetch<{ upload: { id: string } }>('/api/evidence/uploads/init', {
    method: 'POST',
    body: JSON.stringify({
      branchId,
      fileName,
      mimeType: inferMimeType(fileName, blob.type),
      totalSize: blob.size,
      totalChunks,
      metadata: {
        recordId: params.recordId,
        latitude: params.latitude,
        longitude: params.longitude,
        gpsAccuracyM: params.gpsAccuracyM,
        capturedAt: params.capturedAt,
        deviceInfo: params.deviceInfo || {},
        stampData: params.stampData || {},
      },
    }),
  });

  const uploadId = initRes.upload.id;
  for (let i = 0; i < totalChunks; i += 1) {
    const slice = blob.slice(i * chunkSize, Math.min(blob.size, (i + 1) * chunkSize));
    const buf = await slice.arrayBuffer();
    const res = await fetch(`${API_BASE}/api/evidence/uploads/${uploadId}/chunks/${i}`, {
      method: 'PUT',
      headers: {
        ...getAuthHeaders(),
        'Content-Type': 'application/octet-stream',
      },
      body: buf,
    });
    if (!res.ok) {
      throw new ApiError(res.status, `Chunk ${i} upload failed`, 'CHUNK_UPLOAD_FAILED');
    }
    onProgress?.(Math.round(((i + 1) / totalChunks) * 90));
  }

  const completeRes = await apiFetch<{ evidence: any; storageUsage: any }>(
    `/api/evidence/uploads/${uploadId}/complete`,
    { method: 'POST' }
  );
  onProgress?.(100);
  return completeRes;
}
