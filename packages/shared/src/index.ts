export interface Player {
    id: string;
    name: string;
    diceCount: number;
    // diceValues is optional as it is only sent to the specific player.
    // Other players will not receive this field.
    diceValues?: number[];
    isReady?: boolean;
}

export type RoundPhase = 'LOBBY' | 'BIDDING' | 'ROUND_END' | 'GAME_END';

export interface Bid {
    playerId: string;
    quantity: number;
    faceValue: number;
}

export interface GameState {
    id: string;
    players: Player[];
    currentTurnPlayerId: string | null;
    roundPhase: RoundPhase;
    lastBid?: Bid;
    // History of actions in the current round or previous rounds
    history: Array<{
        playerId: string;
        action: 'BID' | 'DUDO' | 'JOIN' | 'LEAVE' | 'ROUND_RESULT';
        details?: string;
        timestamp: number;
    }>;
    totalDiceCount: number;
}

export type WsMessageType = 'JOIN' | 'BID' | 'DUDO' | 'GAME_STATE' | 'ERROR' | 'WELCOME';

export interface WsMessage {
    type: WsMessageType;
    payload?: any;
}

export interface WelcomePayload {
    playerId: string;
}

export interface JoinPayload {
    name: string;
}

export interface BidPayload {
    quantity: number;
    faceValue: number;
}
