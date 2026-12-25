export async function waitForTestServer(url, server) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url);
      await response.body?.cancel();
      if (!response.ok) throw new Error(`Test server returned HTTP ${response.status}`);
      return;
    } catch (error) {
      if (attempt === 49 || server.exitCode !== null) throw error;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
}
