export const labApi = "/api/lab";

function authorized(init, token) {
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", "Bearer " + token);
  return { ...init, headers, redirect: "error" };
}

export async function labRequest(path, init, token) {
  const response = await fetch(labApi + path, authorized(init, token));
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(typeof data.detail === "string" ? data.detail : response.status === 422 ? "invalid" : "failed");
  }
  return response.status === 204 ? null : response.json();
}

export async function labFile(path, name, token, signal, type) {
  const response = await fetch(labApi + path, authorized({ signal }, token));
  if (!response.ok) throw new Error("Unable to open dataset media");
  const blob = await response.blob();
  return new File([blob], name, { type: type ?? blob.type });
}

export function jsonRequest(method, body, signal) {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal };
}
