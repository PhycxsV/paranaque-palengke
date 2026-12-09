import type { SavedAddress } from '@/constants/paranaque-address'
import { apiRequest } from './client'
import type { CustomerProfile } from '@/stores/customer-profile-store'

/** Profile fields the customer can read from and send to the API (photo stays local). */
export type CustomerProfileRemote = Omit<CustomerProfile, 'photoUrl'>

export type CustomerProfileUpdateInput = Partial<
  Pick<
    CustomerProfile,
    | 'deliveryAddress'
    | 'dropoffLat'
    | 'dropoffLng'
    | 'dropoffLandmark'
    | 'dropoffPlace'
    | 'notes'
  >
> & {
  addAddress?: Omit<SavedAddress, 'id' | 'city'> & { city?: string; id?: string }
  updateAddress?: Partial<SavedAddress> & { id: string }
  deleteAddressId?: string
  defaultAddressId?: string
  savedAddresses?: SavedAddress[]
}

interface ApiCustomerProfile {
  name?: string | null
  phone?: string | null
  dropoffAddress?: string | null
  dropoffLat?: number | string | null
  dropoffLng?: number | string | null
  dropoffLandmark?: string | null
  dropoffPlace?: string | null
  defaultNotes?: string | null
  savedAddresses?: SavedAddress[] | null
  addressReady?: boolean | null
  barangayOptions?: string[] | null
}

function toCoordinate(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

function mapSavedAddresses(raw: ApiCustomerProfile['savedAddresses']): SavedAddress[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (entry): entry is SavedAddress =>
      Boolean(entry) &&
      typeof entry === 'object' &&
      typeof entry.id === 'string' &&
      typeof entry.barangay === 'string' &&
      typeof entry.addressLine === 'string',
  )
}

export function mapCustomerProfile(raw: ApiCustomerProfile): CustomerProfileRemote {
  const savedAddresses = mapSavedAddresses(raw.savedAddresses)
  return {
    name: raw.name?.trim() ?? '',
    contactNumber: raw.phone?.trim() ?? '',
    deliveryAddress: raw.dropoffAddress?.trim() ?? '',
    dropoffLat: toCoordinate(raw.dropoffLat),
    dropoffLng: toCoordinate(raw.dropoffLng),
    dropoffLandmark: raw.dropoffLandmark?.trim() ?? '',
    dropoffPlace: raw.dropoffPlace?.trim() ?? '',
    notes: raw.defaultNotes?.trim() ?? '',
    savedAddresses,
    addressReady: Boolean(raw.addressReady),
  }
}

export async function fetchCustomerProfile(): Promise<CustomerProfileRemote> {
  const payload = await apiRequest<{ data: ApiCustomerProfile }>(
    '/customer-profile/me',
  )
  return mapCustomerProfile(payload.data ?? {})
}

/**
 * Saves drop-off details, notes, and/or address-book mutations.
 * Name and phone belong to the account and are not accepted by this endpoint.
 */
export async function updateCustomerProfile(
  input: CustomerProfileUpdateInput,
): Promise<CustomerProfileRemote> {
  const body: Record<string, unknown> = {}

  if (input.deliveryAddress !== undefined) {
    body.dropoffAddress = input.deliveryAddress.trim()
  }
  if (input.dropoffLandmark !== undefined) {
    body.dropoffLandmark = input.dropoffLandmark.trim()
  }
  if (input.dropoffPlace !== undefined) {
    body.dropoffPlace = input.dropoffPlace.trim()
  }
  if (input.notes !== undefined) {
    body.defaultNotes = input.notes.trim()
  }
  if (
    input.dropoffLat !== undefined &&
    input.dropoffLng !== undefined &&
    input.dropoffLat !== null &&
    input.dropoffLng !== null &&
    Number.isFinite(input.dropoffLat) &&
    Number.isFinite(input.dropoffLng)
  ) {
    body.dropoffLat = input.dropoffLat
    body.dropoffLng = input.dropoffLng
  }
  if (input.addAddress !== undefined) body.addAddress = input.addAddress
  if (input.updateAddress !== undefined) body.updateAddress = input.updateAddress
  if (input.deleteAddressId !== undefined) body.deleteAddressId = input.deleteAddressId
  if (input.defaultAddressId !== undefined) body.defaultAddressId = input.defaultAddressId
  if (input.savedAddresses !== undefined) body.savedAddresses = input.savedAddresses

  const payload = await apiRequest<{ data: ApiCustomerProfile }>(
    '/customer-profile/me',
    {
      method: 'PUT',
      body,
    },
  )
  return mapCustomerProfile(payload.data ?? {})
}
