/** Locked city for all customer drop-offs. */
export const PARANAQUE_CITY = 'Parañaque'

/** Official Parañaque City barangays (16). */
export const PARANAQUE_BARANGAYS = [
  'Baclaran',
  'BF Homes',
  'Don Bosco',
  'Don Galo',
  'La Huerta',
  'Marcelo Green',
  'Merville',
  'Moonwalk',
  'San Antonio',
  'San Dionisio',
  'San Isidro',
  'San Martin de Porres',
  'Santo Niño',
  'Sun Valley',
  'Tambo',
  'Vitalez',
] as const

export type ParanaqueBarangay = (typeof PARANAQUE_BARANGAYS)[number]

/** Approximate bounding box for Parañaque City map pins (matches backend). */
export const PARANAQUE_BOUNDS = {
  north: 14.52,
  south: 14.42,
  east: 121.055,
  west: 120.97,
} as const

export interface SavedAddress {
  id: string
  label?: string
  city: string
  barangay: string
  addressLine: string
  landmark: string
  lat: number
  lng: number
  isDefault: boolean
}

export function isInsideParanaque(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= PARANAQUE_BOUNDS.south &&
    lat <= PARANAQUE_BOUNDS.north &&
    lng >= PARANAQUE_BOUNDS.west &&
    lng <= PARANAQUE_BOUNDS.east
  )
}

export function isValidParanaqueBarangay(barangay: string): boolean {
  return (PARANAQUE_BARANGAYS as readonly string[]).includes(barangay.trim())
}

export function formatParanaqueDeliveryAddress(address: {
  addressLine: string
  barangay: string
  city?: string
}): string {
  return `${address.addressLine.trim()}, ${address.barangay.trim()}, ${address.city?.trim() || PARANAQUE_CITY}`
}

export function isSavedAddressReady(address: SavedAddress | null | undefined): boolean {
  if (!address) return false
  return (
    address.city === PARANAQUE_CITY &&
    isValidParanaqueBarangay(address.barangay) &&
    Boolean(address.addressLine.trim()) &&
    Boolean(address.landmark.trim()) &&
    isInsideParanaque(address.lat, address.lng)
  )
}

export function computeAddressReady(addresses: SavedAddress[]): boolean {
  return addresses.some(isSavedAddressReady)
}
