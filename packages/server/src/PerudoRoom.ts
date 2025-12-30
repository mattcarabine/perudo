import { DurableObject } from "cloudflare:workers";
import type { GameState, Player, WsMessage, WsMessageType, RoundPhase } from "@perudo/shared";

export class PerudoRoom extends DurableObject {
    private gameState: GameState;

    constructor(state: DurableObjectState, env: Env) {
        super(state, env);
        this.gameState = {
            id: state.id.toString(),
            players: [],
            currentTurnPlayerId: null,
            roundPhase: 'LOBBY',
            history: [],
            totalDiceCount: 0,
        };
    }

    async fetch(request: Request): Promise<Response> {
        try {
            if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
                return new Response("Expected Upgrade: websocket", { status: 426 });
            }

            const { 0: client, 1: server } = new WebSocketPair();

            // Accept the WebSocket connection
            this.ctx.acceptWebSocket(server);

            return new Response(null, { status: 101, webSocket: client });
        } catch (e: any) {
            return new Response(e.message || "Unknown DO error", { status: 500 });
        }
    }

    async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
        try {
            const data: WsMessage = JSON.parse(message as string);
            console.log(`[DO] Received message: ${data.type} from ${ws.deserializeAttachment()?.playerId || 'unknown'}`);

            switch (data.type) {
                case 'JOIN':
                    this.handleJoin(ws, data.payload);
                    break;
                case 'BID':
                    this.handleBid(ws, data.payload);
                    break;
                case 'DUDO':
                    this.handleDudo(ws);
                    break;
            }
        } catch (err) {
            console.error("[DO] Error handling message", err);
        }
    }

    async webSocketClose(ws: WebSocket, code: number, reason: string, wasClean: boolean) {
        // Handle disconnection - maybe remove player or mark as disconnected
        // For now, we will just broadcast updated state if necessary
    }

    private handleJoin(ws: WebSocket, payload: { name: string, playerId?: string }) {
        let playerId = payload.playerId;
        const existingPlayer = this.gameState.players.find(p => p.name === payload.name || (playerId && p.id === playerId));

        if (existingPlayer) {
            playerId = existingPlayer.id;
            console.log(`[DO] Player ${payload.name} re-joining with ID ${playerId}`);
        } else {
            playerId = crypto.randomUUID();
            console.log(`[DO] New player ${payload.name} joining with ID ${playerId}`);
            const newPlayer: Player = {
                id: playerId,
                name: payload.name,
                diceCount: 5,
                diceValues: [],
                isReady: true
            };
            this.gameState.players.push(newPlayer);
        }

        // Attach playerId to the socket
        ws.serializeAttachment({ playerId });

        ws.send(JSON.stringify({
            type: 'WELCOME',
            payload: { playerId }
        }));

        if (this.gameState.players.length >= 2 && this.gameState.roundPhase === 'LOBBY') {
            this.startRound();
        } else {
            this.broadcastState();
        }
    }

    private startRound() {
        this.gameState.roundPhase = 'BIDDING';
        this.gameState.lastBid = undefined;
        this.gameState.totalDiceCount = 0;

        // Roll dice for everyone
        this.gameState.players.forEach(p => {
            if (p.diceCount > 0) {
                p.diceValues = Array.from({ length: p.diceCount }, () => Math.ceil(Math.random() * 6));
                this.gameState.totalDiceCount += p.diceCount;
            } else {
                p.diceValues = [];
            }
        });

        // Set turn to first player / next player logic
        if (!this.gameState.currentTurnPlayerId) {
            this.gameState.currentTurnPlayerId = this.gameState.players[0].id;
        }

        this.gameState.history.push({
            playerId: 'SYSTEM',
            action: 'ROUND_RESULT',
            details: 'New round started',
            timestamp: Date.now()
        });

        this.broadcastState();
    }

    private handleBid(ws: WebSocket, payload: { quantity: number; faceValue: number }) {
        const attach = ws.deserializeAttachment();
        if (!attach || this.gameState.currentTurnPlayerId !== attach.playerId) {
            console.log(`[DO] Bid ignored: ${!attach ? 'No attachment' : 'Not your turn'}. Player: ${attach?.playerId}, Turn: ${this.gameState.currentTurnPlayerId}`);
            ws.send(JSON.stringify({ type: 'ERROR', payload: "It's not your turn or you're not identified." }));
            return;
        }

        // Validate Bid
        const lastBid = this.gameState.lastBid;
        let isValid = false;

        if (!lastBid) {
            isValid = true;
        } else {
            if (payload.quantity > lastBid.quantity) isValid = true;
            else if (payload.quantity === lastBid.quantity && payload.faceValue > lastBid.faceValue) isValid = true;
        }

        if (!isValid) {
            console.log(`[DO] Invalid bid from ${attach.playerId}: ${payload.quantity}x${payload.faceValue}`);
            ws.send(JSON.stringify({ type: 'ERROR', payload: 'Invalid bid' }));
            return;
        }

        this.gameState.lastBid = {
            playerId: attach.playerId,
            quantity: payload.quantity,
            faceValue: payload.faceValue
        };

        this.gameState.history.push({
            playerId: attach.playerId,
            action: 'BID',
            details: `${payload.quantity} x ${payload.faceValue}'s`,
            timestamp: Date.now()
        });

        this.advanceTurn();
        this.broadcastState();
    }

    private handleDudo(ws: WebSocket) {
        const attach = ws.deserializeAttachment();
        if (!attach || this.gameState.currentTurnPlayerId !== attach.playerId) return;
        if (!this.gameState.lastBid) return;

        // Reveal Logic
        const allDice = this.gameState.players.flatMap(p => p.diceValues || []);
        const targetFace = this.gameState.lastBid.faceValue;
        // Count exact matches + 1s (Aces are wild)
        const count = allDice.filter(d => d === targetFace || d === 1).length;

        const bidQuantity = this.gameState.lastBid.quantity;

        let loserId: string;
        if (count >= bidQuantity) {
            // Bid was correct/safe. Caller (Dudo-er) loses.
            loserId = attach.playerId;
        } else {
            // Bid was wrong. Bidder loses.
            loserId = this.gameState.lastBid.playerId;
        }

        // Decrement dice
        const loser = this.gameState.players.find(p => p.id === loserId);
        if (loser) {
            loser.diceCount--;
        }

        this.gameState.history.push({
            playerId: attach.playerId,
            action: 'DUDO',
            details: `Called Dudo! There were ${count} matching dice vs bid ${bidQuantity}. ${loser?.name} lost a die.`,
            timestamp: Date.now()
        });

        // Check for Game Over
        const activePlayers = this.gameState.players.filter(p => p.diceCount > 0);
        if (activePlayers.length === 1) {
            this.gameState.roundPhase = 'GAME_END';
            this.gameState.history.push({
                playerId: activePlayers[0].id,
                action: 'ROUND_RESULT',
                details: `Game Over! ${activePlayers[0].name} wins!`,
                timestamp: Date.now()
            });
        } else {
            this.gameState.roundPhase = 'ROUND_END';
            this.startRound();
        }

        this.broadcastState();
    }

    private advanceTurn() {
        const currentIdx = this.gameState.players.findIndex(p => p.id === this.gameState.currentTurnPlayerId);
        if (currentIdx === -1) return;

        let nextIdx = (currentIdx + 1) % this.gameState.players.length;

        // Skip eliminated players
        // Safety check to avoid infinite loop if everyone eliminated (shouldn't happen)
        let attempts = 0;
        while (this.gameState.players[nextIdx].diceCount === 0 && attempts < this.gameState.players.length) {
            nextIdx = (nextIdx + 1) % this.gameState.players.length;
            attempts++;
        }

        this.gameState.currentTurnPlayerId = this.gameState.players[nextIdx].id;
    }

    private broadcastState() {
        const websockets = this.ctx.getWebSockets();
        console.log(`[DO] Broadcasting state to ${websockets.length} clients`);

        for (const ws of websockets) {
            try {
                const attach = ws.deserializeAttachment();
                const playerId = attach ? attach.playerId : null;

                const safeState = JSON.parse(JSON.stringify(this.gameState)) as GameState;

                safeState.players.forEach(p => {
                    if (p.id !== playerId) {
                        delete p.diceValues;
                    }
                });

                ws.send(JSON.stringify({
                    type: 'GAME_STATE',
                    payload: safeState
                }));
            } catch (e) {
                console.error("[DO] Failed to broadcast to a socket", e);
            }
        }
    }
}
