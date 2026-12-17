import fs from "node:fs/promises";
import path from "node:path";

const DEFAULT_BUCKET = "encceja-materials";

function getLocalStorageDir(): string | null {
  const mode = process.env.STORAGE_MODE?.trim().toLowerCase();
  const explicitDir = process.env.LOCAL_STORAGE_DIR?.trim();
  const hasSupabase = Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
  if (mode === "local" || explicitDir || !hasSupabase) {
    return path.resolve(explicitDir || path.resolve(process.cwd(), "storage"));
  }
  return null;
}

function resolveSafeLocalPath(baseDir: string, bucket: string, storagePath: string): string {
  const root = path.resolve(baseDir, bucket);
  const target = path.resolve(root, storagePath.replace(/^\/+/, ""));
  if (target !== root && !target.startsWith(`${root}${path.sep}`)) {
    throw new Error("Caminho de arquivo inválido.");
  }
  return target;
}

function getSupabaseConfig(): { url: string; serviceKey: string } {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY precisam estar configuradas no servidor.");
  }
  return { url, serviceKey };
}

function encodeStoragePath(storagePath: string): string {
  return storagePath
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

let bucketChecked = false;

/** Ensure the private PDF storage bucket exists in Supabase Storage. */
export async function ensureKnowledgeBucket(bucket = DEFAULT_BUCKET): Promise<void> {
  const localDir = getLocalStorageDir();
  if (localDir) {
    await fs.mkdir(path.resolve(localDir, bucket), { recursive: true });
    return;
  }
  if (bucketChecked) return;
  const { url, serviceKey } = getSupabaseConfig();
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  };

  const checkRes = await fetch(`${url}/storage/v1/bucket/${encodeURIComponent(bucket)}`, {
    method: "GET",
    headers,
  });

  if (checkRes.ok) {
    bucketChecked = true;
    return;
  }

  const createRes = await fetch(`${url}/storage/v1/bucket`, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      id: bucket,
      name: bucket,
      public: false,
      file_size_limit: 52428800, // 50 MB per PDF
      allowed_mime_types: ["application/pdf"],
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => "");
    // 409/Duplicate means another worker just created it
    if (!errText.includes("already exists") && createRes.status !== 409) {
      throw new Error(`Falha ao criar bucket '${bucket}' no Supabase Storage (${createRes.status}): ${errText}`);
    }
  }

  bucketChecked = true;
}

/** Upload a PDF buffer to Supabase Storage under the organized discipline path. */
export async function uploadPdfToStorage(
  storagePath: string,
  buffer: Buffer,
  bucket = DEFAULT_BUCKET,
): Promise<{ bucket: string; path: string }> {
  const localDir = getLocalStorageDir();
  if (localDir) {
    const filePath = resolveSafeLocalPath(localDir, bucket, storagePath);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer);
    return { bucket, path: storagePath };
  }

  await ensureKnowledgeBucket(bucket);
  const { url, serviceKey } = getSupabaseConfig();
  const encodedPath = encodeStoragePath(storagePath);

  const res = await fetch(`${url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/pdf",
      "x-upsert": "true",
    },
    body: new Uint8Array(buffer),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Falha ao enviar PDF para Supabase Storage (${res.status}): ${errText}`);
  }

  return { bucket, path: storagePath };
}

/** Download an original PDF buffer from Supabase Storage for processing. */
export async function downloadPdfFromStorage(
  storagePath: string,
  bucket = DEFAULT_BUCKET,
): Promise<Buffer> {
  const localDir = getLocalStorageDir();
  if (localDir) {
    const filePath = resolveSafeLocalPath(localDir, bucket, storagePath);
    return fs.readFile(filePath);
  }

  const { url, serviceKey } = getSupabaseConfig();
  const encodedPath = encodeStoragePath(storagePath);

  const res = await fetch(`${url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`, {
    method: "GET",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Falha ao baixar PDF do Supabase Storage (${res.status}): ${errText}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/** Delete a PDF from Supabase Storage. */
export async function deletePdfFromStorage(
  storagePath: string,
  bucket = DEFAULT_BUCKET,
): Promise<void> {
  const localDir = getLocalStorageDir();
  if (localDir) {
    const filePath = resolveSafeLocalPath(localDir, bucket, storagePath);
    await fs.rm(filePath, { force: true });
    return;
  }

  const { url, serviceKey } = getSupabaseConfig();
  const res = await fetch(`${url}/storage/v1/object/${encodeURIComponent(bucket)}`, {
    method: "DELETE",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefixes: [storagePath] }),
  });

  if (!res.ok && res.status !== 404) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Falha ao excluir PDF do Supabase Storage (${res.status}): ${errText}`);
  }
}

export { DEFAULT_BUCKET };
