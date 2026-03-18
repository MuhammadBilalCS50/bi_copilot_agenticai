# BI Copilot Project

## Overview
BI Copilot is an intelligent Natural Language to SQL (NL2SQL) system designed to help users query relational databases using human-like natural language questions. The system translates user queries into SQL, executes them on a PostgreSQL database, and returns accurate, structured results. It is built using modern LLM-based agent frameworks with a focus on correctness, robustness, and reproducibility.

---

## 📦 Requirements

All required Python dependencies are listed in the `requirements.txt` file.

### Environment
- Python >= 3.9
- PostgreSQL >= 13
- OS: Linux / macOS / Windows

---

## ▶️ Inference / Demo Command

Backend:
```bash
cd src/backend
conda activate env
pip install -r requirements.txt

set OPENAI_API_KEY="sk-..."  # your key
set DATABASE_URL="postgresql+psycopg2://user:password@localhost:5432/tpch"

uvicorn app:app --reload --host 0.0.0.0 --port 8000

```

Frontend
```bash
cd ../frontend
npm install
npm run dev

```

---

## 🧪 Sample Input & Expected Output

### Sample Input (Natural Language Query)
```text
give me total number of orders placed between 1993 and 1995
```

### Generated SQL (Example)
```sql
SELECT COUNT(*) AS total_orders FROM orders WHERE o_orderdate BETWEEN DATE '1993-01-01' AND DATE '1995-12-31';

```

### Expected Output
total_orders
682879

---

## ✨ Notes
- Ensure the database schema matches the dataset schema (TPC-H based).
- Evaluation tolerances for numeric values are configurable in `config.py`.
- The system supports easy, medium, and hard query difficulty levels.

---

## 📜 License
This project is developed for academic purposes as part of the BI Copilot coursework.
