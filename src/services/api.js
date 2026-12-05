async function apiRequest(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch (_) {
    data = { error: text.slice(0, 200) };
  }
  return { ok: res.ok, status: res.status, data };
}

export async function fetchApiHealth() {
  try {
    const res = await apiRequest('/api/health', { method: 'GET' });
    if (res.ok && res.data && typeof res.data.mode === 'string') {
      return res.data;
    }
  } catch (_) {}
  return {
    ok: false,
    mode: 'prototype',
    openrouterConfigured: false,
    tavilyConfigured: false,
    supabaseConfigured: false,
  };
}

export async function fetchPersistedPlayers() {
  try {
    const res = await apiRequest('/api/players', { method: 'GET' });
    if (res.ok && res.data) {
      return res.data;
    }
  } catch (_) {}
  return { supabaseConfigured: false, players: [], alerts: [] };
}

export async function persistTrackToggle(playerId, tracked) {
  try {
    return await apiRequest('/api/players', {
      method: 'PATCH',
      body: JSON.stringify({ playerId, tracked }),
    });
  } catch (_) {
    return { ok: false };
  }
}

export async function deletePersistedPlayer(playerId) {
  try {
    return await apiRequest('/api/players', {
      method: 'DELETE',
      body: JSON.stringify({ playerId }),
    });
  } catch (_) {
    return { ok: false };
  }
}

export async function analyzePlayerLive(playerName, forceRefresh = false) {
  return apiRequest('/api/analyze', {
    method: 'POST',
    body: JSON.stringify({ playerName, forceRefresh }),
  });
}

export async function syncPlayerLive(playerId, playerName, existingUrls = []) {
  return apiRequest('/api/sync', {
    method: 'POST',
    body: JSON.stringify({ playerId, playerName, existingUrls }),
  });
}

export async function addCustomSourceLive(payload) {
  return apiRequest('/api/add-source', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
