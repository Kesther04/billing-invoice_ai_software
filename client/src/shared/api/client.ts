import axios from "axios";
import { VITE_API_URL } from "../constants/http";
import { clearAccessToken, getAccessToken, setAccessToken } from "../constants/tokenStore";

export const apiClient = axios.create({
  baseURL: VITE_API_URL,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true, // needed since backend has credentials: true
});

// runs before every request — always picks up the latest token
apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshInFlight: ReturnType<typeof requestRefresh> | null = null;

function requestRefresh() {
  return apiClient.post("/auth/refresh").then((response) => {
    setAccessToken(response.data.data.accessToken);
    return response.data;
  });
}

/** Each refresh replaces the refresh cookie, so two at once would make the
 *  second fail and sign the user out. Everyone shares one request instead. */
export function refreshSession() {
  refreshInFlight ??= requestRefresh().finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

/** Makes `error.message` something worth showing: the server's own
 *  explanation instead of "Request failed with status code 400". */
function withReadableMessage(error: any) {
  const fromServer = error.response?.data?.message;
  if (typeof fromServer === "string" && fromServer) error.message = fromServer;
  else if (!error.response) error.message = "We couldn't reach TraqBill. Check your internet connection and try again.";
  else error.message = "Something went wrong. Please try again.";
  return error;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    // A 401 from /auth/login means "wrong password", not "expired session".
    const isAuthRequest = originalRequest?.url?.startsWith("/auth/") && originalRequest.url !== "/auth/me";

    if (error.response?.status === 401 && originalRequest && !isAuthRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        await refreshSession(); // the request interceptor attaches the new token
      } catch (refreshError: any) {
        // Only a refused session means signed out; a network blip doesn't.
        if (refreshError.response?.status === 401) {
          clearAccessToken();
          window.location.href = "/auth/login";
        }
        return Promise.reject(withReadableMessage(error));
      }
      return apiClient(originalRequest);
    }

    return Promise.reject(withReadableMessage(error));
  }
);
