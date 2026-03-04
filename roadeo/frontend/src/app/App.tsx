import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Root } from "./Root";

export default function App() {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <Root>
        <section>
          <p>Day 1 scaffold is running.</p>
          <p>Routing, shared styles, and feature pages will be added next.</p>
        </section>
      </Root>
    </QueryClientProvider>
  );
}
