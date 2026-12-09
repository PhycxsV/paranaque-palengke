import { useState } from 'react'
import { MapPinPicker, DEFAULT_DROPOFF_PIN } from '@/components/shared/MapPinPicker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  formatParanaqueDeliveryAddress,
  isInsideParanaque,
  isValidParanaqueBarangay,
  PARANAQUE_BARANGAYS,
  PARANAQUE_CITY,
  type SavedAddress,
} from '@/constants/paranaque-address'
import { formatCoordinate } from '@/lib/coordinates'
import { cn } from '@/lib/utils'

export interface AddressFormValues {
  label: string
  barangay: string
  addressLine: string
  landmark: string
  lat: number
  lng: number
  isDefault: boolean
}

export function emptyAddressFormValues(
  seed?: Partial<AddressFormValues> & { deliveryAddress?: string },
): AddressFormValues {
  return {
    label: seed?.label ?? '',
    barangay: seed?.barangay ?? '',
    addressLine: seed?.addressLine ?? seed?.deliveryAddress ?? '',
    landmark: seed?.landmark ?? '',
    lat: seed?.lat ?? DEFAULT_DROPOFF_PIN.lat,
    lng: seed?.lng ?? DEFAULT_DROPOFF_PIN.lng,
    isDefault: seed?.isDefault ?? false,
  }
}

export function savedAddressToFormValues(address: SavedAddress): AddressFormValues {
  return {
    label: address.label ?? '',
    barangay: address.barangay,
    addressLine: address.addressLine,
    landmark: address.landmark,
    lat: address.lat,
    lng: address.lng,
    isDefault: address.isDefault,
  }
}

export function validateAddressForm(values: AddressFormValues): string | null {
  if (!isValidParanaqueBarangay(values.barangay)) {
    return 'Pick a Parañaque barangay.'
  }
  if (!values.addressLine.trim()) {
    return 'Enter your address line (block/unit/street).'
  }
  if (!values.landmark.trim()) {
    return 'Enter a landmark for the rider.'
  }
  if (!isInsideParanaque(values.lat, values.lng)) {
    return 'Drop-off pin must be inside Parañaque City.'
  }
  return null
}

export function AddressForm({
  initial,
  submitLabel = 'Save address',
  showDefaultToggle = true,
  onSubmit,
  onCancel,
  className,
}: {
  initial?: Partial<AddressFormValues> & { deliveryAddress?: string }
  submitLabel?: string
  showDefaultToggle?: boolean
  onSubmit: (values: AddressFormValues) => void | Promise<void>
  onCancel?: () => void
  className?: string
}) {
  const [form, setForm] = useState(() => emptyAddressFormValues(initial))
  const [latText, setLatText] = useState(() => formatCoordinate(form.lat))
  const [lngText, setLngText] = useState(() => formatCoordinate(form.lng))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const message = validateAddressForm(form)
    if (message) {
      setError(message)
      return
    }
    setError('')
    setBusy(true)
    try {
      await onSubmit({
        ...form,
        label: form.label.trim(),
        addressLine: form.addressLine.trim(),
        landmark: form.landmark.trim(),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className={cn('space-y-4', className)}>
      <div className="grid gap-4 xl:grid-cols-2">
        <MapPinPicker
          lat={form.lat}
          lng={form.lng}
          restrictToParanaque
          onChange={({ lat, lng }) => {
            if (!isInsideParanaque(lat, lng)) {
              setError('Drop-off pin must be inside Parañaque City.')
              return
            }
            setError('')
            setLatText(formatCoordinate(lat))
            setLngText(formatCoordinate(lng))
            setForm((f) => ({ ...f, lat, lng }))
          }}
          onPlaceSelected={({ lat, lng }) => {
            if (!isInsideParanaque(lat, lng)) {
              setError('That place is outside Parañaque. Pick a pin inside the city.')
              return
            }
            setError('')
            setLatText(formatCoordinate(lat))
            setLngText(formatCoordinate(lng))
            setForm((f) => ({ ...f, lat, lng }))
          }}
        />

        <div className="space-y-3">
          <div className="grid gap-1.5">
            <Label>City</Label>
            <Input value={PARANAQUE_CITY} readOnly disabled />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="address-barangay">Barangay *</Label>
            <Select
              value={form.barangay || undefined}
              onValueChange={(barangay) => setForm((f) => ({ ...f, barangay }))}
            >
              <SelectTrigger id="address-barangay">
                <SelectValue placeholder="Select barangay" />
              </SelectTrigger>
              <SelectContent>
                {PARANAQUE_BARANGAYS.map((barangay) => (
                  <SelectItem key={barangay} value={barangay}>
                    {barangay}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="address-line">Address line *</Label>
            <Input
              id="address-line"
              value={form.addressLine}
              onChange={(e) =>
                setForm((f) => ({ ...f, addressLine: e.target.value }))
              }
              placeholder="Block / unit / street"
              required
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="address-landmark">Landmark *</Label>
            <Input
              id="address-landmark"
              value={form.landmark}
              onChange={(e) =>
                setForm((f) => ({ ...f, landmark: e.target.value }))
              }
              placeholder="e.g. Beside the blue gate"
              required
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="address-label">Label (optional)</Label>
            <Input
              id="address-label"
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              placeholder="Home, Work…"
            />
          </div>

          {showDefaultToggle ? (
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) =>
                  setForm((f) => ({ ...f, isDefault: e.target.checked }))
                }
                className="h-4 w-4 rounded border-border"
              />
              Set as default checkout address
            </label>
          ) : null}

          <p className="text-xs text-muted">
            Preview:{' '}
            {form.barangay && form.addressLine
              ? formatParanaqueDeliveryAddress({
                  addressLine: form.addressLine,
                  barangay: form.barangay,
                })
              : '—'}
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="address-lat">Latitude</Label>
              <Input id="address-lat" value={latText} readOnly />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="address-lng">Longitude</Label>
              <Input id="address-lng" value={lngText} readOnly />
            </div>
          </div>
        </div>
      </div>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  )
}
