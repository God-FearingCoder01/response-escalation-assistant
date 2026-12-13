import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <React.Suspense fallback={<p role="status" className="p-6">Loading workspace…</p>}>
        <App />
      </React.Suspense>
    </ErrorBoundary>
  </React.StrictMode>
);