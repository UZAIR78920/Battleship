// Purpose: Lobby page for listing and managing games
import React, { useState, useEffect, useContext } from 'react';
import { AuthContext, SocketContext } from '../App';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Header from '../components/Header';
import styles from './Lobby.module.css';
import { Plus, Play, Eye, Shield } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Lobby = () => {
  const { auth, logout } = useContext(AuthContext);
  const socket = useContext(SocketContext);
  const navigate = useNavigate();
  const [games, setGames] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadGames();

    if (socket) {
      socket.on('game_updated', () => {
        loadGames();
      });
    }

    return () => {
      if (socket) {
        socket.off('game_updated');
      }
    };
  }, [socket]);

  const loadGames = async () => {
    try {
      const response = await axios.get(`${API}/games`, {
        headers: { Authorization: `Bearer ${auth.token}` }
      });
      setGames(response.data);
    } catch (err) {
      console.error('Failed to load games', err);
    }
  };

  const createGame = async () => {
    setLoading(true);
    try {
      const response = await axios.post(`${API}/games`, {}, {
        headers: { Authorization: `Bearer ${auth.token}` }
      });
      navigate(`/game/${response.data.id}/place-ships`);
    } catch (err) {
      alert('Failed to create game');
    } finally {
      setLoading(false);
    }
  };

  const joinGame = async (gameId) => {
    setLoading(true);
    try {
      await axios.post(`${API}/games/${gameId}/join`, {}, {
        headers: { Authorization: `Bearer ${auth.token}` }
      });
      navigate(`/game/${gameId}/place-ships`);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to join game');
    } finally {
      setLoading(false);
    }
  };

  const viewGame = (gameId) => {
    navigate(`/game/${gameId}`);
  };

  const filteredGames = games.filter(game => {
    if (filter === 'all') return true;
    return game.status === filter;
  });

  const getStatusColor = (status) => {
    switch (status) {
      case 'waiting': return 'var(--color-neon-blue)';
      case 'placing_ships': return 'var(--color-neon-green)';
      case 'in_progress': return 'var(--color-neon-green)';
      case 'finished': return 'var(--text-secondary)';
      default: return 'var(--text-secondary)';
    }
  };

  const canJoin = (game) => {
    return game.status === 'waiting' && game.creator_id !== auth.user.id;
  };

  const canView = (game) => {
    return (game.creator_id === auth.user.id || game.opponent_id === auth.user.id) &&
           (game.status === 'placing_ships' || game.status === 'in_progress' || game.status === 'finished');
  };

  return (
    <div className={styles.container}>
      <Header onLogout={logout} onNavigate={() => navigate(auth.user.is_admin ? '/admin' : '/lobby')} />

      <div className={styles.content}>
        <div className={styles.topBar}>
          <h2 className={styles.heading}>GAME LOBBY</h2>
          <div className={styles.actions}>
            {auth.user.is_admin && (
              <button
                className={styles.adminButton}
                onClick={() => navigate('/admin')}
                data-testid="admin-dashboard-button"
              >
                <Shield size={20} />
                ADMIN
              </button>
            )}
            <button
              className={styles.createButton}
              onClick={createGame}
              disabled={loading}
              data-testid="create-game-button"
            >
              <Plus size={20} />
              CREATE GAME
            </button>
          </div>
        </div>

        <div className={styles.filters}>
          {['all', 'waiting', 'placing_ships', 'in_progress', 'finished'].map(f => (
            <button
              key={f}
              className={`${styles.filterButton} ${filter === f ? styles.activeFilter : ''}`}
              onClick={() => setFilter(f)}
              data-testid={`filter-${f}`}
            >
              {f.toUpperCase().replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className={styles.gameList}>
          {filteredGames.length === 0 ? (
            <div className={styles.empty} data-testid="no-games-message">No games found</div>
          ) : (
            filteredGames.map(game => (
              <div key={game.id} className={styles.gameCard} data-testid={`game-${game.id}`}>
                <div className={styles.gameInfo}>
                  <div className={styles.gameHeader}>
                    <span className={styles.gameId}>#{game.id.slice(0, 8)}</span>
                    <span
                      className={styles.gameStatus}
                      style={{ color: getStatusColor(game.status) }}
                    >
                      {game.status.toUpperCase().replace('_', ' ')}
                    </span>
                  </div>
                  <div className={styles.players}>
                    <div className={styles.player}>
                      <span className={styles.playerLabel}>Creator:</span>
                      <span className={styles.playerName}>{game.creator_username}</span>
                    </div>
                    <div className={styles.player}>
                      <span className={styles.playerLabel}>Opponent:</span>
                      <span className={styles.playerName}>{game.opponent_username || 'Waiting...'}</span>
                    </div>
                  </div>
                  <div className={styles.gameDate}>
                    Created: {new Date(game.created_at).toLocaleString()}
                  </div>
                </div>
                <div className={styles.gameActions}>
                  {canJoin(game) && (
                    <button
                      className={styles.joinButton}
                      onClick={() => joinGame(game.id)}
                      disabled={loading}
                      data-testid={`join-game-${game.id}`}
                    >
                      <Play size={18} />
                      JOIN
                    </button>
                  )}
                  {canView(game) && (
                    <button
                      className={styles.viewButton}
                      onClick={() => viewGame(game.id)}
                      data-testid={`view-game-${game.id}`}
                    >
                      <Eye size={18} />
                      VIEW
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default Lobby;
