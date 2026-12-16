export async function boundedText(request: Request, maxBytes = 16384) {
  if (Number(request.headers.get("content-length") || 0) > maxBytes)
    throw Error("BODY_TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw Error("BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}
export async function boundedJson(
  request: Request,
): Promise<Record<string, unknown>> {
  const value = JSON.parse(await boundedText(request));
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("INVALID");
  return value;
}
