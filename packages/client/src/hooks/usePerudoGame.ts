import { useEffect, useRef, useState, useCallback } from 'react';
import type { GameState, WsMessage } from '@perudo/shared';

export const usePerudoGame = (gameId: string | null) => {
    const [gameState, setGameState] = useState<GameState | null>(null);
    const [playerId, setPlayerId] = useState<string | null>(() => localStorage.getItem(`perudo_playerId_${gameId}`));
    const [isConnected, setIsConnected] = useState(false);

    const wsRef = useRef<WebSocket | null>(null);

    useEffect(() => {
        if (!gameId) return;

        // In dev, assuming localhost:8787. In prod, use relative or env var.
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const host = 'localhost:8787'; // Should be configurable
        const url = `${protocol}//${host}/api/game/${gameId}/ws`;

        const ws = new WebSocket(url);
        wsRef.current = ws;

        ws.onopen = () => {
            setIsConnected(true);
        };

        ws.onmessage = (event) => {
            try {
                const message: WsMessage = JSON.parse(event.data);
                if (message.type === 'GAME_STATE') {
                    setGameState(message.payload);
                } else if (message.type === 'WELCOME') {
                    const id = message.payload.playerId;
                    setPlayerId(id);
                    localStorage.setItem(`perudo_playerId_${gameId}`, id);
                } else if (message.type === 'ERROR') {
                    console.error("Game Error:", message.payload);
                }
            } catch (e) {
                console.error("Failed to parse message", e);
            }
        };

        ws.onclose = () => {
            setIsConnected(false);
        };

        return () => {
            ws.close();
        };
    }, [gameId]);

    const joinGame = useCallback((name: string) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
            const existingId = localStorage.getItem(`perudo_playerId_${gameId}`);
            wsRef.current.send(JSON.stringify({
                type: 'JOIN',
                payload: { name, playerId: existingId }
            }));
        }
    }, [gameId]);

    const placeBid = useCallback((quantity: number, faceValue: number) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({
                type: 'BID',
                payload: { quantity, faceValue }
            }));
        }
    }, []);

    const callDudo = useCallback(() => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({
                type: 'DUDO'
            }));
        }
    }, []);

    const myHand = gameState?.players.find(p => p.id === playerId)?.diceValues || [];
    const isMyTurn = gameState?.currentTurnPlayerId === playerId;

    return {
        gameState,
        isConnected,
        playerId,
        myHand,
        isMyTurn,
        joinGame,
        placeBid,
        callDudo
    };
};
