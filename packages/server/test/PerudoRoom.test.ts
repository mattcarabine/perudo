import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";

describe("PerudoRoom", () => {
    it("instantiates DO", async () => {
        const id = env.PERUDO_ROOM.newUniqueId();
        const stub = env.PERUDO_ROOM.get(id);
        expect(stub).toBeDefined();

        const resp = await stub.fetch("http://localhost/game", {
            headers: { Upgrade: "websocket" }
        });
        expect(resp.status).toBe(101);
    });
});
