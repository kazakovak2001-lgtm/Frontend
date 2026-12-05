// Vitest setup file pro jsdom prostředí
import "@testing-library/jest-dom";

// Mock fetch to handle relative URLs in jsdom (which doesn't support them)
// In tests, we use the full backend URL like production
const TEST_BASE_URL = "http://localhost:5000";

const originalFetch = global.fetch;
global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  let url: string;
  if (typeof input === "string") {
    url = input;
  } else if (input instanceof Request) {
    url = input.url;
  } else {
    url = input.toString();
  }

  // Convert relative URLs to absolute
  if (url.startsWith("/")) {
    url = `${TEST_BASE_URL}${url}`;
  }

  // Pass through to original fetch with absolute URL
  return originalFetch(url, init);
});
