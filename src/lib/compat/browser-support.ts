/** Display names of the missing required features. A service worker only enables the PWA, so none is required. */
export function missingBrowserFeatures(): string[] {
  const missing: string[] = []
  if (!hasWebGL2()) missing.push('WebGL2')
  if (!navigator.mediaDevices?.getUserMedia) missing.push('Camera API')
  return missing
}

function hasWebGL2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}
