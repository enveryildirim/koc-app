import { describe, expect, it, vi } from "vitest";
import { exchangeMcpToken } from "./mcp-oauth";

const db = vi.hoisted(() => ({
  mcpOAuthClient: { findUnique: vi.fn() },
  mcpOAuthGrant: { findFirst: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn(), findMany: vi.fn(async () => []) },
  $transaction: vi.fn(),
}));
vi.mock("@/shared/db", () => ({ prisma: db }));

describe("MCP OAuth refresh", () => {
  it("invalidates the connection when a parallel refresh already rotated the token", async () => {
    db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db));
    const resource = "https://ders.example/api/mcp";
    const callback = "https://istemci.example/callback";
    const clientId = "client";
    const grant = { id: "grant", codeHash: "hash", refreshVersion: 0, expiresAt: new Date("2099-01-01") };
    db.mcpOAuthClient.findUnique.mockResolvedValue({ id: clientId, authMethod: "none", secretHash: null });
    db.mcpOAuthGrant.findFirst.mockResolvedValueOnce(grant).mockResolvedValueOnce({ ...grant, codeHash: null, refreshVersion: 1 });
    db.mcpOAuthGrant.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    db.mcpOAuthGrant.deleteMany.mockResolvedValue({ count: 1 });

    const first = await exchangeMcpToken(new URLSearchParams({
      client_id: clientId, grant_type: "authorization_code", code: "fixture-code",
      code_verifier: "a".repeat(43), redirect_uri: callback, resource,
    }), null, resource);
    if (!first.refresh_token) throw new Error("The fixture could not create a refresh token.");
    const losingExchange = await exchangeMcpToken(new URLSearchParams({
      client_id: clientId, grant_type: "refresh_token", refresh_token: first.refresh_token, resource,
    }), null, resource);

    expect(losingExchange).toEqual({ error: "invalid_grant" });
    expect(db.mcpOAuthGrant.deleteMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: grant.id, clientId, resource, refreshVersion: { gt: 1 } }),
    });
  });
});
