// Purpose: Main game page with dual boards and real-time gameplay
import React, { useState, useEffect, useContext } from 'react';
import { AuthContext, SocketContext } from '../App';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Header from '../components/Header';
import GameBoard from '../components/GameBoard';
import styles from './GamePage.module.css';
import { Target, Clock, Trophy } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const GamePage = () => {
  const { auth, logout } = useContext(AuthContext);
  const socket = useContext(SocketContext);
  const { gameId } = useParams();
  const navigate = useNavigate();
  
  const [game, setGame] = useState(null);
  const [myShips, setMyShips] = useState([]);
  const [moves, setMoves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [attacking, setAttacking] = useState(false);
  const [lastMove, setLastMove] = useState(null);

  useEffect(() => {
    loadGameData();

    if (socket) {
      socket.emit('join_game', { game_id: gameId });

      socket.on('move_made', (data) => {
        setLastMove(data.move);
        loadGameData();
      });

      socket.on('game_started', () => {
        loadGameData();
      });

      socket.on('game_over', () => {
        loadGameData();
      });

      return () => {
        socket.emit('leave_game', { game_id: gameId });
        socket.off('move_made');
        socket.off('game_started');
        socket.off('game_over');
      };
    }
  }, [socket, gameId]);

  const loadGameData = async () => {
    try {
      const [gameRes, shipsRes, movesRes] = await Promise.all([
        axios.get(`${API}/games/${gameId}`, {
          headers: { Authorization: `Bearer ${auth.token}` }
        }),
        axios.get(`${API}/games/${gameId}/ships`, {
          headers: { Authorization: `Bearer ${auth.token}` }
        }),
        axios.get(`${API}/games/${gameId}/moves`, {
          headers: { Authorization: `Bearer ${auth.token}` }
        })
      ]);

      setGame(gameRes.data);
      setMyShips(shipsRes.data);
      setMoves(movesRes.data);
    } catch (err) {
      console.error('Failed to load game data', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAttack = async (cell) => {
    if (!isMyTurn() || attacking || game.status !== 'in_progress') return;

    setAttacking(true);
    try {
      await axios.post(
        `${API}/games/${gameId}/move`,
        { cell },
        { headers: { Authorization: `Bearer ${auth.token}` } }
      );
      // Game data will be updated via socket
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to make move');
    } finally {
      setAttacking(false);
    }
  };

  const isMyTurn = () => {
    return game?.current_turn === auth.user.id;
  };

  const getOpponentId = () => {
    if (!game) return null;
    return game.creator_id === auth.user.id ? game.opponent_id : game.creator_id;
  };

  const getOpponentName = () => {
    if (!game) return '';
    return game.creator_id === auth.user.id ? game.opponent_username : game.creator_username;
  };

  const getMyMoves = () => {
    return moves.filter(m => m.player_id === auth.user.id);
  };

  const getOpponentMoves = () => {
    return moves.filter(m => m.player_id === getOpponentId());
  };

  const getMyCells = () => {
    return myShips.flatMap(ship => ship.cells);
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <Header onLogout={logout} onNavigate={() => navigate('/lobby')} showBackToLobby />
        <div className={styles.loading}>LOADING GAME...</div>
      </div>
    );
  }

  if (game.status === 'placing_ships') {
    return (
      <div className={styles.container}>
        <Header onLogout={logout} onNavigate={() => navigate('/lobby')} showBackToLobby />
        <div className={styles.waiting}>
          <Clock size={48} className={styles.waitingIcon} />
          <h2>WAITING FOR PLAYERS TO PLACE SHIPS</h2>
          <p>Both players must place their ships before the game can begin</p>
        </div>
      </div>
    );
  }

  if (game.status === 'waiting') {
    return (
      <div className={styles.container}>
        <Header onLogout={logout} onNavigate={() => navigate('/lobby')} showBackToLobby />
        <div className={styles.waiting}>
          <Clock size={48} className={styles.waitingIcon} />
          <h2>WAITING FOR OPPONENT</h2>
          <p>Game will start once another player joins</p>
        </div>
      </div>
    );
  }

  const myMoves = getMyMoves();
  const opponentMoves = getOpponentMoves();
  const myCells = getMyCells();

  return (
    <div className={styles.container}>
      <Header onLogout={logout} onNavigate={() => navigate('/lobby')} showBackToLobby />

      <div className={styles.content}>
        {game.status === 'finished' && (
          <div className={styles.gameOver} data-testid="game-over-banner">
            <Trophy size={32} />
            <h2>
              {game.winner_id === auth.user.id ? 'VICTORY!' : 'DEFEAT'}
            </h2>
            <p>
              {game.winner_id === auth.user.id 
                ? 'You destroyed all enemy ships!' 
                : `${getOpponentName()} destroyed all your ships!`}
            </p>
          </div>
        )}

        <div className={styles.gameInfo}>
          <div className={styles.turnIndicator} data-testid="turn-indicator">
            <Target size={24} />
            <span>
              {game.status === 'finished' 
                ? 'GAME OVER'
                : isMyTurn() 
                  ? 'YOUR TURN' 
                  : `${getOpponentName()}'S TURN`}
            </span>
          </div>
        </div>

        <div className={styles.boards}>
          <div className={styles.boardSection}>
            <div className={styles.boardHeader}>
              <h3>YOUR FLEET</h3>
              <div className={styles.playerInfo}>
                <div className={styles.avatar}>
                  {auth.user.username.charAt(0).toUpperCase()}
                </div>
                <span>{auth.user.username}</span>
              </div>
            </div>
            <GameBoard
              ships={myCells}
              moves={opponentMoves}
              isOpponentBoard={false}
              onCellClick={() => {}}
              disabled={true}
            />
            <div className={styles.stats}>
              <div className={styles.stat}>
                <span>Ships Remaining:</span>
                <span className={styles.statValue}>
                  {myShips.filter(s => !s.is_sunk).length} / {myShips.length}
                </span>
              </div>
            </div>
          </div>

          <div className={styles.boardSection}>
            <div className={styles.boardHeader}>
              <h3>ENEMY WATERS</h3>
              <div className={styles.playerInfo}>
                <div className={styles.avatar}>
                  {getOpponentName().charAt(0).toUpperCase()}
                </div>
                <span>{getOpponentName()}</span>
              </div>
            </div>
            <GameBoard
              ships={[]}
              moves={myMoves}
              isOpponentBoard={true}
              onCellClick={handleAttack}
              disabled={!isMyTurn() || attacking || game.status !== 'in_progress'}
            />
            <div className={styles.stats}>
              <div className={styles.stat}>
                <span>Shots Fired:</span>
                <span className={styles.statValue}>{myMoves.length}</span>
              </div>
              <div className={styles.stat}>
                <span>Hits:</span>
                <span className={styles.statValue}>
                  {myMoves.filter(m => m.result === 'hit' || m.result === 'sunk').length}
                </span>
              </div>
            </div>
          </div>
        </div>

        {lastMove && (
          <div className={styles.moveLog}>
            <h4>LAST MOVE:</h4>
            <p data-testid="last-move">
              {lastMove.player_id === auth.user.id ? 'You' : getOpponentName()} fired at {lastMove.cell} - {lastMove.result.toUpperCase()}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default GamePage;
