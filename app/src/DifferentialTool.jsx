import { useState } from "react";

export default function DifferentialTool() {
  return (
    <div style={{ padding: "20px" }}>
      <h2 style={{ marginBottom: "20px", color: "#f43f5e" }}>
        PCOS Differential Diagnosis Tool
      </h2>
      <p style={{ color: "#6b6b6b", marginBottom: "20px" }}>
        This tool helps identify if symptoms may be caused by conditions other than PCOS.
      </p>
      
      <iframe
        src="/pcos_differential_tool.html"
        style={{
          width: "100%",
          height: "calc(100vh - 200px)",
          border: "1px solid #e5e5e5",
          borderRadius: "12px",
        }}
        title="PCOS Differential Diagnosis Tool"
      />
    </div>
  );
}
