const AUTHORIZE_URL = "https://hevy.com/oauth/authorize";
const TOKEN_URL = "https://hevy.com/api/token";

export type HevyOAuthConfig = { clientId: string; clientSecret: string; redirectUri: string };

export type TokenSet = { accessToken: string; refreshToken: string; expiresAt: Date };

export class HevyOAuthError extends Error {
  constructor(readonly status: number) {
    super(`Hevy token endpoint returned HTTP ${status}`);
  }
}

export type HevyOAuth = ReturnType<typeof createHevyOAuth>;

export function createHevyOAuth(config: HevyOAuthConfig, fetchFn: typeof fetch = fetch) {
  async function requestTokens(params: Record<string, string>): Promise<TokenSet> {
    const res = await fetchFn(TOKEN_URL, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams({
        ...params,
        client_id: config.clientId,
        client_secret: config.clientSecret,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new HevyOAuthError(res.status);
    const body = (await res.json()) as Record<string, unknown>;
    if (typeof body.access_token !== "string" || typeof body.refresh_token !== "string") {
      throw new Error("Hevy token response is missing a token");
    }
    const expiresIn = typeof body.expires_in === "number" ? body.expires_in : 3600;
    return {
      accessToken: body.access_token,
      refreshToken: body.refresh_token,
      expiresAt: new Date(Date.now() + expiresIn * 1000),
    };
  }

  return {
    authorizeUrl(state: string): string {
      const url = new URL(AUTHORIZE_URL);
      url.searchParams.set("client_id", config.clientId);
      url.searchParams.set("redirect_uri", config.redirectUri);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("state", state);
      return url.toString();
    },
    exchangeCode: (code: string) =>
      requestTokens({ grant_type: "authorization_code", code, redirect_uri: config.redirectUri }),
    refresh: (refreshToken: string) =>
      requestTokens({ grant_type: "refresh_token", refresh_token: refreshToken }),
  };
}
