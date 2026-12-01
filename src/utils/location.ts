import * as Location from "expo-location";
import { LocationSample } from "@/types";

/** A GPS fix that takes longer than this is reported as a failure. */
const LOCATION_TIMEOUT_MS = 20_000;

const PERMISSION_MESSAGE =
  "لم يتم السماح بالوصول إلى موقعك. اسمحي للتطبيق باستخدام الموقع ثم أعيدي المحاولة.";
const TIMEOUT_MESSAGE =
  "تعذر تحديد موقعك في الوقت المحدد. تأكدي من تشغيل خدمة الموقع ثم أعيدي المحاولة.";
const UNAVAILABLE_MESSAGE =
  "تعذر تحديد موقعك الحالي. تأكدي من تشغيل خدمة الموقع والسماح بالوصول إليها.";

class LocationTimeoutError extends Error {}

export async function requestLocationPermission(): Promise<boolean> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === Location.PermissionStatus.GRANTED;
  } catch {
    return false;
  }
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new LocationTimeoutError()), LOCATION_TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

export async function getCurrentLocation(): Promise<LocationSample> {
  const granted = await requestLocationPermission();
  if (!granted) throw new Error(PERMISSION_MESSAGE);

  let position: Location.LocationObject;
  try {
    position = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
    );
  } catch (error) {
    throw new Error(error instanceof LocationTimeoutError ? TIMEOUT_MESSAGE : UNAVAILABLE_MESSAGE);
  }

  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  };
}
