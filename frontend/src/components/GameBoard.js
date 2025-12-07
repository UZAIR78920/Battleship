// Purpose: Game board component for displaying grid and handling moves
import React from 'react';
import styles from './GameBoard.module.css';
import { X, Flame } from 'lucide-react';

const ROWS = ['A', 'B', 'C', 'D', 'E'];
const COLS = [1, 2, 3, 4, 5];

const GameBoard = ({ ships, moves, isOpponentBoard, onCellClick, disabled }) => {
  const getCellId = (row, col) => `${row}${col}`;

  const getCellState = (cellId) => {
    const move = moves.find(m => m.cell === cellId);
    if (move) {
      if (move.result === 'hit' || move.result === 'sunk') return 'hit';
      if (move.result === 'miss') return 'miss';
    }
    if (!isOpponentBoard && ships.includes(cellId)) {
      return 'ship';
    }
    return 'empty';
  };

  const handleClick = (cellId) => {
    if (disabled) return;
    if (moves.some(m => m.cell === cellId)) return; // Already attacked
    onCellClick(cellId);
  };

  return (
    <div className={styles.boardContainer}>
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
        <div className={styles.grid} data-testid={isOpponentBoard ? 'opponent-board' : 'player-board'}>
          {ROWS.map(row => (
            COLS.map(col => {
              const cellId = getCellId(row, col);
              const state = getCellState(cellId);

              return (
                <div
                  key={cellId}
                  className={`${styles.cell} ${
                    state === 'ship' ? styles.ship : ''
                  } ${
                    state === 'hit' ? styles.hit : ''
                  } ${
                    state === 'miss' ? styles.miss : ''
                  } ${
                    disabled ? styles.disabled : ''
                  }`}
                  onClick={() => handleClick(cellId)}
                  data-testid={`cell-${cellId}`}
                  aria-label={cellId}
                >
                  {state === 'hit' && (
                    <Flame className={styles.hitIcon} size={32} />
                  )}
                  {state === 'miss' && (
                    <X className={styles.missIcon} size={24} />
                  )}
                  {state === 'ship' && (
                    <div className={styles.shipIndicator}></div>
                  )}
                </div>
              );
            })
          ))}
        </div>
      </div>
    </div>
  );
};

export default GameBoard;
