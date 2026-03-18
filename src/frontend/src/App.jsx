import React, { useState } from "react";
import QueryConsole from "./components/QueryConsole";
import MetricsPanel from "./components/MetricsPanel";

export default function App() {
  const [metrics, setMetrics] = useState(null);

  return (
    <div style={{ padding: "1.5rem", fontFamily: "system-ui" }}>
      <h1>BI Copilot (LangChain + LangGraph)</h1>
      <p style={{ color: "#555" }}>
        Ask questions in natural language, inspect generated SQL, see results and charts, and run offline evaluations.
      </p>
      <QueryConsole onMetrics={setMetrics} />
      <MetricsPanel metrics={metrics} />
    </div>
  );
}
