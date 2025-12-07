// Purpose: Header component with user info and navigation
import React, { useContext } from 'react';
import { AuthContext } from '../App';
import styles from './Header.module.css';
import { LogOut, Shield, ArrowLeft } from 'lucide-react';

const Header = ({ onLogout, onNavigate, showBackToLobby = false }) => {
  const { auth } = useContext(AuthContext);

  return (
    <header className={styles.header}>
      <div className={styles.content}>
        <div className={styles.left}>
          {showBackToLobby && (
            <button
              className={styles.backButton}
              onClick={onNavigate}
              data-testid="back-to-lobby-button"
            >
              <ArrowLeft size={20} />
              LOBBY
            </button>
          )}
          <h1 className={styles.title}>BATTLESHIP</h1>
        </div>

        <div className={styles.right}>
          <div className={styles.userInfo}>
            <div className={styles.avatar}>
              {auth?.user?.is_admin ? <Shield size={20} /> : auth?.user?.username?.charAt(0).toUpperCase()}
            </div>
            <div className={styles.userDetails}>
              <span className={styles.username} data-testid="header-username">{auth?.user?.username}</span>
              {auth?.user?.is_admin && <span className={styles.badge}>ADMIN</span>}
            </div>
          </div>
          <button
            className={styles.logoutButton}
            onClick={onLogout}
            data-testid="logout-button"
          >
            <LogOut size={20} />
          </button>
        </div>
      </div>
    </header>
  );
};

export default Header;
