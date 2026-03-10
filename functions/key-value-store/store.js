// In-memory key-value store with TTL support
const data = new Map();

module.exports = {
  get(key) {
    const entry = data.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      data.delete(key);
      return undefined;
    }
    return entry.value;
  },

  set(key, value, ttlMs) {
    data.set(key, {
      value,
      createdAt: Date.now(),
      expiresAt: ttlMs ? Date.now() + ttlMs : null,
    });
  },

  del(key) {
    return data.delete(key);
  },

  keys() {
    // Clean expired keys
    for (const [k, v] of data) {
      if (v.expiresAt && Date.now() > v.expiresAt) data.delete(k);
    }
    return Array.from(data.keys());
  },

  size() {
    return data.size;
  },

  clear() {
    data.clear();
  },
};
