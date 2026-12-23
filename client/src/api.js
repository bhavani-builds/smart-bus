export const URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
export async function api(path, method = 'GET', body) {
  const token = sessionStorage.getItem('token');
  const res = await fetch(`${URL}/api/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
