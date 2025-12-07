// Purpose: Main App component with routing
import React, { createContext, useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import Lobby from './pages/Lobby';
import ShipPlacement from './pages/ShipPlacement';
import GamePage from './pages/GamePage';
import './App.css';

export const AuthContext = createContext();
export const SocketContext = createContext();

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

function App() {
  const [auth, setAuth] = useState(null);
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    // Check for existing auth
    const token = localStorage.getItem('token');
    const user = localStorage.getItem('user');
    if (token && user) {
      setAuth({ token, user: JSON.parse(user) });
    }
  }, []);

  useEffect(() => {
    if (auth && !socket) {
      const newSocket = io(BACKEND_URL, {
        transports: ['websocket', 'polling']
      });
      setSocket(newSocket);

      return () => {
        newSocket.close();
      };
    }
  }, [auth, socket]);

  const login = (token, user) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setAuth({ token, user });
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setAuth(null);
    if (socket) {
      socket.close();
      setSocket(null);
    }
  };

  return (
    <AuthContext.Provider value={{ auth, login, logout }}>
      <SocketContext.Provider value={socket}>
        <div className="App">
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={!auth ? <Login /> : <Navigate to="/lobby" />} />
              <Route path="/admin" element={auth?.user?.is_admin ? <AdminDashboard /> : <Navigate to="/lobby" />} />
              <Route path="/lobby" element={auth ? <Lobby /> : <Navigate to="/login" />} />
              <Route path="/game/:gameId/place-ships" element={auth ? <ShipPlacement /> : <Navigate to="/login" />} />
              <Route path="/game/:gameId" element={auth ? <GamePage /> : <Navigate to="/login" />} />
              <Route path="/" element={<Navigate to={auth ? "/lobby" : "/login"} />} />
            </Routes>
          </BrowserRouter>
        </div>
      </SocketContext.Provider>
    </AuthContext.Provider>
  );
}

export default App;
