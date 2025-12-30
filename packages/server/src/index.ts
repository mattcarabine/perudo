import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { PerudoRoom } from './PerudoRoom';

const app = new Hono();

// WebSocket Upgrade - handled before CORS to avoid immutable header errors
app.get('/api/game/:id/ws', async (c) => {
    const idStr = c.req.param('id');
    let id;
    try {
        // @ts-ignore
        id = c.env.PERUDO_ROOM.idFromString(idStr);
    } catch (e) {
        return c.text('Invalid Game ID', 400);
    }

    try {
        // @ts-ignore
        const stub = c.env.PERUDO_ROOM.get(id);
        return await stub.fetch(c.req.raw);
    } catch (e: any) {
        return c.text(`Routing Error: ${e.message}`, 500);
    }
});

app.use('*', cors());

// List Games
app.get('/api/game', async (c) => {
    // @ts-ignore
    const games = await c.env.PERUDO_LOBBY.list();
    return c.json(games.keys);
});

// Create Game
app.post('/api/game', async (c) => {
    const body = await c.req.json();
    // @ts-ignore
    const id = c.env.PERUDO_ROOM.newUniqueId();
    const gameId = id.toString();

    // Store metadata in KV
    // @ts-ignore
    await c.env.PERUDO_LOBBY.put(gameId, JSON.stringify({
        name: body.name,
        creator: body.creator,
        createdAt: Date.now()
    }), {
        expirationTtl: 3600
    });

    return c.json({ gameId });
});

export { PerudoRoom };
export default app;
