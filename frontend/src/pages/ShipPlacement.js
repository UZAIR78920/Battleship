// Purpose: Ship placement screen before game starts
import React, { useState, useContext, useEffect } from 'react';
import { AuthContext } from '../App';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Header from '../components/Header';
import styles from './ShipPlacement.module.css';
import { RotateCw, Check } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const GRID_SIZE = 5;
const SHIP_SIZES = [4, 3, 2];
const ROWS = ['A', 'B', 'C', 'D', 'E'];
const COLS = [1, 2, 3, 4, 5];

const ShipPlacement = () => {
  const { auth, logout } = useContext(AuthContext);
  const { gameId } = useParams();
  const navigate = useNavigate();
  const [ships, setShips] = useState([]);
  const [currentShipSize, setCurrentShipSize] = useState(4);
  const [orientation, setOrientation] = useState('horizontal');
  const [hoveredCells, setHoveredCells] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const placedSizes = ships.map(s => s.size);
  const remainingShips = SHIP_SIZES.filter(size => !placedSizes.includes(size));

  const getCellId = (row, col) => `${row}${col}`;

  const getOccupiedCells = () => {
    return ships.flatMap(ship => ship.cells);
  };

  const isValidPlacement = (startRow, startCol, size, orient) => {
    const cells = [];
    const occupied = getOccupiedCells();

    for (let i = 0; i < size; i++) {
      const row = orient === 'horizontal' ? startRow : ROWS[ROWS.indexOf(startRow) + i];
      const col = orient === 'horizontal' ? startCol + i : startCol;

      if (!row || col > GRID_SIZE) return { valid: false, cells: [] };
      
      const cellId = getCellId(row, col);
      if (occupied.includes(cellId)) return { valid: false, cells: [] };
      
      cells.push(cellId);
    }

    return { valid: true, cells };
  };

  const handleCellClick = (row, col) => {
    if (remainingShips.length === 0) return;

    const { valid, cells } = isValidPlacement(row, col, currentShipSize, orientation);
    
    if (valid) {
      setShips([...ships, { size: currentShipSize, cells }]);
      
      // Move to next ship
      const nextIndex = remainingShips.indexOf(currentShipSize) + 1;
      if (nextIndex < remainingShips.length) {
        setCurrentShipSize(remainingShips[nextIndex]);
      }
      setError('');
    } else {
      setError('Invalid ship placement');
    }
  };

  const handleCellHover = (row, col) => {
    if (remainingShips.length === 0) return;

    const { valid, cells } = isValidPlacement(row, col, currentShipSize, orientation);
    setHoveredCells(valid ? cells : []);
  };

  const removeShip = (index) => {
    const newShips = [...ships];
    const removed = newShips.splice(index, 1)[0];
    setShips(newShips);
    setCurrentShipSize(removed.size);
    setError('');
  };

  const submitPlacement = async () => {
    if (ships.length !== 3) {
      setError('Please place all ships');
      return;
    }

    setLoading(true);
    try {
      await axios.post(
        `${API}/games/${gameId}/ships`,
        { ships },
        { headers: { Authorization: `Bearer ${auth.token}` } }
      );
      navigate(`/game/${gameId}`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to place ships');
    } finally {
      setLoading(false);
    }
  };

  const occupiedCells = getOccupiedCells();

  return (
    <div className={styles.container}>
      <Header onLogout={logout} onNavigate={() => navigate('/lobby')} showBackToLobby />

      <div className={styles.content}>
        <div className={styles.instructions}>
          <h2 className={styles.title}>PLACE YOUR FLEET</h2>
          <p className={styles.subtitle}>Position your ships on the grid</p>

          <div className={styles.shipList}>
            <h3>SHIPS TO PLACE:</h3>
            {SHIP_SIZES.map(size => (
              <div
                key={size}
                className={`${styles.shipItem} ${placedSizes.includes(size) ? styles.placed : ''} ${size === currentShipSize ? styles.active : ''}`}
                data-testid={`ship-size-${size}`}
              >
                <div className={styles.shipCells}>
                  {Array(size).fill(0).map((_, i) => (
                    <div key={i} className={styles.shipCell}></div>
                  ))}
                </div>
                <span>Size {size}</span>
                {placedSizes.includes(size) && <Check size={20} className={styles.checkIcon} />}
              </div>
            ))}
          </div>

          <div className={styles.controls}>
            <button
              className={styles.rotateButton}
              onClick={() => setOrientation(o => o === 'horizontal' ? 'vertical' : 'horizontal')}
              disabled={remainingShips.length === 0}
              data-testid="rotate-button"
            >
              <RotateCw size={20} />
              {orientation.toUpperCase()}
            </button>
          </div>

          <div className={styles.placedShips}>
            <h3>PLACED SHIPS:</h3>
            {ships.map((ship, index) => (
              <div key={index} className={styles.placedShip}>
                <span>Size {ship.size}: {ship.cells.join(', ')}</span>
                <button
                  onClick={() => removeShip(index)}
                  className={styles.removeButton}
                  data-testid={`remove-ship-${index}`}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          {error && <div className={styles.error} data-testid="placement-error">{error}</div>}

          <button
            className={styles.submitButton}
            onClick={submitPlacement}
            disabled={ships.length !== 3 || loading}
            data-testid="submit-placement-button"
          >
            {loading ? 'CONFIRMING...' : 'CONFIRM PLACEMENT'}
          </button>
        </div>

        <div className={styles.gridContainer}>
          <div className={styles.gridWrapper}>
            <div className={styles.colLabels}>
              <div></div>
              {COLS.map(col => (
                <div key={col} className={styles.label}>{col}</div>
              ))}
            </div>
            <div className={styles.gridWithLabels}>
              <div className={styles.rowLabels}>
                {ROWS.map(row => (
                  <div key={row} className={styles.label}>{row}</div>
                ))}
              </div>
              <div className={styles.grid} data-testid="placement-grid">
                {ROWS.map(row => (
                  COLS.map(col => {
                    const cellId = getCellId(row, col);
                    const isOccupied = occupiedCells.includes(cellId);
                    const isHovered = hoveredCells.includes(cellId);

                    return (
                      <div
                        key={cellId}
                        className={`${styles.cell} ${
                          isOccupied ? styles.occupied : ''
                        } ${
                          isHovered ? styles.hovered : ''
                        }`}
                        onClick={() => handleCellClick(row, col)}
                        onMouseEnter={() => handleCellHover(row, col)}
                        onMouseLeave={() => setHoveredCells([])}
                        data-testid={`cell-${cellId}`}
                      >
                        {isOccupied && <div className={styles.ship}></div>}
                      </div>
                    );
                  })
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShipPlacement;
