import { useEffect, useRef, useState, useCallback } from 'react';
import { getSocket } from './useSocket';

export interface RawSignals {
  // Network
  connectionType: string | null;
  effectiveType: string | null;
  downlink: number | null;
  rtt: number | null;
  saveData: boolean | null;
  networkSupported: boolean;

  // Battery
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  batterySupported: boolean;

  // Location
  latitude: number | null;
  longitude: number | null;
  speed: number | null;
  accuracy: number | null;
  locationSupported: boolean;
  locationPermission: PermissionState | null;

  // Visibility / activity
  pageVisibility: string;
  deviceType: string;
  isOnline: boolean;
  localHour: number;
  timezone: string;
}

export type ClassifiedState = {
  networkState: string;
  batteryState: string;
  activityState: string;
  timeWindow: string;
};

const SEND_INTERVAL_MS = 10_000; // 10 seconds normal
const FAST_INTERVAL_MS = 3_000;  // 3 seconds on change

function getDeviceType(): string {
  const ua = navigator.userAgent;
  if (/tablet|ipad|playbook|silk/i.test(ua)) return 'tablet';
  if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return 'mobile';
  return 'desktop';
}

export function useContextSensing(active = true) {
  const [signals, setSignals] = useState<RawSignals>({
    connectionType: null,
    effectiveType: null,
    downlink: null,
    rtt: null,
    saveData: null,
    networkSupported: false,
    batteryLevel: null,
    batteryCharging: null,
    batterySupported: false,
    latitude: null,
    longitude: null,
    speed: null,
    accuracy: null,
    locationSupported: 'geolocation' in navigator,
    locationPermission: null,
    pageVisibility: document.visibilityState,
    deviceType: getDeviceType(),
    isOnline: navigator.onLine,
    localHour: new Date().getHours(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });

  const [classified, setClassified] = useState<ClassifiedState | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const signalsRef = useRef(signals);
  signalsRef.current = signals;

  const sendSnapshot = useCallback(() => {
    const sock = getSocket();
    if (!sock?.connected) return;
    const s = signalsRef.current;
    sock.emit('context:snapshot', {
      connectionType: s.connectionType,
      effectiveType: s.effectiveType,
      downlink: s.downlink,
      rtt: s.rtt,
      saveData: s.saveData,
      batteryLevel: s.batteryLevel,
      batteryCharging: s.batteryCharging,
      latitude: s.latitude,
      longitude: s.longitude,
      speed: s.speed,
      accuracy: s.accuracy,
      pageVisibility: s.pageVisibility,
      deviceType: s.deviceType,
      isOnline: s.isOnline,
      localHour: new Date().getHours(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  }, []);

  useEffect(() => {
    if (!active) return;

    // Listen for classified state from server
    const sock = getSocket();
    const onClassified = (data: ClassifiedState) => setClassified(data);
    sock?.on('context:classified', onClassified);

    // ─── Network Information API ───────────────────────────────────────────
    const conn = (navigator as unknown as { connection?: EventTarget & {
      type?: string; effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean;
      addEventListener: (e: string, h: () => void) => void;
      removeEventListener: (e: string, h: () => void) => void;
    } }).connection;

    if (conn) {
      const readConn = () => {
        setSignals((s) => ({
          ...s,
          connectionType: conn.type ?? null,
          effectiveType: conn.effectiveType ?? null,
          downlink: conn.downlink ?? null,
          rtt: conn.rtt ?? null,
          saveData: conn.saveData ?? null,
          networkSupported: true,
        }));
        setTimeout(sendSnapshot, 100);
      };
      readConn();
      conn.addEventListener('change', readConn);
    }

    // ─── Battery Status API ───────────────────────────────────────────────
    if ('getBattery' in navigator) {
      (navigator as unknown as { getBattery: () => Promise<{
        level: number; charging: boolean;
        addEventListener: (e: string, h: () => void) => void;
      }> }).getBattery().then((battery) => {
        const readBat = () => {
          setSignals((s) => ({
            ...s,
            batteryLevel: battery.level,
            batteryCharging: battery.charging,
            batterySupported: true,
          }));
          setTimeout(sendSnapshot, 100);
        };
        readBat();
        battery.addEventListener('levelchange', readBat);
        battery.addEventListener('chargingchange', readBat);
      }).catch(() => {});
    }

    // ─── Geolocation API ─────────────────────────────────────────────────
    let watchId: number | undefined;
    if ('geolocation' in navigator) {
      navigator.permissions?.query({ name: 'geolocation' }).then((perm) => {
        setSignals((s) => ({ ...s, locationPermission: perm.state }));
        perm.onchange = () => setSignals((s) => ({ ...s, locationPermission: perm.state }));
      }).catch(() => {});

      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          setSignals((s) => ({
            ...s,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            speed: pos.coords.speed,
            accuracy: pos.coords.accuracy,
            locationPermission: 'granted',
          }));
          setTimeout(sendSnapshot, 100);
        },
        () => {
          setSignals((s) => ({ ...s, locationPermission: 'denied' }));
        },
        { enableHighAccuracy: false, timeout: 15_000, maximumAge: 30_000 }
      );
    }

    // ─── Page Visibility ──────────────────────────────────────────────────
    const onVisibility = () => {
      setSignals((s) => ({ ...s, pageVisibility: document.visibilityState }));
      setTimeout(sendSnapshot, 100);
    };
    document.addEventListener('visibilitychange', onVisibility);

    // ─── Online/offline ───────────────────────────────────────────────────
    const onOnline = () => { setSignals((s) => ({ ...s, isOnline: true })); sendSnapshot(); };
    const onOffline = () => { setSignals((s) => ({ ...s, isOnline: false })); sendSnapshot(); };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    // ─── Interval send ────────────────────────────────────────────────────
    intervalRef.current = setInterval(sendSnapshot, SEND_INTERVAL_MS);
    // Initial send
    setTimeout(sendSnapshot, 2000);

    return () => {
      if (conn) conn.removeEventListener('change', () => {});
      if (watchId !== undefined) navigator.geolocation.clearWatch(watchId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (intervalRef.current) clearInterval(intervalRef.current);
      sock?.off('context:classified', onClassified);
    };
  }, [active, sendSnapshot]);

  return { signals, classified, sendSnapshot };
}
