import type {
  BatchResponse,
  BrandConfig,
  HealthResponse,
  IdentificationResult,
  MetaResponse,
} from "../types/api";

async function parseError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
  } catch {
    // ignore JSON parse failure
  }
  return `Request failed (${res.status})`;
}

async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new Error(
      "Cannot reach the inference server. Make sure the backend is running on port 8000 (python app.py)."
    );
  }
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await apiFetch("/api/health");
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchMeta(): Promise<MetaResponse> {
  const res = await apiFetch("/api/meta");
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchBrand(): Promise<BrandConfig> {
  const res = await apiFetch("/api/brand");
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function saveBrand(config: BrandConfig): Promise<BrandConfig> {
  const res = await apiFetch("/api/brand", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function identifyAudio(
  file: Blob,
  filename: string,
  opts: { topK: number; numWindows: number; backend: "torch" | "onnx" }
): Promise<IdentificationResult> {
  const form = new FormData();
  form.append("file", file, filename);
  form.append("top_k", String(opts.topK));
  form.append("num_windows", String(opts.numWindows));
  form.append("backend", opts.backend);

  const res = await apiFetch("/api/identify", {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function identifyBatch(
  files: File[],
  opts: { topK: number; numWindows: number; backend: "torch" | "onnx" }
): Promise<BatchResponse> {
  const form = new FormData();
  files.forEach((f) => form.append("files", f, f.name));
  form.append("top_k", String(opts.topK));
  form.append("num_windows", String(opts.numWindows));
  form.append("backend", opts.backend);

  const res = await apiFetch("/api/identify/batch", {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}
