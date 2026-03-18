import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Line, Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Tooltip,
  Legend,
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Tooltip, Legend);

export default function QueryConsole({ onMetrics }) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const chatEndRef = useRef(null);

  const sessionId = useMemo(() => {
    const key = "bi_copilot_session";
    const existing = typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
    if (existing) return existing;
    const generated = crypto.randomUUID ? crypto.randomUUID() : `session-${Date.now()}`;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(key, generated);
    }
    return generated;
  }, []);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const sendQuestion = async () => {
    if (!input.trim()) return;
    const question = input.trim();
    const userMessage = { id: `${Date.now()}-u`, role: "user", content: question };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);
    setError("");
    try {
      const res = await axios.post("/api/agent/nl2sql", { question, session_id: sessionId });
      const data = res.data || {};
      const assistantMessage = {
        id: `${Date.now()}-a`,
        role: "assistant",
        content: data.explanation || "Here is the generated SQL and preview.",
        chosen_sql: data.chosen_sql,
        candidates: data.candidates,
        chart: data.chart,
        tft_ms: data.tft_ms,
        tfr_ms: data.tfr_ms,
        total_latency_ms: data.total_latency_ms,
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (e) {
      console.error(e);
      setError(e?.response?.data?.detail || e.message);
    } finally {
      setLoading(false);
    }
  };

  const renderTable = (message) => {
    if (!message?.candidates?.length) return null;
    const best = message.candidates.find((c) => c.success) || message.candidates[0];
    if (!best || !best.preview_rows || !best.columns) return null;

    return (
      <table border="1" cellPadding="4" style={{ borderCollapse: "collapse", marginTop: "1rem" }}>
        <thead>
          <tr>
            {best.columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {best.preview_rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>{String(v)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  const renderChart = (message) => {
    if (!message?.chart || !message?.candidates?.length) return null;
    const best = message.candidates.find((c) => c.success) || message.candidates[0];
    if (!best || !best.preview_rows || !best.columns) return null;

    const { chart_type, x, y } = message.chart;
    const xIdx = best.columns.indexOf(x);
    const yIdx = best.columns.indexOf(y);
    if (xIdx === -1 || yIdx === -1) return null;

    const labels = best.preview_rows.map((r) => String(r[xIdx]));
    const dataValues = best.preview_rows.map((r) => Number(r[yIdx]));

    const data = {
      labels,
      datasets: [
        {
          label: `${y} by ${x}`,
          data: dataValues,
        },
      ],
    };

    const commonProps = {
      data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
      },
    };

    return (
      <div style={{ height: "300px", marginTop: "1rem" }}>
        {chart_type === "line" ? <Line {...commonProps} /> : <Bar {...commonProps} />}
      </div>
    );
  };

  return (
    <div style={{ marginTop: "1.5rem" }}>
      <div
        style={{
          border: "1px solid #ddd",
          borderRadius: "12px",
          padding: "0.75rem",
          background: "#fafafa",
          minHeight: "320px",
          maxHeight: "480px",
          overflowY: "auto",
        }}
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              marginBottom: "0.75rem",
              display: "flex",
              justifyContent: msg.role === "user" ? "flex-end" : "flex-start",
            }}
          >
            <div
              style={{
                maxWidth: "85%",
                padding: "0.65rem 0.75rem",
                borderRadius: "10px",
                background: msg.role === "user" ? "#d6e4ff" : "#fff",
                border: "1px solid #e3e3e3",
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: "0.25rem" }}>
                {msg.role === "user" ? "You" : "Copilot"}
              </div>
              <div>{msg.content}</div>
              {msg.role === "assistant" && (
                <>
                  {msg.chosen_sql && (
                    <div style={{ marginTop: "0.5rem" }}>
                      <div style={{ fontWeight: 600 }}>Chosen SQL</div>
                      <pre style={{ background: "#f5f5f5", padding: "0.5rem", whiteSpace: "pre-wrap" }}>
                        {msg.chosen_sql}
                      </pre>
                    </div>
                  )}
                  {(msg.tft_ms || msg.tfr_ms || msg.total_latency_ms) && (
                    <div style={{ fontSize: "0.85rem", color: "#777" }}>
                      {msg.tft_ms ? `TFT: ${msg.tft_ms.toFixed(1)} ms | ` : ""}
                      {msg.tfr_ms ? `TFR: ${msg.tfr_ms.toFixed(1)} ms | ` : ""}
                      {msg.total_latency_ms ? `Total: ${msg.total_latency_ms.toFixed(1)} ms` : ""}
                    </div>
                  )}
                  {renderTable(msg)}
                  {renderChart(msg)}
                </>
              )}
            </div>
          </div>
        ))}
        <div ref={chatEndRef} />
        {messages.length === 0 && (
          <div style={{ color: "#777", textAlign: "center", marginTop: "2rem" }}>
            Start chatting to generate SQL, previews, and charts.
          </div>
        )}
      </div>

      <div style={{ marginTop: "0.75rem" }}>
        <textarea
          rows={3}
          style={{ width: "100%", padding: "0.5rem" }}
          placeholder="Ask a question about your data..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendQuestion();
            }
          }}
        />
        <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem", alignItems: "center" }}>
          <button disabled={loading || !input.trim()} onClick={sendQuestion}>
            {loading ? "Working..." : "Send"}
          </button>
          {error && <span style={{ color: "red" }}>{error}</span>}
        </div>
      </div>
    </div>
  );
}
