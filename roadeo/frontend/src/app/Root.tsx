import type { ReactNode } from "react";

type RootProps = {
  children?: ReactNode;
};

export function Root({ children }: RootProps) {
  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#f3f4f6",
        color: "#111827",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <header
        style={{
          borderBottom: "1px solid #d1d5db",
          backgroundColor: "#ffffff",
          padding: "1rem 1.5rem",
        }}
      >
        <strong>Roadeo Frontend</strong>
      </header>
      <main style={{ margin: "0 auto", maxWidth: "960px", padding: "2rem 1.5rem" }}>
        <h1 style={{ margin: 0, fontSize: "2rem" }}>Project Scaffold</h1>
        <p style={{ marginTop: "0.75rem", marginBottom: "1.5rem", lineHeight: 1.6 }}>
          The new Vite React TypeScript app is set up and ready for the next implementation steps.
        </p>
        {children}
      </main>
    </div>
  );
}
