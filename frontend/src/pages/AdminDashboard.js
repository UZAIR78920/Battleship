// Purpose: Admin dashboard for user and game management
import React, { useState, useEffect, useContext } from 'react';
import { AuthContext } from '../App';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Header from '../components/Header';
import styles from './AdminDashboard.module.css';
import { UserPlus, Trash2, Users, Gamepad2 } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const AdminDashboard = () => {
  const { auth, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [games, setGames] = useState([]);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('users');

  useEffect(() => {
    loadUsers();
    loadGames();
  }, []);

  const loadUsers = async () => {
    try {
      const response = await axios.get(`${API}/admin/users`, {
        headers: { Authorization: `Bearer ${auth.token}` }
      });
      setUsers(response.data);
    } catch (err) {
      console.error('Failed to load users', err);
    }
  };

  const loadGames = async () => {
    try {
      const response = await axios.get(`${API}/admin/games`, {
        headers: { Authorization: `Bearer ${auth.token}` }
      });
      setGames(response.data);
    } catch (err) {
      console.error('Failed to load games', err);
    }
  };

  const createUser = async (e) => {
    e.preventDefault();
    setError('');

    try {
      await axios.post(`${API}/admin/users`, 
        { username: newUsername, password: newPassword },
        { headers: { Authorization: `Bearer ${auth.token}` } }
      );
      setNewUsername('');
      setNewPassword('');
      setShowCreateUser(false);
      loadUsers();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create user');
    }
  };

  const deleteUser = async (userId) => {
    if (!window.confirm('Are you sure you want to delete this user?')) return;

    try {
      await axios.delete(`${API}/admin/users/${userId}`, {
        headers: { Authorization: `Bearer ${auth.token}` }
      });
      loadUsers();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to delete user');
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'waiting': return 'var(--color-neon-blue)';
      case 'placing_ships': return 'var(--color-neon-green)';
      case 'in_progress': return 'var(--color-neon-green)';
      case 'finished': return 'var(--text-secondary)';
      default: return 'var(--text-secondary)';
    }
  };

  return (
    <div className={styles.container}>
      <Header onLogout={logout} onNavigate={() => navigate('/lobby')} showBackToLobby />
      
      <div className={styles.content}>
        <div className={styles.tabs}>
          <button
            className={`${styles.tab} ${activeTab === 'users' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('users')}
            data-testid="users-tab"
          >
            <Users size={20} />
            USERS ({users.length})
          </button>
          <button
            className={`${styles.tab} ${activeTab === 'games' ? styles.activeTab : ''}`}
            onClick={() => setActiveTab('games')}
            data-testid="games-tab"
          >
            <Gamepad2 size={20} />
            GAMES ({games.length})
          </button>
        </div>

        {activeTab === 'users' && (
          <div className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2>USER MANAGEMENT</h2>
              <button
                className={styles.createButton}
                onClick={() => setShowCreateUser(!showCreateUser)}
                data-testid="create-user-button"
              >
                <UserPlus size={20} />
                CREATE USER
              </button>
            </div>

            {showCreateUser && (
              <form onSubmit={createUser} className={styles.createForm}>
                <input
                  type="text"
                  placeholder="Username"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  required
                  data-testid="new-username-input"
                />
                <input
                  type="password"
                  placeholder="Password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  data-testid="new-password-input"
                />
                <button type="submit" data-testid="submit-new-user">CREATE</button>
                {error && <div className={styles.error}>{error}</div>}
              </form>
            )}

            <div className={styles.table}>
              <div className={styles.tableHeader}>
                <div>USERNAME</div>
                <div>TYPE</div>
                <div>CREATED</div>
                <div>ACTIONS</div>
              </div>
              {users.map(user => (
                <div key={user.id} className={styles.tableRow} data-testid={`user-row-${user.username}`}>
                  <div>{user.username}</div>
                  <div>{user.is_admin ? 'ADMIN' : 'USER'}</div>
                  <div>{new Date(user.created_at).toLocaleDateString()}</div>
                  <div>
                    {!user.is_admin && (
                      <button
                        className={styles.deleteButton}
                        onClick={() => deleteUser(user.id)}
                        data-testid={`delete-user-${user.username}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'games' && (
          <div className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2>GAME MANAGEMENT</h2>
            </div>

            <div className={styles.table}>
              <div className={styles.tableHeader}>
                <div>CREATOR</div>
                <div>OPPONENT</div>
                <div>STATUS</div>
                <div>CREATED</div>
              </div>
              {games.map(game => (
                <div key={game.id} className={styles.tableRow} data-testid={`game-row-${game.id}`}>
                  <div>{game.creator_username}</div>
                  <div>{game.opponent_username || '-'}</div>
                  <div style={{ color: getStatusColor(game.status) }}>
                    {game.status.toUpperCase().replace('_', ' ')}
                  </div>
                  <div>{new Date(game.created_at).toLocaleDateString()}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;
