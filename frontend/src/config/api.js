export const API_URL = 'http://localhost:8000/api'
export const WS_URL = 'ws://localhost:8000/ws/game'
export const JSON_HEADERS = { 'Content-Type': 'application/json' }

// Fire a POST at the backend. Resolves to the Response, or null if the server
// could not be reached; game changes come back over the WebSocket.
export const post = (path, body) =>
  fetch(`${API_URL}${path}`, {
    method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body ?? {}),
  }).catch(() => null)
