import { useState } from 'react'
import { MapPin, Plus, Star, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  formatParanaqueDeliveryAddress,
  type SavedAddress,
} from '@/constants/paranaque-address'
import { cn } from '@/lib/utils'
import {
  AddressForm,
  savedAddressToFormValues,
  type AddressFormValues,
} from './AddressForm'

export function AddressBook({
  addresses,
  legacyDeliveryAddress = '',
  onAdd,
  onUpdate,
  onDelete,
  onSetDefault,
  className,
}: {
  addresses: SavedAddress[]
  /** Prefills address line when adding the first migrated address. */
  legacyDeliveryAddress?: string
  onAdd: (values: AddressFormValues) => Promise<void>
  onUpdate: (id: string, values: AddressFormValues) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onSetDefault: (id: string) => Promise<void>
  className?: string
}) {
  const [mode, setMode] = useState<'list' | 'add' | 'edit'>('list')
  const [editing, setEditing] = useState<SavedAddress | null>(null)

  if (mode === 'add') {
    return (
      <div className={cn('space-y-3', className)}>
        <h3 className="font-display text-base font-bold text-primary-deep">
          Add Parañaque address
        </h3>
        <AddressForm
          initial={{
            deliveryAddress: addresses.length === 0 ? legacyDeliveryAddress : '',
            isDefault: addresses.length === 0,
          }}
          submitLabel="Add address"
          onCancel={() => setMode('list')}
          onSubmit={async (values) => {
            await onAdd(values)
            toast.success('Address saved')
            setMode('list')
          }}
        />
      </div>
    )
  }

  if (mode === 'edit' && editing) {
    return (
      <div className={cn('space-y-3', className)}>
        <h3 className="font-display text-base font-bold text-primary-deep">
          Edit address
        </h3>
        <AddressForm
          initial={savedAddressToFormValues(editing)}
          submitLabel="Update address"
          onCancel={() => {
            setEditing(null)
            setMode('list')
          }}
          onSubmit={async (values) => {
            await onUpdate(editing.id, values)
            toast.success('Address updated')
            setEditing(null)
            setMode('list')
          }}
        />
      </div>
    )
  }

  return (
    <div className={cn('space-y-4', className)}>
      {addresses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-warm-white px-4 py-6 text-center">
          <MapPin className="mx-auto h-8 w-8 text-muted" />
          <p className="mt-2 text-sm font-medium text-primary-deep">
            No Parañaque address yet
          </p>
          <p className="mt-1 text-xs text-muted">
            Add a city address so we can deliver within Parañaque only.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {addresses.map((address) => (
            <li
              key={address.id}
              className={cn(
                'rounded-xl border border-border bg-warm-white p-4',
                address.isDefault && 'ring-2 ring-primary/30',
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-primary-deep">
                    {address.label?.trim() || address.barangay}
                    {address.isDefault ? (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-lime-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                        <Star className="h-3 w-3" /> Default
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-1 text-sm text-ink">
                    {formatParanaqueDeliveryAddress(address)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{address.landmark}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!address.isDefault ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await onSetDefault(address.id)
                        toast.success('Default address updated')
                      }}
                    >
                      Set default
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditing(address)
                      setMode('edit')
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      if (!window.confirm('Delete this address?')) return
                      await onDelete(address.id)
                      toast.success('Address deleted')
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Button type="button" variant="secondary" onClick={() => setMode('add')}>
        <Plus className="h-4 w-4" />
        Add address
      </Button>
    </div>
  )
}
