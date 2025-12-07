// Purpose: Login page with authentication
import React, { useState, useContext } from 'react';
import { AuthContext } from '../App';
import axios from 'axios';
import styles from './Login.module.css';
import { Ship } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Login = () => {
  const { login } = useContext(AuthContext);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await axios.post(`${API}/auth/login`, {
        username,
        password
      });
      login(response.data.access_token, response.data.user);
    } catch (err) {
      setError(err.response?.data?.detail || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.background}></div>
      <div className={styles.loginCard}>
        <div className={styles.header}>
          <Ship className={styles.icon} size={48} />
          <h1 className={styles.title} data-testid="login-title">BATTLESHIP</h1>
          <p className={styles.subtitle}>TACTICAL NAVAL WARFARE</p>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.inputGroup}>
            <label htmlFor="username">USERNAME</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
              data-testid="username-input"
            />
          </div>

          <div className={styles.inputGroup}>
            <label htmlFor="password">PASSWORD</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              data-testid="password-input"
            />
          </div>

          {error && (
            <div className={styles.error} data-testid="login-error">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={styles.submitButton}
            data-testid="login-submit-button"
          >
            {loading ? 'ACCESSING...' : 'LOGIN'}
          </button>
        </form>

        <div className={styles.footer}>
          <p>Default Admin: admin / admin123</p>
        </div>
      </div>
    </div>
  );
};

export default Login;
