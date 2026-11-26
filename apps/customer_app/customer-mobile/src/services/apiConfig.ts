import {
  NativeModules,
  Platform,
  TurboModuleRegistry,
} from 'react-native';

const configuredApiUrl =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

/**
 * URL the JS bundle was loaded from (the Metro dev server on this computer),
 * e.g. http://10.0.30.106:8081/index.bundle?...
 *
 * React Native's new architecture (default since 0.76; this app runs 0.88)
 * exposes it only through SourceCode.getConstants() — the old
 * NativeModules.SourceCode.scriptURL property is undefined there. This mirrors
 * react-native/Libraries/Core/Devtools/getDevServer.js.
 */
function getMetroScriptUrl(): string | undefined {
  try {
    const sourceCode = TurboModuleRegistry.get<any>('SourceCode');
    const url = sourceCode?.getConstants?.()?.scriptURL;
    if (typeof url === 'string' && url) return url;
  } catch {
    // fall through to the legacy bridge
  }

  const legacy = NativeModules.SourceCode?.scriptURL;
  return typeof legacy === 'string' && legacy ? legacy : undefined;
}

const metroHost = getMetroScriptUrl()?.match(
  /^[a-z]+:\/\/([^/:]+)/i,
)?.[1];

if (!configuredApiUrl && Platform.OS !== 'web' && !metroHost) {
  console.warn(
    'Could not detect the dev server address. Set EXPO_PUBLIC_API_URL in .env (e.g. http://<this-computer-ip>:4000/api).',
  );
}

export const API_URL =
  configuredApiUrl ??
  (Platform.OS === 'web'
    ? 'http://localhost:4000/api'
    : `http://${metroHost ?? 'localhost'}:4000/api`);
