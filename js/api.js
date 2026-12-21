(function () {
  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers
      }
    });

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new Error("The server returned an invalid response.");
    }

    if (!response.ok || payload.success !== true) {
      const error = new Error(payload.message || "The request could not be completed.");
      error.status = response.status;
      error.errors = payload.errors || {};
      throw error;
    }
    return payload.data;
  }

  window.crmApi = {
    get: (url) => request(url),
    post: (url, data) => request(url, { method: "POST", body: JSON.stringify(data) })
  };
})();
