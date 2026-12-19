const form = document.querySelector("#chat-form");
const input = document.querySelector("#chat-input");
const log = document.querySelector("#chat-log");

const topics = [
  [/auth\s*forge|oidc|pkce|authentication/i, "AuthForge is a self-hosted identity platform built as five Go services. It includes hosted OIDC sign-in, PKCE, and environment-level data isolation."],
  [/go\s*wallet|payments|kafka/i, "GoWallet is an eight-service payments platform with idempotent transfers, Kafka outbox events, and observability."],
  [/flow\s*dpi|packet|network/i, "FlowDPI is a C++17 packet inspection engine that reassembles TCP streams and classifies TLS traffic by SNI."],
  [/order\s*book|matching/i, "Orderbook Engine explores matching and high-performance order processing."],
  [/go\s*vm|virtual machine/i, "GoVM is Amogh’s virtual-machine project implemented in Go."],
  [/vector|retrieval/i, "A C++ vector search engine with Go bindings and HNSW indexing for 768-dimensional embeddings. A local RAG pipeline uses Ollama for embeddings and streams contextual responses."],
  [/intern|experience|wisit/i, "Amogh worked on REST APIs, PostgreSQL models, and asynchronous notifications during his backend internship at WISIT Digital Innovation Labs from June to August 2025."],
  [/stack|skills|tools/i, "Amogh uses Go, C++, Python, SQL, TypeScript, gRPC, PostgreSQL, Redis, Kafka, Docker, and Kubernetes."],
  [/college|study|education|about|who/i, "Amogh studies Computer Science and Engineering at IIIT Kalyani and builds backend and distributed systems."],
  [/résumé|resume|\bcv\b/i, "You can open Amogh’s résumé here.", "../assets/Amogh_Dandotiya_V.pdf", "Open résumé"],
  [/contact|email|hire/i, "You can reach Amogh by email.", "mailto:amoghdandotiya123@gmail.com", "Email Amogh"],
  [/projects|work|built/i, "Amogh’s projects include AuthForge, GoWallet, FlowDPI, Orderbook Engine, GoVM, and VectorDB.", "../myworks/", "See all work"]
];

form.addEventListener("submit", event => {
  event.preventDefault();
  const question = input.value.trim();
  if (!question) return;
  input.value = "";
  const visitor = document.createElement("p");
  visitor.className = "chat-visitor";
  visitor.textContent = question;

  const topic = topics.find(([pattern]) => pattern.test(question));
  const response = document.createElement("p");
  response.textContent = topic?.[1] ?? "Try asking about a specific project, Amogh’s internship, his tech stack, or his résumé.";
  if (topic?.[2]) {
    const link = document.createElement("a");
    link.href = topic[2];
    link.textContent = topic[3];
    response.append(" ", link);
  }
  log.append(visitor, response);
  log.scrollTop = log.scrollHeight;
});
