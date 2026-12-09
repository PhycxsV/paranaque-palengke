import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CreditCard, Store, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CheckoutSteps } from '@/components/shared/CheckoutSteps'
import { PaymentQrCard } from '@/components/shared/PaymentQrCard'
import { Notice } from '@/components/shared/Notice'
import { PageHeader } from '@/components/shared/PageHeader'
import { ProductImage } from '@/components/shared/ProductImage'
import { SectionCard } from '@/components/shared/SectionCard'
import {
  AddressForm,
  validateAddressForm,
  type AddressFormValues,
} from '@/features/customer/components/AddressForm'
import { DEFAULT_DROPOFF_PIN } from '@/components/shared/MapPinPicker'
import {
  formatParanaqueDeliveryAddress,
  PARANAQUE_CITY,
  type SavedAddress,
} from '@/constants/paranaque-address'
import { useCartStore } from '@/stores/cart-store'
import { useAuthStore } from '@/stores/auth-store'
import { useProductStore } from '@/stores/product-store'
import { useVendorStore } from '@/stores/vendor-store'
import { useOrderStore } from '@/stores/order-store'
import { useCommodityStore } from '@/stores/commodity-store'
import {
  defaultSavedAddress,
  persistCustomerProfile,
  profileToCheckoutForm,
  useCustomerProfileStore,
} from '@/stores/customer-profile-store'
import { useOfferStore } from '@/stores/offer-store'
import {
  DELIVERY_FEE,
  DELIVERY_FEE_ERROR_NOTE,
  DELIVERY_FEE_LOADING_NOTE,
  DELIVERY_FEE_NOTE,
  MAX_BOOKING_WEIGHT_KG,
  MAX_BOOKING_WEIGHT_MESSAGE,
} from '@/constants'
import { isApiConfigured, quoteDeliveryFee } from '@/lib/api'
import { formatCoordinate } from '@/lib/coordinates'
import {
  resolveCartUnitPrice,
  calculateCartTotalWithPricing,
  calculateCartWeightKg,
  groupCartItemsByVendor,
} from '@/lib/pricing'
import { cn, formatPeso } from '@/lib/utils'
import type { CheckoutFormInput } from '@/types'

function applyAddressToForm(
  prev: CheckoutFormInput,
  address: Pick<
    SavedAddress,
    'barangay' | 'addressLine' | 'landmark' | 'lat' | 'lng' | 'city'
  >,
): CheckoutFormInput {
  return {
    ...prev,
    city: address.city || PARANAQUE_CITY,
    barangay: address.barangay,
    addressLine: address.addressLine,
    deliveryAddress: formatParanaqueDeliveryAddress(address),
    dropoffLandmark: address.landmark,
    dropoffLat: address.lat,
    dropoffLng: address.lng,
  }
}

export default function CheckoutPage() {
  const navigate = useNavigate()
  const { items, clearCart } = useCartStore()
  const products = useProductStore((s) => s.products)
  const vendors = useVendorStore((s) => s.vendors)
  const createCheckoutOrders = useOrderStore((s) => s.createCheckoutOrders)
  const commodities = useCommodityStore((s) => s.commodities)
  const allOffers = useOfferStore((s) => s.offers)
  const authUser = useAuthStore((s) => s.user)
  const profile = useCustomerProfileStore((s) => s.profile)
  const saveFromCheckout = useCustomerProfileStore((s) => s.saveFromCheckout)

  const fallbackName = profile.name.trim() || authUser?.name?.trim() || ''
  const fallbackPhone =
    profile.contactNumber.trim() || authUser?.phone?.trim() || ''

  const [form, setForm] = useState<CheckoutFormInput>(() => {
    const base = profileToCheckoutForm(profile)
    return {
      ...base,
      customerName: base.customerName || fallbackName,
      contactNumber: base.contactNumber || fallbackPhone,
    }
  })
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    () => defaultSavedAddress(profile)?.id ?? null,
  )
  const [useDifferentAddress, setUseDifferentAddress] = useState(false)
  const [saveDifferentAddress, setSaveDifferentAddress] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [quotedFee, setQuotedFee] = useState<number | null>(null)
  // distance + branch that the quote was based on, shown so the fee isn't a black box
  const [quotedDistance, setQuotedDistance] = useState<{
    km: number
    branchName: string
  } | null>(null)
  const [quoteLoading, setQuoteLoading] = useState(false)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const apiMode = isApiConfigured()

  // The profile or auth user may finish loading after this page mounts; fill
  // only the fields the customer has not typed into yet.
  useEffect(() => {
    const resolvedName = profile.name.trim() || authUser?.name?.trim() || ''
    const resolvedPhone =
      profile.contactNumber.trim() || authUser?.phone?.trim() || ''
    const def = defaultSavedAddress(profile)
    setForm((f) => {
      const next = {
        ...f,
        customerName: f.customerName || resolvedName,
        contactNumber: f.contactNumber || resolvedPhone,
        notes: f.notes || profile.notes,
      }
      if (!useDifferentAddress && def && !f.barangay) {
        return applyAddressToForm(next, def)
      }
      return next
    })
    if (!selectedAddressId && def) setSelectedAddressId(def.id)
  }, [profile, authUser, selectedAddressId, useDifferentAddress])

  const groups = useMemo(
    () => groupCartItemsByVendor(items, products),
    [items, products],
  )
  const vendorCount = groups.size || 1
  const productIds = useMemo(
    () => [...new Set(items.map((item) => item.productId))],
    [items],
  )
  const dropoffCoords = useMemo(() => {
    if (
      form.dropoffLat == null ||
      form.dropoffLng == null ||
      !Number.isFinite(form.dropoffLat) ||
      !Number.isFinite(form.dropoffLng)
    ) {
      return null
    }
    return { lat: form.dropoffLat, lng: form.dropoffLng }
  }, [form.dropoffLat, form.dropoffLng])

  useEffect(() => {
    if (!apiMode) {
      setQuotedFee(DELIVERY_FEE)
      setQuotedDistance(null)
      setQuoteLoading(false)
      setQuoteError(null)
      return
    }
    if (!dropoffCoords || productIds.length === 0) {
      setQuotedFee(null)
      setQuotedDistance(null)
      setQuoteLoading(false)
      setQuoteError(null)
      return
    }

    let cancelled = false
    const timer = window.setTimeout(() => {
      setQuoteLoading(true)
      setQuoteError(null)
      void quoteDeliveryFee({
        dropoffLat: dropoffCoords.lat,
        dropoffLng: dropoffCoords.lng,
        productIds,
      })
        .then((quote) => {
          if (cancelled) return
          setQuotedFee(quote.deliveryCost)
          setQuotedDistance({ km: quote.distanceKm, branchName: quote.branchName })
          setQuoteError(null)
        })
        .catch((error) => {
          if (cancelled) return
          setQuotedFee(null)
          setQuotedDistance(null)
          setQuoteError(
            error instanceof Error ? error.message : DELIVERY_FEE_ERROR_NOTE,
          )
        })
        .finally(() => {
          if (!cancelled) setQuoteLoading(false)
        })
    }, 300)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [apiMode, dropoffCoords, productIds])

  const subtotal = calculateCartTotalWithPricing(
    items,
    products,
    commodities,
    allOffers,
  )
  const totalWeightKg = useMemo(
    () => calculateCartWeightKg(items, products),
    [items, products],
  )
  const overWeightLimit = totalWeightKg > MAX_BOOKING_WEIGHT_KG
  const quoteReady = !apiMode || (quotedFee != null && !quoteLoading && !quoteError)

  useEffect(() => {
    if (items.length === 0 && !submitting) {
      navigate('/customer/cart', { replace: true })
    }
  }, [items.length, navigate, submitting])

  if (items.length === 0 && !submitting) return null

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()

    if (overWeightLimit) {
      toast.error(MAX_BOOKING_WEIGHT_MESSAGE)
      return
    }

    if (apiMode && !quoteReady) {
      toast.error(quoteError ?? DELIVERY_FEE_ERROR_NOTE)
      return
    }

    if (!form.customerName.trim()) {
      toast.error('Please enter your name.')
      return
    }
    if (!form.contactNumber.trim()) {
      toast.error('Please enter your contact number.')
      return
    }
    if (useDifferentAddress) {
      const differentCheck = validateAddressForm({
        label: '',
        barangay: form.barangay ?? '',
        addressLine: form.addressLine ?? '',
        landmark: form.dropoffLandmark,
        lat: form.dropoffLat ?? NaN,
        lng: form.dropoffLng ?? NaN,
        isDefault: false,
      })
      if (differentCheck) {
        toast.error(differentCheck)
        return
      }
    }

    if (!form.barangay?.trim() || !form.addressLine?.trim()) {
      toast.error('Pick a Parañaque address or enter a different one.')
      return
    }
    if (!form.deliveryAddress.trim()) {
      toast.error('Please enter your drop-off address.')
      return
    }
    if (apiMode) {
      if (!form.dropoffLandmark.trim()) {
        toast.error('Please enter a drop-off landmark.')
        return
      }
      if (
        form.dropoffLat === null ||
        form.dropoffLng === null ||
        !Number.isFinite(form.dropoffLat) ||
        !Number.isFinite(form.dropoffLng)
      ) {
        toast.error('Please set your drop-off pin inside Parañaque.')
        return
      }
    }

    const customer: CheckoutFormInput = {
      ...form,
      city: form.city || PARANAQUE_CITY,
      barangay: form.barangay.trim(),
      addressLine: form.addressLine.trim(),
      deliveryAddress: formatParanaqueDeliveryAddress({
        addressLine: form.addressLine,
        barangay: form.barangay,
        city: form.city || PARANAQUE_CITY,
      }),
      dropoffLandmark: form.dropoffLandmark.trim(),
    }

    setSubmitting(true)

    const result = await createCheckoutOrders({
      items,
      products,
      commodities,
      offers: allOffers,
      vendors,
      customer,
    })

    if (!result.ok) {
      toast.error(result.message)
      setSubmitting(false)
      return
    }

    saveFromCheckout(customer)
    if (apiMode && useDifferentAddress && saveDifferentAddress) {
      try {
        await persistCustomerProfile({
          addAddress: {
            city: PARANAQUE_CITY,
            barangay: customer.barangay!,
            addressLine: customer.addressLine!,
            landmark: customer.dropoffLandmark,
            lat: customer.dropoffLat!,
            lng: customer.dropoffLng!,
            isDefault: false,
          },
          notes: customer.notes ?? '',
        })
      } catch {
        toast.warning('Order placed, but the new address could not be saved.')
      }
    } else if (apiMode && customer.notes !== undefined) {
      try {
        await persistCustomerProfile({ notes: customer.notes ?? '' })
      } catch {
        // Order is placed; notes can stay local.
      }
    }
    clearCart()
    toast.success(
      result.orders.length > 1
        ? `Order placed across ${result.orders.length} vendors — complete each QR payment.`
        : 'Order placed! Complete your payment.',
    )
    navigate(`/customer/payment/group/${result.bookingGroupId}`)
  }

  return (
    <>
      <PageHeader
        width="medium"
        eyebrow="Almost there"
        title="Checkout"
        back={{ to: '/customer/cart', label: 'Back to cart' }}
        description={`${vendorCount} vendor${vendorCount === 1 ? '' : 's'} · one QRPH code each`}
      >
        <CheckoutSteps current={1} />
      </PageHeader>

      <form
        onSubmit={handleSubmit}
        className="mx-auto grid max-w-5xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_340px]"
      >
        <div className="space-y-6">
          <SectionCard
            title="Your information"
            icon={UserRound}
            action={
              <Link
                to="/customer/profile"
                className="text-sm font-semibold text-primary hover:underline"
              >
                Edit profile
              </Link>
            }
          >
            <div className="space-y-4">
              <div className="grid gap-1.5">
                <Label htmlFor="customerName">Full Name *</Label>
                <Input
                  id="customerName"
                  value={form.customerName}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, customerName: e.target.value }))
                  }
                  placeholder="Juan dela Cruz"
                  required
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="contactNumber">Contact Number *</Label>
                <Input
                  id="contactNumber"
                  value={form.contactNumber}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, contactNumber: e.target.value }))
                  }
                  placeholder="09XX XXX XXXX"
                  required
                />
              </div>
              <div className="space-y-3">
                <Label>Delivery address (Parañaque only) *</Label>
                {profile.savedAddresses.length > 0 && !useDifferentAddress ? (
                  <ul className="space-y-2">
                    {profile.savedAddresses.map((address) => (
                      <li key={address.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAddressId(address.id)
                            setForm((f) => applyAddressToForm(f, address))
                          }}
                          className={cn(
                            'w-full rounded-xl border px-3 py-3 text-left transition',
                            selectedAddressId === address.id
                              ? 'border-primary bg-lime-50 ring-2 ring-primary/20'
                              : 'border-border bg-warm-white hover:border-primary/40',
                          )}
                        >
                          <p className="text-sm font-bold text-primary-deep">
                            {address.label?.trim() || address.barangay}
                            {address.isDefault ? (
                              <span className="ml-2 text-[10px] font-bold uppercase tracking-wide text-primary">
                                Default
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            {formatParanaqueDeliveryAddress(address)}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {!useDifferentAddress ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setUseDifferentAddress(true)
                      setSaveDifferentAddress(false)
                      // Clear default so Place Order / Also save cannot keep
                      // shipping to the old pin while this form is open.
                      setForm((f) => ({
                        ...f,
                        city: PARANAQUE_CITY,
                        barangay: '',
                        addressLine: '',
                        deliveryAddress: '',
                        dropoffLandmark: '',
                        dropoffLat: DEFAULT_DROPOFF_PIN.lat,
                        dropoffLng: DEFAULT_DROPOFF_PIN.lng,
                      }))
                    }}
                  >
                    Send to a different address
                  </Button>
                ) : (
                  <div className="space-y-3 rounded-xl border border-border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-primary-deep">
                        Different Parañaque address
                      </p>
                      {profile.savedAddresses.length > 0 ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setUseDifferentAddress(false)
                            setSaveDifferentAddress(false)
                            const def =
                              profile.savedAddresses.find(
                                (a) => a.id === selectedAddressId,
                              ) ?? defaultSavedAddress(profile)
                            if (def) {
                              setSelectedAddressId(def.id)
                              setForm((f) => applyAddressToForm(f, def))
                            }
                          }}
                        >
                          Use saved address
                        </Button>
                      ) : null}
                    </div>
                    <AddressForm
                      embedded
                      showDefaultToggle={false}
                      onChange={(values: AddressFormValues) => {
                        // Live-sync pin + fields into checkout so Place Order
                        // and "Also save" use this address, not the default.
                        setForm((f) =>
                          applyAddressToForm(f, {
                            city: PARANAQUE_CITY,
                            barangay: values.barangay,
                            addressLine: values.addressLine,
                            landmark: values.landmark,
                            lat: values.lat,
                            lng: values.lng,
                          }),
                        )
                      }}
                    />
                    <label className="flex items-center gap-2 text-sm text-ink">
                      <input
                        type="checkbox"
                        checked={saveDifferentAddress}
                        onChange={(e) =>
                          setSaveDifferentAddress(e.target.checked)
                        }
                        className="h-4 w-4 rounded border-border"
                      />
                      Also save this address to my account
                    </label>
                  </div>
                )}

                {form.deliveryAddress ? (
                  <p className="text-xs text-muted">
                    Delivering to: {form.deliveryAddress}
                    {form.dropoffLat != null && form.dropoffLng != null
                      ? ` · pin ${formatCoordinate(form.dropoffLat)}, ${formatCoordinate(form.dropoffLng)}`
                      : ''}
                  </p>
                ) : (
                  <p className="text-xs text-amber-800">
                    Choose a saved address or enter a different Parañaque
                    address.
                  </p>
                )}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="notes">Notes (optional)</Label>
                <Textarea
                  id="notes"
                  value={form.notes}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, notes: e.target.value }))
                  }
                  placeholder="Special instructions..."
                  rows={3}
                />
              </div>
            </div>
          </SectionCard>

          <div className="space-y-5">
            <h2 className="font-display text-xl font-extrabold text-primary-deep">
              Order by vendor
            </h2>
            {[...groups.entries()].map(([vendorId, vendorItems]) => {
              const vendor = vendors.find((v) => v.id === vendorId)
              const vendorSubtotal = calculateCartTotalWithPricing(
                vendorItems,
                products,
                commodities,
                allOffers,
              )

              return (
                <SectionCard
                  key={vendorId}
                  title={vendor?.name ?? 'Vendor'}
                  icon={Store}
                >
                  <div className="divide-y divide-border">
                    {vendorItems.map((item) => {
                      const product = products.find((p) => p.id === item.productId)
                      if (!product) return null
                      const offer = item.acceptedOfferId
                        ? allOffers.find((o) => o.id === item.acceptedOfferId)
                        : undefined
                      const pricing = resolveCartUnitPrice({
                        product,
                        quantity: item.quantity,
                        commodities,
                        offer,
                      })
                      return (
                        <div
                          key={item.productId}
                          className="flex items-center gap-3 py-3 first:pt-0"
                        >
                          <ProductImage
                            src={product.imageUrl}
                            alt={product.name}
                            className="h-14 w-14 shrink-0 rounded-xl"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-primary-deep">
                              {product.name}
                            </p>
                            <p className="text-xs text-muted">
                              {item.quantity} × {formatPeso(pricing.unitPrice)}
                            </p>
                          </div>
                          <p className="text-sm font-bold text-primary-deep">
                            {formatPeso(pricing.unitPrice * item.quantity)}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-2 flex justify-between rounded-xl bg-primary-50/60 p-4 text-sm font-bold text-primary-deep">
                    <span>Amount to pay (QR)</span>
                    <span>{formatPeso(vendorSubtotal)}</span>
                  </div>
                  <div className="mt-5">
                    <PaymentQrCard
                      label={vendor?.qrLabel ?? 'Payment QR'}
                      amountLabel={formatPeso(vendorSubtotal)}
                      imageUrl={vendor?.paymentQrUrl}
                    />
                  </div>
                </SectionCard>
              )
            })}
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-soft)]">
            <h2 className="border-b border-border bg-gradient-to-r from-primary-50/70 to-transparent px-5 py-3.5 font-bold text-primary-deep">
              Payment summary
            </h2>
            <div className="space-y-3 p-5">
              <div className="flex justify-between text-sm text-ink/80">
                <span>Items (pay via vendor QR)</span>
                <span className="font-semibold">{formatPeso(subtotal)}</span>
              </div>
              <div className="flex justify-between text-sm text-ink/80">
                <span>Delivery (cash on delivery)</span>
                <span className="font-semibold">
                  {quoteLoading
                    ? '…'
                    : quotedFee != null
                      ? formatPeso(quotedFee)
                      : apiMode
                        ? '—'
                        : formatPeso(DELIVERY_FEE)}
                </span>
              </div>
              {apiMode ? (
                <div className="flex justify-between gap-3 text-sm text-ink/80">
                  <span>
                    Distance
                    {quotedDistance?.branchName
                      ? ` from ${quotedDistance.branchName}`
                      : ''}
                  </span>
                  <span className="shrink-0 font-semibold">
                    {quoteLoading
                      ? '…'
                      : quotedDistance
                        ? `${quotedDistance.km.toFixed(2)} km`
                        : '—'}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between text-sm text-ink/80">
                <span>Total weight</span>
                <span className="font-semibold">
                  {totalWeightKg.toFixed(3)} kg / {MAX_BOOKING_WEIGHT_KG} kg
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-dashed border-border pt-4">
                <span className="font-bold text-primary-deep">
                  Pay vendors (QR)
                </span>
                <span className="font-display text-2xl font-extrabold text-primary">
                  {formatPeso(subtotal)}
                </span>
              </div>
              {apiMode && !dropoffCoords ? (
                <Notice tone="warning" title="Delivery address not set">
                  Distance and delivery fee can&apos;t be calculated yet because
                  no drop-off location is set.{' '}
                  <Link
                    to="/customer/profile"
                    className="font-bold underline underline-offset-2"
                  >
                    Set your address in My Profile
                  </Link>
                  .
                </Notice>
              ) : null}
              {overWeightLimit ? (
                <Notice tone="warning" title="Weight limit exceeded">
                  {MAX_BOOKING_WEIGHT_MESSAGE}
                </Notice>
              ) : null}
              {quoteError ? (
                <Notice tone="warning" title="Delivery fee">
                  {quoteError}
                </Notice>
              ) : (
                <p className="text-xs text-muted">
                  {quoteLoading ? DELIVERY_FEE_LOADING_NOTE : DELIVERY_FEE_NOTE}
                </p>
              )}
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={submitting || overWeightLimit || !quoteReady}
              >
                {submitting ? 'Placing order...' : 'Place Order & Pay'}
              </Button>
            </div>
          </div>
          <Notice tone="info" title="QRPH for items · cash for delivery">
            Pay each vendor via QR for the items you bought. The delivery fee is
            paid in cash to the rider when your goods arrive — it is not added to
            the QR amount. All vendor orders share one booking group for Keri.
          </Notice>
          <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
            <CreditCard className="h-3.5 w-3.5" />
            Pay by QR — the vendor confirms your payment.
          </p>
        </aside>
      </form>
    </>
  )
}
