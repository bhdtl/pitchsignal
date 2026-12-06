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
    data = { error: text.slice(0, 260) || `HTTP ${res.status}` };
  }
  return { ok: res.ok, status: res.status, data };
}

export async function fetchApiHealth() {
  try {
    const res = await apiRequest('/api/health', { method: 'GET' });
    if (res.ok && res.data && typeof res.data.mode === 'string') {
      return {
        checked: true,
        apiReachable: true,
        status: res.status,
        ...res.data,
      };
    }
    return {
      checked: true,
      apiReachable: false,
      status: res.status,
      error: res.data?.error || `HTTP ${res.status}`,
      mode: 'offline',
      openrouterConfigured: false,
      tavilyConfigured: false,
      supabaseConfigured: false,
    };
  } catch (err) {
    return {
      checked: true,
      apiReachable: false,
      status: 0,
      error: err.message,
      mode: 'offline',
      openrouterConfigured: false,
      tavilyConfigured: false,
      supabaseConfigured: false,
    };
  }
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

export async function fetchPersistedCoaches() {
  try {
    const res = await apiRequest('/api/coaches', { method: 'GET' });
    if (res.ok && res.data) {
      return res.data;
    }
  } catch (_) {}
  return { supabaseConfigured: false, coaches: [], tableReady: false };
}

export async function analyzeCoachLive(coachName, forceRefresh = false) {
  return apiRequest('/api/analyze-coach', {
    method: 'POST',
    body: JSON.stringify({ coachName, forceRefresh }),
  });
}

export async function deletePersistedCoach(coachId) {
  try {
    return await apiRequest('/api/coaches', {
      method: 'DELETE',
      body: JSON.stringify({ coachId }),
    });
  } catch (_) {
    return { ok: false };
  }
}

export async function generateChemistryBriefLive(payload) {
  return apiRequest('/api/chemistry', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
