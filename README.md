# Here are your Instructions
commands to run backend
$cd Battleship/backend
$python -m venv venv
$venv/Scripts/activate
$pip install -r requirements.txt
$uvicorn server:app --reload --host 0.0.0.0 --port 8000

commands to run frontend
$cd Battleship/frontend
$npm install --force
$npm run