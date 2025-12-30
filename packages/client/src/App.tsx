import { useState, useEffect } from 'react';
import { usePerudoGame } from './hooks/usePerudoGame';

const API_HOST = 'http://localhost:8787';

function App() {
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [lobbyGames, setLobbyGames] = useState<string[]>([]);
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('perudo_name') || '');

  useEffect(() => {
    localStorage.setItem('perudo_name', playerName);
  }, [playerName]);

  // Lobby Polling
  useEffect(() => {
    if (selectedGameId) return;

    const fetchGames = async () => {
      try {
        const res = await fetch(`${API_HOST}/api/game`);
        const data = await res.json();
        // data is { name, expiration, metadata }[] from KV.list
        setLobbyGames(data.map((k: any) => k.name));
      } catch (e) {
        console.error('Failed to fetch lobby:', e);
      }
    };

    fetchGames();
    const interval = setInterval(fetchGames, 5000);
    return () => clearInterval(interval);
  }, [selectedGameId]);

  const createGame = async () => {
    if (!playerName.trim()) return alert("Please enter your name first");

    try {
      const res = await fetch(`${API_HOST}/api/game`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `${playerName}'s Table`, creator: playerName })
      });
      const data = await res.json();
      setSelectedGameId(data.gameId);
    } catch (e) {
      console.error('Failed to create game:', e);
    }
  };

  const joinLobbyGame = (id: string) => {
    if (!playerName.trim()) return alert("Please enter your name first");
    setSelectedGameId(id);
  };

  if (!selectedGameId) {
    return (
      <div className="min-h-screen bg-[#0f172a] text-slate-200 flex flex-col items-center justify-center p-6 font-geist">
        <div className="max-w-4xl w-full">
          <header className="text-center mb-12">
            <h1 className="text-6xl font-black mb-4 tracking-tighter bg-gradient-to-r from-amber-400 to-orange-600 bg-clip-text text-transparent">
              PERUDO
            </h1>
            <p className="text-slate-400 text-lg">The classic game of dice and deception.</p>
          </header>

          <main className="grid gap-8">
            <section className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 p-8 rounded-3xl shadow-2xl relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:opacity-20 transition-opacity">
                <div className="text-8xl rotate-12">🎲</div>
              </div>

              <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                Get Started
              </h2>

              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Display Name</label>
                  <input
                    type="text"
                    placeholder="E.g. Captain Hook"
                    className="w-full bg-slate-900/50 border border-slate-700 px-4 py-3 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none transition-all text-lg"
                    value={playerName}
                    onChange={e => setPlayerName(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <button
                    onClick={createGame}
                    className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-8 py-3 rounded-xl transition-all shadow-lg active:scale-95 disabled:opacity-50"
                    disabled={!playerName.trim()}
                  >
                    Start New Game
                  </button>
                </div>
              </div>
            </section>

            <section>
              <h2 className="text-xl font-bold mb-4 px-2 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Active Tables
              </h2>

              {lobbyGames.length === 0 ? (
                <div className="bg-slate-800/30 border border-dashed border-slate-700 p-12 rounded-3xl text-center text-slate-500">
                  <p>No tables found. Why don't you start one?</p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {lobbyGames.map(id => (
                    <div
                      key={id}
                      className="group bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 p-6 rounded-2xl hover:border-amber-500/50 hover:bg-slate-800 transition-all flex justify-between items-center"
                    >
                      <div>
                        <h3 className="font-bold text-lg">Table #{id.slice(0, 5).toUpperCase()}</h3>
                        <p className="text-xs text-slate-500 font-mono">{id}</p>
                      </div>
                      <button
                        onClick={() => joinLobbyGame(id)}
                        className="bg-slate-700 group-hover:bg-amber-600 px-6 py-2 rounded-xl text-sm font-bold transition-all"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </main>

          <footer className="mt-16 text-center text-slate-500 text-sm">
            <p>&copy; 2025 Perudo Online • Built for deception</p>
          </footer>
        </div>
      </div>
    );
  }

  return <GameRoom gameId={selectedGameId} playerName={playerName} onLeave={() => setSelectedGameId(null)} />;
}

function GameRoom({ gameId, playerName, onLeave }: { gameId: string, playerName: string, onLeave: () => void }) {
  const { gameState, isConnected, joinGame, placeBid, callDudo, myHand, isMyTurn } = usePerudoGame(gameId);
  const [bidQuantity, setBidQuantity] = useState(1);
  const [bidFace, setBidFace] = useState(2);

  useEffect(() => {
    if (isConnected && playerName) {
      joinGame(playerName);
    }
  }, [isConnected, playerName, joinGame]);

  if (!gameState) {
    return (
      <div className="min-h-screen bg-[#0f172a] text-white flex flex-col items-center justify-center">
        <div className="w-16 h-16 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-slate-400 animate-pulse font-bold uppercase tracking-widest">Connecting to Table...</p>
      </div>
    );
  }

  const currentPlayer = gameState.players.find(p => p.id === gameState.currentTurnPlayerId);

  return (
    <div className="min-h-screen bg-[#064e3b] text-white font-geist flex flex-col">
      <nav className="p-4 bg-black/20 backdrop-blur-md flex justify-between items-center border-b border-white/5">
        <div className="flex items-center gap-4">
          <button onClick={onLeave} className="text-white/60 hover:text-white transition-colors">
            &larr; Exit Table
          </button>
          <div className="h-6 w-px bg-white/10"></div>
          <div>
            <span className="text-xs text-white/40 uppercase font-black block">Table ID</span>
            <span className="font-mono text-amber-400">{gameId.slice(0, 8)}</span>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="text-right">
            <span className="text-xs text-white/40 uppercase font-black block">Phase</span>
            <span className="text-emerald-300 font-bold">{gameState.roundPhase}</span>
          </div>
          <div className={`w-3 h-3 rounded-full ${isConnected ? 'bg-emerald-500 shadow-[0_0_10px_#10b981]' : 'bg-red-500'}`}></div>
        </div>
      </nav>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-4 gap-6 p-6">
        {/* Left Side: Players */}
        <div className="lg:col-span-1 space-y-4">
          <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300/60 mb-2">Players</h3>
          <div className="space-y-2">
            {gameState.players.map(p => (
              <div
                key={p.id}
                className={`p-4 rounded-2xl border transition-all ${p.id === gameState.currentTurnPlayerId
                  ? "bg-amber-400/10 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.1)] scale-102"
                  : "bg-black/20 border-white/5"
                  }`}
              >
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${p.id === gameState.currentTurnPlayerId ? 'bg-amber-400 animate-pulse' : 'bg-transparent'}`}></div>
                    <span className={`font-bold ${p.id === gameState.currentTurnPlayerId ? 'text-amber-400' : ''}`}>
                      {p.name} {p.name === playerName ? '(You)' : ''}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {Array.from({ length: p.diceCount }).map((_, i) => (
                      <div key={i} className="w-1.5 h-1.5 rounded-full bg-white/40"></div>
                    ))}
                  </div>
                </div>
                {p.id === gameState.currentTurnPlayerId && (
                  <div className="mt-2 text-[10px] font-black uppercase text-amber-400 tracking-tighter animate-pulse">
                    CURRENT TURN
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Center: Table & Action */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* Last Bid Display */}
          <div className="flex-1 bg-black/20 rounded-[3rem] border border-white/5 flex flex-col items-center justify-center p-8 relative overflow-hidden">
            <div className="absolute inset-0 opacity-5 pointer-events-none">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[20rem] font-black">🎲</div>
            </div>

            <h3 className="text-emerald-300/60 text-xs font-black uppercase tracking-widest mb-8">On the Table</h3>

            {gameState.lastBid ? (
              <div className="text-center">
                <div className="flex items-center justify-center gap-4 mb-2">
                  <span className="text-8xl font-black text-white">{gameState.lastBid.quantity}</span>
                  <span className="text-4xl text-emerald-300">×</span>
                  <div className="w-24 h-24 bg-white rounded-2xl flex items-center justify-center text-5xl text-black shadow-2xl rotate-3 transform">
                    {gameState.lastBid.faceValue}
                  </div>
                </div>
                <p className="text-emerald-300/60 font-medium">Last bid by {gameState.players.find(p => p.id === gameState.lastBid?.playerId)?.name}</p>
              </div>
            ) : (
              <div className="text-center text-white/20">
                <div className="text-6xl mb-4">😶</div>
                <p className="text-xl font-bold italic">Waiting for someone to speak...</p>
              </div>
            )}
          </div>

          {/* Player Actions */}
          <div className="bg-white/10 backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-2xl">
            {isMyTurn ? (
              <div className="space-y-6">
                <div className="flex justify-between items-end gap-4">
                  <div className="flex-1 space-y-2">
                    <label className="text-[10px] font-black uppercase text-emerald-300 tracking-widest">Quantity</label>
                    <input
                      type="number"
                      min="1"
                      className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-2xl font-bold focus:ring-2 focus:ring-amber-500 outline-none"
                      value={bidQuantity}
                      onChange={e => setBidQuantity(Number(e.target.value))}
                    />
                  </div>
                  <div className="text-3xl font-light mb-2 text-white/20">×</div>
                  <div className="flex-1 space-y-2">
                    <label className="text-[10px] font-black uppercase text-emerald-300 tracking-widest">Die Face</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[1, 2, 3, 4, 5, 6].map(f => (
                        <button
                          key={f}
                          onClick={() => setBidFace(f)}
                          className={`h-12 rounded-xl flex items-center justify-center text-xl font-bold transition-all ${bidFace === f ? 'bg-amber-500 text-white border-amber-400' : 'bg-black/40 border border-white/5 hover:bg-black/60'
                            }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <button
                    onClick={() => placeBid(bidQuantity, bidFace)}
                    className="bg-amber-500 hover:bg-amber-400 text-white font-black py-4 rounded-2xl shadow-lg shadow-amber-900/40 transition-all active:scale-95"
                  >
                    PLACE BID
                  </button>
                  <button
                    onClick={callDudo}
                    disabled={!gameState.lastBid}
                    className="bg-red-600 hover:bg-red-500 disabled:opacity-30 text-white font-black py-4 rounded-2xl shadow-lg shadow-red-900/40 transition-all active:scale-95"
                  >
                    DUDO!
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-white/40">
                <div className="animate-pulse mb-2 text-lg font-bold">Waiting for {currentPlayer?.name}...</div>
                <div className="text-xs uppercase tracking-tighter">Your turn is next, keep a straight face</div>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Hand & Log */}
        <div className="lg:col-span-1 flex flex-col gap-6">
          <div className="bg-emerald-800/50 rounded-3xl p-6 border border-white/5">
            <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300/60 mb-4">Your Hand</h3>
            <div className="flex flex-wrap gap-2 justify-center">
              {myHand.length > 0 ? (
                myHand.map((val, i) => (
                  <div key={i} className="w-14 h-14 bg-white text-black flex items-center justify-center text-3xl font-bold rounded-xl shadow-lg border-b-4 border-gray-300 transform hover:-translate-y-1 transition-transform">
                    {val}
                  </div>
                ))
              ) : (
                <div className="text-white/20 italic text-sm">No dice left... You're out!</div>
              )}
            </div>
          </div>

          <div className="flex-1 bg-black/20 rounded-3xl p-6 border border-white/5 flex flex-col min-h-[300px]">
            <h3 className="text-xs font-black uppercase tracking-widest text-emerald-300/60 mb-4">Game Feed</h3>
            <div className="flex-1 overflow-y-auto space-y-3 pr-2 scrollbar-thin scrollbar-thumb-white/10">
              {gameState.history.length === 0 && <p className="text-white/20 text-xs text-center mt-10 italic">Quiet at the table...</p>}
              {gameState.history.slice().reverse().map((h, i) => (
                <div key={i} className="bg-white/5 p-3 rounded-xl border border-white/5 text-xs animate-in slide-in-from-right duration-300">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-bold text-emerald-300">
                      {gameState.players.find(p => p.id === h.playerId)?.name || 'System'}
                    </span>
                    <span className="text-[10px] opacity-40">
                      {new Date(h.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="text-white/80 leading-relaxed font-mono">
                    <span className="uppercase text-[9px] font-black mr-2 bg-emerald-500/20 px-1 rounded">{h.action}</span>
                    {h.details}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
