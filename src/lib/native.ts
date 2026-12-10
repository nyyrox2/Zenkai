/** True inside the Zenkai Android app (Capacitor WebView). */
export const isApk = typeof window !== 'undefined' && Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.())
