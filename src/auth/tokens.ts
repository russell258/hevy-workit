import { eq, sql } from "drizzle-orm";
import type { Cipher } from "../crypto.ts";
import type { Db } from "../db/client.ts";
import { oauthTokens, users } from "../db/schema.ts";
import { HevyApiError, type HevyUser } from "../hevy/client.ts";
import { HevyOAuthError, type HevyOAuth, type TokenSet } from "../hevy/oauth.ts";

const REFRESH_MARGIN_MS = 2 * 60 * 1000;

/** The user has to connect Hevy again: no stored tokens, or Hevy rejected the refresh token. */
export class ReconnectRequiredError extends Error {
  constructor() {
    super("Hevy connection expired; the user must reconnect");
  }
}

/** Retrying won't help: the user has to connect Hevy again. */
export const lostAccess = (err: unknown) =>
  err instanceof ReconnectRequiredError || (err instanceof HevyApiError && (err.status === 401 || err.status === 403));

export type TokenStore = ReturnType<typeof createTokenStore>;

export function createTokenStore(db: Db, oauth: Pick<HevyOAuth, "refresh">, cipher: Cipher) {
  const encryptTokens = (tokens: TokenSet) => ({
    accessTokenEnc: cipher.encrypt(tokens.accessToken),
    refreshTokenEnc: cipher.encrypt(tokens.refreshToken),
    expiresAt: tokens.expiresAt,
    updatedAt: new Date(),
  });

  const lockUser = (tx: Pick<Db, "execute">, userId: string) =>
    tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);

  const isFresh = (row: { expiresAt: Date }) => row.expiresAt.getTime() - Date.now() > REFRESH_MARGIN_MS;

  return {
    async saveLogin(hevyUser: HevyUser, tokens: TokenSet): Promise<string> {
      return db.transaction(async (tx) => {
        const profile = { username: hevyUser.username, isPro: hevyUser.isPro, units: hevyUser.weightUnit, deliveryError: null, disconnectedAt: null };
        const [user] = await tx
          .insert(users)
          .values({ hevyUserId: hevyUser.id, ...profile })
          .onConflictDoUpdate({ target: users.hevyUserId, set: profile })
          .returning({ id: users.id });
        const userId = user!.id;
        const encrypted = encryptTokens(tokens);
        await tx
          .insert(oauthTokens)
          .values({ userId, ...encrypted })
          .onConflictDoUpdate({ target: oauthTokens.userId, set: encrypted });
        return userId;
      });
    },

    async getAccessToken(userId: string): Promise<string> {
      const [current] = await db.select().from(oauthTokens).where(eq(oauthTokens.userId, userId));
      if (!current) throw new ReconnectRequiredError();
      if (isFresh(current)) return cipher.decrypt(current.accessTokenEnc);

      // Refresh tokens work once, so refreshes are serialised per user and the
      // new pair is committed before anyone uses it.
      return db.transaction(async (tx) => {
        await lockUser(tx, userId);
        const [row] = await tx.select().from(oauthTokens).where(eq(oauthTokens.userId, userId)).for("update");
        if (!row) throw new ReconnectRequiredError();
        if (isFresh(row)) return cipher.decrypt(row.accessTokenEnc);

        let tokens: TokenSet;
        try {
          tokens = await oauth.refresh(cipher.decrypt(row.refreshTokenEnc));
        } catch (err) {
          if (err instanceof HevyOAuthError && (err.status === 400 || err.status === 401)) {
            throw new ReconnectRequiredError();
          }
          throw err;
        }
        await tx.update(oauthTokens).set(encryptTokens(tokens)).where(eq(oauthTokens.userId, userId));
        return tokens.accessToken;
      });
    },
  };
}
