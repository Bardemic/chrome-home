import { API_BASE_URL, GITHUB_USERNAME } from "./config.js";

const REMOTE_CACHE_TTL_MS = 30 * 60 * 1000;

const responsesList = document.querySelector("#responses-list");
const responsesMeta = document.querySelector("#responses-meta");
const githubGrid = document.querySelector("#github-grid");
const githubMeta = document.querySelector("#github-meta");
const refreshButton = document.querySelector("#refresh-button");
const responseTemplate = document.querySelector("#response-template");

function cacheKey(key) {
  return `chrome-home:${key}`;
}

function readCache(key) {
  const rawValue = localStorage.getItem(cacheKey(key));
  if (rawValue === null) {
    return null;
  }

  try {
    return JSON.parse(rawValue);
  } catch {
    localStorage.removeItem(cacheKey(key));
    return null;
  }
}

function writeCache(key, value) {
  localStorage.setItem(cacheKey(key), JSON.stringify(value));
}

async function fetchTextWithCache(key, url, ttlMs) {
  const cached = readCache(key);
  if (
    cached !== null &&
    typeof cached.fetchedAt === "number" &&
    typeof cached.body === "string" &&
    Date.now() - cached.fetchedAt < ttlMs
  ) {
    return cached.body;
  }

  const response = await fetch(url, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Network request failed with ${response.status}.`);
  }

  const body = await response.text();
  writeCache(key, {
    fetchedAt: Date.now(),
    body,
  });
  return body;
}

function formatRelativeTime(input) {
  const timestamp = new Date(input).getTime();
  const deltaSeconds = Math.round((timestamp - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const intervals = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];

  for (const [unit, secondsPerUnit] of intervals) {
    if (Math.abs(deltaSeconds) >= secondsPerUnit || unit === "minute") {
      return formatter.format(Math.round(deltaSeconds / secondsPerUnit), unit);
    }
  }

  return "now";
}

function clampText(text) {
  return text.replace(/\s+/g, " ").trim();
}

function renderStatus(container, message) {
  container.innerHTML = "";
  const element = document.createElement("div");
  element.className = "status-card";
  element.textContent = message;
  container.append(element);
}

function normalizeContributionDays(days) {
  return days
    .map((day) => ({
      date: day.dataset.date ?? "",
      level: day.dataset.level ?? "0",
    }))
    .filter((day) => day.date !== "");
}

async function loadRecentResponses() {
  responsesMeta.textContent = "Loading…";

  const response = await fetch(`${API_BASE_URL}/api/recent-responses?limit=5`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Recent responses request failed with ${response.status}.`);
  }

  const payload = await response.json();
  const items = payload.items;

  if (!Array.isArray(items) || items.length === 0) {
    renderStatus(responsesList, "No assistant responses found in t3code.");
    responsesMeta.textContent = "0 rows";
    return;
  }

  responsesList.innerHTML = "";

  for (const item of items) {
    const fragment = responseTemplate.content.cloneNode(true);
    fragment.querySelector(".response-project").textContent = item.projectTitle;
    fragment.querySelector(".response-time").textContent = formatRelativeTime(item.createdAt);
    fragment.querySelector(".response-thread").textContent = item.threadTitle;
    fragment.querySelector(".response-text").textContent = clampText(item.text);
    responsesList.append(fragment);
  }

  responsesMeta.textContent = `${items.length} most recent assistant messages`;
}

async function loadGithubGrid() {
  githubMeta.textContent = `@${GITHUB_USERNAME} · cached for 30m`;

  const html = await fetchTextWithCache(
    `github-contributions:${GITHUB_USERNAME}`,
    `https://github.com/users/${GITHUB_USERNAME}/contributions`,
    REMOTE_CACHE_TTL_MS,
  );
  const documentFragment = new DOMParser().parseFromString(html, "text/html");
  const days = normalizeContributionDays([
    ...documentFragment.querySelectorAll("td.ContributionCalendar-day[data-date][data-level]"),
  ]);

  if (days.length === 0) {
    throw new Error("GitHub contributions response did not contain day cells.");
  }

  githubGrid.innerHTML = "";

  let activeDays = 0;
  for (const day of days) {
    if (day.level !== "0") {
      activeDays += 1;
    }
    const cell = document.createElement("div");
    cell.className = "github-cell";
    cell.dataset.level = day.level;
    cell.title = `${day.date} · activity level ${day.level}`;
    githubGrid.append(cell);
  }

  githubMeta.textContent = `@${GITHUB_USERNAME} · ${activeDays} active days · 30m cache`;
}

async function refresh() {
  refreshButton.disabled = true;

  const [responsesResult, githubResult] = await Promise.allSettled([
    loadRecentResponses(),
    loadGithubGrid(),
  ]);

  if (responsesResult.status === "rejected") {
    renderStatus(responsesList, responsesResult.reason.message);
    responsesMeta.textContent = "Unavailable";
  }

  if (githubResult.status === "rejected") {
    renderStatus(githubGrid, githubResult.reason.message);
    githubMeta.textContent = "Unavailable";
  }

  refreshButton.disabled = false;
}

refreshButton.addEventListener("click", () => {
  void refresh();
});

void refresh();
