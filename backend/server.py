# Purpose: Main FastAPI application with WebSocket support for Battleship game
from fastapi import FastAPI, APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import socketio
import os
import logging
from pathlib import Path
from dotenv import load_dotenv
from datetime import datetime, timezone, timedelta
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List
import uuid

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Configuration
SECRET_KEY = os.environ.get('SECRET_KEY', 'battleship-secret-key-change-in-production')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 480
ADMIN_USERNAME = os.environ.get('ADMIN_USERNAME', 'admin')
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'admin123')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# Socket.IO setup
sio = socketio.AsyncServer(
    async_mode='asgi',
    cors_allowed_origins='*',
    logger=True,
    engineio_logger=False
)

# Create FastAPI app first
fastapi_app = FastAPI()
api_router = APIRouter(prefix="/api")

# Logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ========== MODELS ==========

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    username: str
    is_admin: bool = False
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class UserCreate(BaseModel):
    username: str
    password: str

class UserLogin(BaseModel):
    username: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str
    user: User

class Game(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    creator_id: str
    creator_username: str
    opponent_id: Optional[str] = None
    opponent_username: Optional[str] = None
    status: str  # waiting, placing_ships, in_progress, finished
    current_turn: Optional[str] = None
    winner_id: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class GameCreate(BaseModel):
    pass

class Ship(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    game_id: str
    player_id: str
    size: int
    cells: List[str]  # e.g., ["A1", "A2", "A3"]
    is_sunk: bool = False

class ShipPlacement(BaseModel):
    ships: List[dict]  # [{"size": 4, "cells": ["A1", "A2", "A3", "A4"]}, ...]

class Move(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    game_id: str
    player_id: str
    cell: str  # e.g., "B3"
    result: str  # hit, miss, sunk
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class MoveRequest(BaseModel):
    cell: str

# ========== AUTH HELPERS ==========

def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=15))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        return User(**user)
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def get_admin_user(current_user: User = Depends(get_current_user)):
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user

# ========== INITIALIZATION ==========

@fastapi_app.on_event("startup")
async def startup_event():
    # Create admin user if not exists
    admin_user = await db.users.find_one({"username": ADMIN_USERNAME}, {"_id": 0})
    if not admin_user:
        admin = User(
            username=ADMIN_USERNAME,
            is_admin=True
        )
        admin_doc = admin.model_dump()
        admin_doc['password_hash'] = get_password_hash(ADMIN_PASSWORD)
        await db.users.insert_one(admin_doc)
        logger.info(f"Admin user created: {ADMIN_USERNAME}")

# ========== AUTH ROUTES ==========

@api_router.post("/auth/login", response_model=Token)
async def login(login_data: UserLogin):
    user = await db.users.find_one({"username": login_data.username}, {"_id": 0})
    if not user or not verify_password(login_data.password, user['password_hash']):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    access_token = create_access_token(
        data={"sub": user['id']},
        expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    user_obj = User(**user)
    return Token(access_token=access_token, token_type="bearer", user=user_obj)

# ========== ADMIN ROUTES ==========

@api_router.post("/admin/users", response_model=User)
async def create_user(user_data: UserCreate, _: User = Depends(get_admin_user)):
    # Check if username exists
    existing = await db.users.find_one({"username": user_data.username}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    user = User(username=user_data.username, is_admin=False)
    user_doc = user.model_dump()
    user_doc['password_hash'] = get_password_hash(user_data.password)
    await db.users.insert_one(user_doc)
    return user

@api_router.get("/admin/users", response_model=List[User])
async def list_users(_: User = Depends(get_admin_user)):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    return [User(**u) for u in users]

@api_router.delete("/admin/users/{user_id}")
async def delete_user(user_id: str, admin: User = Depends(get_admin_user)):
    if user_id == admin.id:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "User deleted"}

@api_router.get("/admin/games", response_model=List[Game])
async def list_all_games(_: User = Depends(get_admin_user)):
    games = await db.games.find({}, {"_id": 0}).to_list(1000)
    return [Game(**g) for g in games]

# ========== GAME ROUTES ==========

@api_router.get("/games", response_model=List[Game])
async def list_games(current_user: User = Depends(get_current_user)):
    games = await db.games.find({}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [Game(**g) for g in games]

@api_router.post("/games", response_model=Game)
async def create_game(_: GameCreate, current_user: User = Depends(get_current_user)):
    game = Game(
        creator_id=current_user.id,
        creator_username=current_user.username,
        status="waiting"
    )
    await db.games.insert_one(game.model_dump())
    return game

@api_router.post("/games/{game_id}/join", response_model=Game)
async def join_game(game_id: str, current_user: User = Depends(get_current_user)):
    game = await db.games.find_one({"id": game_id}, {"_id": 0})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    if game['status'] != "waiting":
        raise HTTPException(status_code=400, detail="Game is not waiting for players")
    
    if game['creator_id'] == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot join your own game")
    
    # Update game with opponent
    await db.games.update_one(
        {"id": game_id},
        {"$set": {
            "opponent_id": current_user.id,
            "opponent_username": current_user.username,
            "status": "placing_ships"
        }}
    )
    
    updated_game = await db.games.find_one({"id": game_id}, {"_id": 0})
    game_obj = Game(**updated_game)
    
    # Emit socket event
    await sio.emit('game_updated', {'game': updated_game}, room=game_id)
    
    return game_obj

@api_router.post("/games/{game_id}/ships")
async def place_ships(game_id: str, placement: ShipPlacement, current_user: User = Depends(get_current_user)):
    game = await db.games.find_one({"id": game_id}, {"_id": 0})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    if game['creator_id'] != current_user.id and game['opponent_id'] != current_user.id:
        raise HTTPException(status_code=403, detail="Not a player in this game")
    
    # Validate ships
    if len(placement.ships) != 3:
        raise HTTPException(status_code=400, detail="Must place exactly 3 ships")
    
    sizes = sorted([s['size'] for s in placement.ships])
    if sizes != [2, 3, 4]:
        raise HTTPException(status_code=400, detail="Ships must be sizes 2, 3, and 4")
    
    # Validate each ship
    occupied_cells = set()
    for ship_data in placement.ships:
        cells = ship_data['cells']
        if len(cells) != ship_data['size']:
            raise HTTPException(status_code=400, detail="Ship size doesn't match cell count")
        
        # Check for overlaps
        for cell in cells:
            if cell in occupied_cells:
                raise HTTPException(status_code=400, detail="Ships cannot overlap")
            occupied_cells.add(cell)
        
        # Validate cells are contiguous
        if not validate_ship_placement(cells):
            raise HTTPException(status_code=400, detail="Ship cells must be contiguous")
    
    # Delete existing ships for this player in this game
    await db.ships.delete_many({"game_id": game_id, "player_id": current_user.id})
    
    # Save ships
    for ship_data in placement.ships:
        ship = Ship(
            game_id=game_id,
            player_id=current_user.id,
            size=ship_data['size'],
            cells=ship_data['cells']
        )
        await db.ships.insert_one(ship.model_dump())
    
    # Check if both players have placed ships
    creator_ships = await db.ships.count_documents({"game_id": game_id, "player_id": game['creator_id']})
    opponent_ships = await db.ships.count_documents({"game_id": game_id, "player_id": game['opponent_id']})
    
    if creator_ships > 0 and opponent_ships > 0:
        # Both players ready, start game
        await db.games.update_one(
            {"id": game_id},
            {"$set": {
                "status": "in_progress",
                "current_turn": game['creator_id']  # Creator goes first
            }}
        )
        updated_game = await db.games.find_one({"id": game_id}, {"_id": 0})
        await sio.emit('game_started', {'game': updated_game}, room=game_id)
    
    return {"message": "Ships placed successfully"}

@api_router.post("/games/{game_id}/move", response_model=Move)
async def make_move(game_id: str, move_request: MoveRequest, current_user: User = Depends(get_current_user)):
    game = await db.games.find_one({"id": game_id}, {"_id": 0})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    if game['status'] != "in_progress":
        raise HTTPException(status_code=400, detail="Game is not in progress")
    
    if game['current_turn'] != current_user.id:
        raise HTTPException(status_code=400, detail="Not your turn")
    
    # Check if cell already attacked
    existing_move = await db.moves.find_one({"game_id": game_id, "cell": move_request.cell}, {"_id": 0})
    if existing_move:
        raise HTTPException(status_code=400, detail="Cell already attacked")
    
    # Determine opponent
    opponent_id = game['opponent_id'] if current_user.id == game['creator_id'] else game['creator_id']
    
    # Check if hit
    opponent_ships = await db.ships.find({"game_id": game_id, "player_id": opponent_id}, {"_id": 0}).to_list(10)
    
    result = "miss"
    hit_ship_id = None
    for ship in opponent_ships:
        if move_request.cell in ship['cells']:
            result = "hit"
            hit_ship_id = ship['id']
            
            # Check if ship is sunk
            hit_cells = [m['cell'] for m in await db.moves.find(
                {"game_id": game_id, "result": "hit"},
                {"_id": 0}
            ).to_list(100)]
            hit_cells.append(move_request.cell)
            
            if all(cell in hit_cells for cell in ship['cells']):
                result = "sunk"
                await db.ships.update_one({"id": ship['id']}, {"$set": {"is_sunk": True}})
            break
    
    # Save move
    move = Move(
        game_id=game_id,
        player_id=current_user.id,
        cell=move_request.cell,
        result=result
    )
    await db.moves.insert_one(move.model_dump())
    
    # Check for winner
    all_opponent_ships_sunk = await db.ships.count_documents(
        {"game_id": game_id, "player_id": opponent_id, "is_sunk": False}
    ) == 0
    
    if all_opponent_ships_sunk:
        await db.games.update_one(
            {"id": game_id},
            {"$set": {
                "status": "finished",
                "winner_id": current_user.id,
                "current_turn": None
            }}
        )
        updated_game = await db.games.find_one({"id": game_id}, {"_id": 0})
        await sio.emit('game_over', {'game': updated_game, 'winner_id': current_user.id}, room=game_id)
    else:
        # Switch turns
        await db.games.update_one(
            {"id": game_id},
            {"$set": {"current_turn": opponent_id}}
        )
    
    # Emit move event
    await sio.emit('move_made', {'move': move.model_dump()}, room=game_id)
    
    return move

@api_router.get("/games/{game_id}", response_model=Game)
async def get_game(game_id: str, current_user: User = Depends(get_current_user)):
    game = await db.games.find_one({"id": game_id}, {"_id": 0})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    return Game(**game)

@api_router.get("/games/{game_id}/ships")
async def get_ships(game_id: str, current_user: User = Depends(get_current_user)):
    ships = await db.ships.find(
        {"game_id": game_id, "player_id": current_user.id},
        {"_id": 0}
    ).to_list(10)
    return ships

@api_router.get("/games/{game_id}/moves")
async def get_moves(game_id: str, current_user: User = Depends(get_current_user)):
    moves = await db.moves.find({"game_id": game_id}, {"_id": 0}).to_list(100)
    return moves

# ========== HELPERS ==========

def validate_ship_placement(cells: List[str]) -> bool:
    """Validate that ship cells are contiguous (horizontal or vertical)"""
    if len(cells) == 1:
        return True
    
    # Parse cells (e.g., "A1" -> (0, 0))
    coords = []
    for cell in cells:
        row = ord(cell[0]) - ord('A')
        col = int(cell[1:]) - 1
        coords.append((row, col))
    
    # Sort coordinates
    coords.sort()
    
    # Check if horizontal
    rows = [c[0] for c in coords]
    cols = [c[1] for c in coords]
    
    if len(set(rows)) == 1:
        # Horizontal - check consecutive columns
        return cols == list(range(min(cols), max(cols) + 1))
    elif len(set(cols)) == 1:
        # Vertical - check consecutive rows
        return rows == list(range(min(rows), max(rows) + 1))
    
    return False

# ========== SOCKETIO EVENTS ==========

@sio.event
async def connect(sid, environ):
    logger.info(f"Client connected: {sid}")

@sio.event
async def disconnect(sid):
    logger.info(f"Client disconnected: {sid}")

@sio.event
async def join_game(sid, data):
    game_id = data.get('game_id')
    if game_id:
        await sio.enter_room(sid, game_id)
        logger.info(f"Client {sid} joined game {game_id}")

@sio.event
async def leave_game(sid, data):
    game_id = data.get('game_id')
    if game_id:
        await sio.leave_room(sid, game_id)
        logger.info(f"Client {sid} left game {game_id}")

# Include router
fastapi_app.include_router(api_router)

# Add CORS
fastapi_app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@fastapi_app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

# Mount Socket.IO - this wraps the entire FastAPI app
# The app variable is used by uvicorn
app = socketio.ASGIApp(sio, fastapi_app)
