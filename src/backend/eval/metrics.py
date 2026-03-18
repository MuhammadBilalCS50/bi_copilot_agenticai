from typing import Dict, List, Tuple
import time

import numpy as np
import pandas as pd

from config import EVAL_TAU_ATOL, EVAL_TAU_RTOL
from utils.db import get_engine, run_sql_df

def is_aggregate_query(sql: str) -> bool:
    s = sql.lower()
    return any(k in s for k in ["sum(", "avg(", "count(", "min(", "max(", "group by"])

def fetch_result_df(sql: str, drift: bool = False) -> Tuple[pd.DataFrame, float, bool, str]:
    engine = get_engine(drift=drift)
    start = time.time()
    try:
        df = run_sql_df(engine, sql)
        latency_ms = (time.time() - start) * 1000.0
        return df, latency_ms, True, ""
    except Exception as e:
        latency_ms = (time.time() - start) * 1000.0
        return pd.DataFrame(), latency_ms, False, str(e)

def answer_set_exact_match(df_pred: pd.DataFrame, df_gold: pd.DataFrame) -> bool:
    try:
        return df_pred.equals(df_gold)
    except Exception:
        return False

def value_accuracy_tau(df_pred: pd.DataFrame, df_gold: pd.DataFrame) -> bool:
    """
    Compare aggregate outputs with tolerance while being robust to column-name differences.
    We align columns by value when shapes match, allowing both single-column and multi-column
    results to pass even if the aliases differ.
    """
    def col_values_match(pred_series: pd.Series, gold_series: pd.Series) -> bool:
        """Check column equality with tolerance for numerics."""
        # Sort within the column to make comparison order-insensitive
        pred_sorted = pred_series.sort_values(ignore_index=True)
        gold_sorted = gold_series.sort_values(ignore_index=True)
        if np.issubdtype(gold_sorted.dtype, np.number) and np.issubdtype(pred_sorted.dtype, np.number):
            return np.allclose(
                pred_sorted.to_numpy(),
                gold_sorted.to_numpy(),
                atol=EVAL_TAU_ATOL,
                rtol=EVAL_TAU_RTOL,
            )
        return pred_sorted.reset_index(drop=True).equals(gold_sorted.reset_index(drop=True))

    # First try direct name alignment if possible
    if set(df_gold.columns) <= set(df_pred.columns):
        aligned_pred = df_pred[df_gold.columns]
    else:
        # Attempt to align columns by value when names differ but counts match
        if df_pred.shape[0] != df_gold.shape[0]:
            return False

        pred_cols = list(df_pred.columns)
        gold_cols = list(df_gold.columns)
        used_pred = set()
        mapping = {}

        def backtrack(idx: int) -> bool:
            if idx == len(gold_cols):
                return True
            gcol = gold_cols[idx]
            for pcol in pred_cols:
                if pcol in used_pred:
                    continue
                if col_values_match(df_pred[pcol], df_gold[gcol]):
                    used_pred.add(pcol)
                    mapping[gcol] = pcol
                    if backtrack(idx + 1):
                        return True
                    used_pred.remove(pcol)
                    mapping.pop(gcol, None)
            return False

        if not backtrack(0):
            return False

        aligned_pred = df_pred[[mapping[g] for g in gold_cols]]
        aligned_pred.columns = gold_cols

    # Final per-column check (covers both numeric tolerance and exact matches)
    for col in df_gold.columns:
        if np.issubdtype(df_gold[col].dtype, np.number) and np.issubdtype(aligned_pred[col].dtype, np.number):
            if not np.allclose(
                aligned_pred[col].to_numpy(),
                df_gold[col].to_numpy(),
                atol=EVAL_TAU_ATOL,
                rtol=EVAL_TAU_RTOL,
            ):
                return False
        else:
            if not aligned_pred[col].equals(df_gold[col]):
                return False
    return True

def set_f1(df_pred: pd.DataFrame, df_gold: pd.DataFrame) -> float:
    if df_pred.empty and df_gold.empty:
        return 1.0

    key_cols_gold = list(df_gold.columns)
    key_cols_pred = list(df_pred.columns)
    def rows_to_set_gold(df):
        return set(tuple(df[c].iloc[i] for c in key_cols_gold) for i in range(len(df)))
    def rows_to_set_pred(df):
        return set(tuple(df[c].iloc[i] for c in key_cols_pred) for i in range(len(df)))


    s_pred = rows_to_set_pred(df_pred)
    s_gold = rows_to_set_gold(df_gold)

    if not s_pred and not s_gold:
        return 1.0
    if not s_pred or not s_gold:
        return 0.0

    intersection = len(s_pred & s_gold)
    precision = intersection / len(s_pred) if s_pred else 0.0
    recall = intersection / len(s_gold) if s_gold else 0.0
    if precision + recall == 0:
        return 0.0
    return 2 * (precision * recall) / (precision + recall)

def compute_latency_stats(latencies: List[float]) -> Dict[str, float]:
    if not latencies:
        return {"median": 0.0, "p90": 0.0}
    arr = np.array(latencies)
    return {
        "median": float(np.median(arr)),
        "p90": float(np.percentile(arr, 90)),
    }
