import { useRef, useState } from 'react'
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
  /** When true, render without a nested <form> (for checkout). */
  embedded = false,
  onSubmit,
  onChange,
  onCancel,
  className,
}: {
  initial?: Partial<AddressFormValues> & { deliveryAddress?: string }
  submitLabel?: string
  showDefaultToggle?: boolean
  embedded?: boolean
  onSubmit?: (values: AddressFormValues) => void | Promise<void>
  /** Fires on every field/pin change so parents (checkout) stay in sync. */
  onChange?: (values: AddressFormValues) => void
  onCancel?: () => void
  className?: string
}) {
  const [form, setForm] = useState(() => emptyAddressFormValues(initial))
  const [latText, setLatText] = useState(() => formatCoordinate(form.lat))
  const [lngText, setLngText] = useState(() => formatCoordinate(form.lng))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  function commit(next: AddressFormValues) {
    setForm(next)
    onChangeRef.current?.(next)
  }

  function patchForm(patch: Partial<AddressFormValues>) {
    setForm((prev) => {
      const next = { ...prev, ...patch }
      onChangeRef.current?.(next)
      return next
    })
  }

  async function handleSubmit(event?: React.FormEvent) {
    event?.preventDefault()
    event?.stopPropagation()
    const message = validateAddressForm(form)
    if (message) {
      setError(message)
      return
    }
    setError('')
    if (!onSubmit) return
    setBusy(true)
    try {
      const values: AddressFormValues = {
        ...form,
        label: form.label.trim(),
        addressLine: form.addressLine.trim(),
        landmark: form.landmark.trim(),
      }
      commit(values)
      await onSubmit(values)
    } finally {
      setBusy(false)
    }
  }

  const fields = (
    <>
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
            patchForm({ lat, lng })
          }}
          onPlaceSelected={({ lat, lng }) => {
            if (!isInsideParanaque(lat, lng)) {
              setError('That place is outside Parañaque. Pick a pin inside the city.')
              return
            }
            setError('')
            setLatText(formatCoordinate(lat))
            setLngText(formatCoordinate(lng))
            // Place search moves the pin; drag afterward still updates via onChange.
            patchForm({ lat, lng })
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
              onValueChange={(barangay) => patchForm({ barangay })}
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
              onChange={(e) => patchForm({ addressLine: e.target.value })}
              placeholder="Block / unit / street"
              required={!embedded}
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="address-landmark">Landmark *</Label>
            <Input
              id="address-landmark"
              value={form.landmark}
              onChange={(e) => patchForm({ landmark: e.target.value })}
              placeholder="e.g. Beside the blue gate"
              required={!embedded}
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="address-label">Label (optional)</Label>
            <Input
              id="address-label"
              value={form.label}
              onChange={(e) => patchForm({ label: e.target.value })}
              placeholder="Home, Work…"
            />
          </div>

          {showDefaultToggle ? (
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => patchForm({ isDefault: e.target.checked })}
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
          <p className="text-[11px] text-muted">
            These coordinates come from the map pin. Drag the pin to the exact
            drop-off before saving.
          </p>
        </div>
      </div>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      {onSubmit || onCancel ? (
        <div className="flex flex-wrap gap-2">
          {onSubmit ? (
            <Button
              type={embedded ? 'button' : 'submit'}
              disabled={busy}
              onClick={embedded ? () => void handleSubmit() : undefined}
            >
              {busy ? 'Saving…' : submitLabel}
            </Button>
          ) : null}
          {onCancel ? (
            <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  )

  if (embedded) {
    return <div className={cn('space-y-4', className)}>{fields}</div>
  }

  return (
    <form onSubmit={handleSubmit} className={cn('space-y-4', className)}>
      {fields}
    </form>
  )
}
