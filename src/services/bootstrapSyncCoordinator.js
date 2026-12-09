let bootstrapSyncPromise = null;

export function setBootstrapSyncPromise(promise) {
  bootstrapSyncPromise = promise || null;
}

export function getBootstrapSyncPromise() {
  return bootstrapSyncPromise;
}

export async function waitForBootstrapSync() {
  const pending = bootstrapSyncPromise;
  if (!pending) return;
  try {
    await pending;
  } catch {
    // Fallback storage sync handles recovery when bootstrap fails.
  }
}
