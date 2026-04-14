import { createServer } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const HOST = "127.0.0.1";
const PORT = 47831;
const DB_PATH = join(homedir(), ".t3", "userdata", "state.sqlite");

function json(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

function queryRecentResponses(limit) {
  const database = new DatabaseSync(DB_PATH, { open: true, readOnly: true });

  try {
    const statement = database.prepare(`
      SELECT
        m.message_id AS messageId,
        m.thread_id AS threadId,
        t.title AS threadTitle,
        p.title AS projectTitle,
        m.created_at AS createdAt,
        m.text AS text
      FROM projection_thread_messages m
      JOIN projection_threads t ON t.thread_id = m.thread_id
      JOIN projection_projects p ON p.project_id = t.project_id
      WHERE m.role = 'assistant'
      ORDER BY m.created_at DESC
      LIMIT ?
    `);

    return statement.all(limit);
  } finally {
    database.close();
  }
}

const server = createServer((request, response) => {
  if (!request.url) {
    json(response, 400, { error: "Missing request URL." });
    return;
  }

  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    response.end();
    return;
  }

  const url = new URL(request.url, `http://${HOST}:${PORT}`);

  if (request.method === "GET" && url.pathname === "/health") {
    json(response, 200, {
      ok: true,
      dbPath: DB_PATH,
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/recent-responses") {
    const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "5", 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 20) : 5;

    try {
      const items = queryRecentResponses(limit);
      json(response, 200, {
        items,
      });
    } catch (error) {
      json(response, 500, {
        error: error instanceof Error ? error.message : "Unknown database error.",
      });
    }
    return;
  }

  json(response, 404, { error: "Not found." });
});

server.listen(PORT, HOST, () => {
  console.log(`chrome-home companion listening on http://${HOST}:${PORT}`);
  console.log(`Reading recent responses from ${DB_PATH}`);
});
